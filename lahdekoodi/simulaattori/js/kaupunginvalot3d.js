/* Simulaattori – kaupungin ja rannan valot yöllä (30.12.2026).
 *
 * Yöllä Näsijärven etelärannalla ja Pyhäjärven pohjoisrannalla näkyy Tampereen valomeri: katuvalot, rakennusten valaistut ikkunat ja taivaan hehku kaupungin suunnassa.
 * Ilman niitä yönäkymä oli pikimusta, jossa näkyivät vain loistot. Valot tehdään z14-ruutujen tie- ja rakennus-kerroksista (sama MVT-aineisto
 * kuin maastossa) aluksen ympäriltä: katuvalo noin 45 m välein teiden varsilla 8 m korkeudella ja 1-2 valaistua ikkunaa noin 65 %:ssa rakennuksista.
 * Pisteet piirretään samanlaisina hehkuvina pistespriteinä kuin loistot (valot3d.js), syvyystesti päällä (mäet ja rakennukset peittävät), ja kirkkaus
 * havaitaan logaritmisesti etäisyyden mukaan (täysi 150 m:n päässä, kynnys katuvalolla 3,5 km ja ikkunalla 2 km, kiikarilla kaksinkertainen).
 * Taivaan hehku: nakyma.js:n taivasvarjostimen uGlowDir/uGlowI (suunta kaupungin keskustaan, voimakkuus etäisyyden mukaan).
 *
 * 31.12.2026 (realismitesti):
 *  - Katuvalot vain taajamassa (maastokuvion luokka taajama, MTK 40200) ja vain ajoteillä sekä kävely- ja pyöräteillä. Aiemmin jokainen metsäautotie ja polku
 *    sai valojonon, jolloin Näsijärven pohjoisosan pimeät rannat olisivat näyttäneet kaupungilta. Taajaman ulkopuolella vain harvat ikkunavalot.
 *  - Kantama fysiikan mukaan samalla kaavalla kuin loistoilla (Allardin laki, valot3d.js): katuvalon nimellinen kantama 4 M (noin 50 cd vaakasuuntaan),
 *    ikkunan 2 M. Aiemmin kynnykset olivat 3,5 km ja 2 km, eli kaupunki sammui liian läheltä ja sumussa liian aikaisin.
 *  - Kaukovalot: yli 4,5 km:n päässä olevat taajamat tehdään z11-ruuduista harvempina pisteinä (yksi piste noin 220 m tietä kohti, nimellinen kantama 6 M),
 *    korkeus korkeusmallista. Tampere näkyy näin valonauhana 10-12 km:n päähän, kuten selkeänä yönä järveltä.
 *  - Ruudun latauksen epäonnistuminen (verkkovirhe) ei enää jätä ruutua pysyvästi pimeäksi: lataus yritetään uudelleen.
 *
 * Korkeus: maaston heightAt, kun maasto on rakennettu; muuten 0 ja korkeus tarkistetaan uudelleen myöhemmin. Ruudut luetaan vasta hämärässä. */
(function (root) {
  'use strict';
  var Z = 14, RADIUS_M = 4500, STEP_M = 45, MAX_PTS = 26000, LAHI = 150;
  var ZF = 11, RADIUS_F = 15000, STEP_F = 220, MAX_FAR = 9000;          // kaukovalot
  var KANT_KATU = 4.0, KANT_IKKUNA = 2.0, KANT_KAUKO = 6.0;              // nimelliset kantamat (M, 10 M:n näkyvyydellä)
  var SIGMA10 = 3 / 18520, SIGMA_SELKEA = 0.000139, KIIKARI = 40;        // samat kuin valot3d.js:ssä
  var VEDENPINTA = root.Paikka && root.Paikka.LAKE_Z != null ? root.Paikka.LAKE_Z : 95.5;   // valitun alueen järven pinta (m N2000, alue.js), maailman y = korkeus - vedenpinta
  var VALAISTU_TIE = { 12111: 1, 12112: 1, 12121: 1, 12122: 1, 12131: 1, 12132: 1, 12141: 1, 12314: 1 };   // ajotiet sekä kävely- ja pyörätiet; polut, ajopolut ja talvitiet eivät
  var KESKUSTA = { lon: 23.7610, lat: 61.4978 };   // Tampereen keskusta (Keskustori): taivaan hehkun suunta. Sama molemmilla alueilla (Näsijärvi ja Pyhäjärvi ovat keskustan eri puolilla).
  var C_LED = [1.0, 0.93, 0.80], C_NA = [1.0, 0.70, 0.36], C_IKK = [1.0, 0.82, 0.56], C_ESTE = [1.0, 0.10, 0.06];

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }

  // Taajama-alueet ruudun koordinaateissa: [{ bb: [x0, y0, x1, y1], rings: [[x, y, ...], ...] }]
  function taajamat(lyr) {
    var out = []; if (!lyr || !lyr.features) return out;
    lyr.features.forEach(function (f) {
      if (f.type !== 3 || !f.props || f.props.luokka !== 'taajama') return;
      var bb = [1e9, 1e9, -1e9, -1e9];
      f.parts.forEach(function (r) { for (var i = 0; i + 1 < r.length; i += 2) { if (r[i] < bb[0]) bb[0] = r[i]; if (r[i] > bb[2]) bb[2] = r[i]; if (r[i + 1] < bb[1]) bb[1] = r[i + 1]; if (r[i + 1] > bb[3]) bb[3] = r[i + 1]; } });
      out.push({ bb: bb, rings: f.parts });
    });
    return out;
  }
  // Piste taajamassa (parillinen-pariton-sääntö, jolloin reiät ja moniosaiset alueet toimivat)
  function taajamassa(ps, x, y) {
    for (var k = 0; k < ps.length; k++) {
      var p = ps[k], bb = p.bb; if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) continue;
      var inside = false;
      for (var r = 0; r < p.rings.length; r++) {
        var g = p.rings[r], n = g.length >> 1;
        for (var i = 0, j = n - 1; i < n; j = i++) {
          var xi = g[2 * i], yi = g[2 * i + 1], xj = g[2 * j], yj = g[2 * j + 1];
          if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
        }
      }
      if (inside) return true;
    }
    return false;
  }
  // Havaittu kirkkaus 0 ... 1 (logaritminen): nimellinen kantama kantamaM (M), etäisyys d (m), vaimennuskerroin sig (1/m), kiikari
  function kirkkaus(kantamaM, d, sig, kiikari) {
    var Rn = kantamaM * 1852, lnb = 2 * Math.log(Rn / Math.max(d, 1)) + SIGMA10 * Rn - sig * d + (kiikari ? Math.log(KIIKARI) : 0);
    var lnb0 = Math.max(0.5, 2 * Math.log(Rn / LAHI) + SIGMA10 * Rn - SIGMA_SELKEA * LAHI);
    return Math.max(0, Math.min(1, lnb / lnb0));
  }

  function create(view, opts) {
    opts = opts || {};
    var THREE = root.THREE, P = root.Paikka, A = root.Aineisto, scene = view.scene, U = view.uniforms;
    var pos = new Float32Array(MAX_PTS * 3), col = new Float32Array(MAX_PTS * 3), alf = new Float32Array(MAX_PTS), meta = [];
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aI', new THREE.BufferAttribute(alf, 1));
    geo.setDrawRange(0, 0);
    var mat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 7 }, uDpr: { value: 1 } }, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
      vertexShader: 'attribute vec3 aColor; attribute float aI; uniform float uPx; uniform float uDpr; varying vec3 vC; varying float vI; void main(){ vC = aColor; vI = aI; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aI > 0.001 ? uPx * uDpr * (0.5 + 0.5 * aI) : 0.0; }',
      fragmentShader: 'varying vec3 vC; varying float vI; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard; float core = smoothstep(0.4, 0.0, r); float halo = pow(1.0 - r, 2.0) * 0.6; gl_FragColor = vec4(vC * (core * 1.9 + halo) * vI + vec3(core * 0.5 * vI), 1.0); }'
    });
    var pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 49; pts.visible = false; scene.add(pts);
    var tiles = new Map(), farTiles = new Map(), virheet = new Map(), yrita = 0, haettu = false, pending = new Set(), items = [], dirty = false, last = { x: 1e9, y: 1e9 }, hT = 0, keskusta = null, nakyvyysM = 0;
    function asetaNakyvyys(m) { nakyvyysM = Number(m) > 0 ? Number(m) : 0; }

    function tileList(cx, cy, z, radius) {
      var ll = P.worldToLonLat(cx, cy), t = P.lonlatToTile(ll.lon, ll.lat, z);
      var tw = 40075016.686 * Math.cos(ll.lat * Math.PI / 180) / Math.pow(2, z), k = Math.ceil(radius / tw) + 1, list = [];
      for (var dy = -k; dy <= k; dy++) for (var dx = -k; dx <= k; dx++) {
        var tx = Math.floor(t.x) + dx, ty = Math.floor(t.y) + dy, c = P.tileLonLat(z, tx, ty, 0.5, 0.5), w = P.lonlatToWorld(c.lon, c.lat);
        var d = Math.hypot(w.x - cx, w.y - cy); if (d <= radius + tw * 0.75) list.push({ x: tx, y: ty, d: d });
      }
      list.sort(function (a, b) { return a.d - b.d; });
      return list;
    }
    // ruudun valopisteet TM35FIN-koordinaateissa: { e, n, h (korkeus maasta), c (väri), r (kantama), g (maanpinta tai null) }
    function buildTile(tx, ty, lyr) {
      var out = [], key = tx + '/' + ty;
      function toEN(q, ext) { var ll = P.tileLonLat(Z, tx, ty, q[0] / ext, q[1] / ext); return P.lonlatToEN(ll.lon, ll.lat); }
      var mk = lyr.maastokuvio, taaj = taajamat(mk), mkExt = mk ? mk.extent : 4096;
      var tie = lyr.tie; if (tie && taaj.length) tie.features.forEach(function (f, fi) {
        if (f.type !== 2 || !VALAISTU_TIE[f.props && f.props.luokka]) return;
        var seed = hash(key + 't' + fi), na = seed < 0.3, km = mkExt / tie.extent;
        f.parts.forEach(function (ln, pi) {
          var acc = STEP_M * (0.3 + 0.7 * hash(key + fi + '/' + pi)), prev = null;
          for (var i = 0; i + 1 < ln.length; i += 2) {
            var en = toEN([ln[i], ln[i + 1]], tie.extent);
            if (prev) {
              var dx = en.e - prev.e, dy = en.n - prev.n, L = Math.hypot(dx, dy), s = 0;
              while (acc <= L) {
                var f2 = acc / L, qx = (ln[i - 2] + (ln[i] - ln[i - 2]) * f2) * km, qy = (ln[i - 1] + (ln[i + 1] - ln[i - 1]) * f2) * km;
                if (taajamassa(taaj, qx, qy)) out.push({ e: prev.e + dx * f2, n: prev.n + dy * f2, h: 8, c: na ? C_NA : C_LED, r: KANT_KATU, g: null });
                acc += STEP_M;
              }
              acc -= L;
            }
            prev = en;
          }
        });
      });
      var rak = lyr.rakennus; if (rak) rak.features.forEach(function (f, fi) {
        if (f.type !== 3 || !f.parts.length) return;
        var seed = hash(key + 'r' + fi); if (seed > 0.65) return;
        var ring = f.parts[0], n = ring.length / 2, sx = 0, sy = 0;
        for (var i = 0; i < n; i++) { sx += ring[2 * i]; sy += ring[2 * i + 1]; }
        if (seed > 0.25 && !taajamassa(taaj, sx / n * mkExt / rak.extent, sy / n * mkExt / rak.extent)) return;   // taajaman ulkopuolella valo vain joka neljännessä rakennuksessa
        var en = toEN([sx / n, sy / n], rak.extent), kpl = seed < 0.25 && taaj.length ? 2 : 1;
        for (var k = 0; k < kpl; k++) {
          var a = hash(key + fi + 'a' + k) * 6.28, rr = 4 + 5 * hash(key + fi + 'b' + k);
          out.push({ e: en.e + Math.cos(a) * rr, n: en.n + Math.sin(a) * rr, h: 2.5 + 5 * hash(key + fi + 'h' + k), c: C_IKK, r: KANT_IKKUNA, g: null });
        }
      });
      return out;
    }
    // Kaukoruutu (z11): taajaman teiltä yksi piste noin 220 m välein, korkeus korkeusmallista (dem: { w, h, v } tai null)
    function buildFar(tx, ty, lyr, dem) {
      var out = [], key = 'F' + tx + '/' + ty, tie = lyr.tie, mk = lyr.maastokuvio, taaj = taajamat(mk);
      if (!tie || !taaj.length) return out;
      var km = (mk ? mk.extent : 4096) / tie.extent;
      tie.features.forEach(function (f, fi) {
        if (f.type !== 2 || !VALAISTU_TIE[f.props && f.props.luokka]) return;
        var na = hash(key + 't' + fi) < 0.3;
        f.parts.forEach(function (ln, pi) {
          var acc = STEP_F * hash(key + fi + '/' + pi), prev = null, pq = null;
          for (var i = 0; i + 1 < ln.length; i += 2) {
            var u = ln[i] / tie.extent, w = ln[i + 1] / tie.extent, ll = P.tileLonLat(ZF, tx, ty, u, w), en = P.lonlatToEN(ll.lon, ll.lat);
            if (prev) {
              var dx = en.e - prev.e, dy = en.n - prev.n, L = Math.hypot(dx, dy);
              while (acc <= L) {
                var f2 = acc / L, qu = pq[0] + (u - pq[0]) * f2, qw = pq[1] + (w - pq[1]) * f2;
                if (taajamassa(taaj, qu * tie.extent * km, qw * tie.extent * km)) {
                  var g = 0;
                  if (dem && dem.v) { var ix = Math.max(0, Math.min(dem.w - 1, Math.floor(qu * dem.w))), iy = Math.max(0, Math.min(dem.h - 1, Math.floor(qw * dem.h))), hv = dem.v[iy * dem.w + ix]; if (isFinite(hv)) g = Math.max(0, hv - VEDENPINTA); }
                  out.push({ e: prev.e + dx * f2, n: prev.n + dy * f2, h: 9, c: na ? C_NA : C_LED, r: KANT_KAUKO, g: g, far: true });
                }
                acc += STEP_F;
              }
              acc -= L;
            }
            prev = en; pq = [u, w];
          }
        });
      });
      return out;
    }
    function rebuild() {
      // lähimmät ruudut ensin, jotta pisteiden yläraja karsii kaukaisimmat
      var o0 = P.getOrigin(), cx = last.x + o0.e, cy = last.y + o0.n, order = [];
      tiles.forEach(function (t, k) { if (t.length) order.push({ t: t, d: Math.hypot(t[0].e - cx, t[0].n - cy) }); });
      order.sort(function (a, b) { return a.d - b.d; });
      items = []; order.forEach(function (q) { for (var i = 0; i < q.t.length && items.length < MAX_PTS - MAX_FAR; i++) items.push(q.t[i]); });
      // kaukovalot lähialueen ulkopuolelta (lähialueella samat tiet ovat jo tarkempina pisteinä)
      var nNear = items.length, far = [];
      farTiles.forEach(function (t) { for (var i = 0; i < t.length; i++) { var d = Math.hypot(t[i].e - cx, t[i].n - cy); if (d > RADIUS_M && d < RADIUS_F) far.push({ it: t[i], d: d }); } });
      if (far.length > MAX_PTS - nNear) { far.sort(function (a, b) { return a.d - b.d; }); far.length = MAX_PTS - nNear; }
      far.forEach(function (q) { items.push(q.it); });
      // maamerkkien lentoestevalot (kiinteä punainen huipussa) ja Näsinneulan valaistu näköalatasanne: yöllä tärkeimmät tunnistettavat kohteet kaupungin valojen joukossa
      var tp = view.landmarks && view.landmarks.tops ? view.landmarks.tops() : null;
      if (tp) Object.keys(tp).forEach(function (k) {
        var t = tp[k]; if (!t || !(t.y > 40)) return;
        if (items.length < MAX_PTS) items.push({ e: t.e, n: t.n, h: 0, g: t.y - 0.5, c: C_ESTE, r: k === 'nasinneula' ? 8 : 5, far: true });
        if (k === 'nasinneula') for (var q = 0; q < 10 && items.length < MAX_PTS; q++) { var a = q / 10 * 6.2832; items.push({ e: t.e + Math.cos(a) * 13.5, n: t.n + Math.sin(a) * 13.5, h: 0, g: t.y - 168 + 126.5, c: C_IKK, r: 4, far: true }); }
      });
      var o = P.getOrigin();
      for (var i = 0; i < items.length; i++) { var it = items[i]; pos[i * 3] = it.e - o.e; pos[i * 3 + 1] = (it.g || 0) + it.h; pos[i * 3 + 2] = -(it.n - o.n); col[i * 3] = it.c[0]; col[i * 3 + 1] = it.c[1]; col[i * 3 + 2] = it.c[2]; }
      geo.attributes.position.needsUpdate = true; geo.attributes.aColor.needsUpdate = true; geo.setDrawRange(0, items.length); dirty = false;
    }
    // maanpinnan korkeus maastosta, kun se on rakennettu; tarkistetaan erissä
    function updateHeights(budget) {
      var T = view.terrain; if (!T || !T.heightAt) return;
      var o = P.getOrigin(), n = 0;
      for (var i = 0; i < items.length && n < budget; i++) {
        var it = items[i]; if (it.g != null || it.far) continue;
        var h = T.heightAt(it.e - o.e, it.n - o.n); if (h == null) continue;
        it.g = Math.max(0, h); pos[i * 3 + 1] = it.g + it.h; n++;
      }
      if (n) geo.attributes.position.needsUpdate = true;
    }
    function sync(x, y) {
      if (!A || !A.layers) return;
      var nyt = Date.now();
      if (Math.hypot(x - last.x, y - last.y) < 800 && haettu && !(yrita && nyt > yrita)) return;
      last = { x: x, y: y }; yrita = 0; dirty = true; haettu = true;   // kaukovalojen rajaus lähialueen ulkopuolelle lasketaan uudelleen
      function epaonnistui(k) { var n = (virheet.get(k) || 0) + 1; virheet.set(k, n); pending.delete(k); if (n < 4) yrita = Date.now() + 5000; }
      var near = tileList(x, y, Z, RADIUS_M), far = tileList(x, y, ZF, RADIUS_F);
      near.forEach(function (t) {
        var k = t.x + '/' + t.y; if (tiles.has(k) || pending.has(k) || (virheet.get(k) || 0) >= 4) return;
        pending.add(k);
        A.layers(Z, t.x, t.y, ['tie', 'rakennus', 'maastokuvio']).then(function (l) { if (!l) return epaonnistui(k); tiles.set(k, buildTile(t.x, t.y, l)); pending.delete(k); dirty = true; }, function () { epaonnistui(k); });
      });
      far.forEach(function (t) {
        var k = 'F' + t.x + '/' + t.y; if (farTiles.has(k) || pending.has(k) || (virheet.get(k) || 0) >= 4) return;
        pending.add(k);
        var demP = A.png && A.terrainHeights ? A.png('dem', ZF, t.x, t.y).then(function (img) { return img ? { w: img.w, h: img.h, v: A.terrainHeights(img) } : null; }, function () { return null; }) : Promise.resolve(null);
        Promise.all([A.layers(ZF, t.x, t.y, ['tie', 'maastokuvio']), demP]).then(function (r) { if (!r[0]) return epaonnistui(k); farTiles.set(k, buildFar(t.x, t.y, r[0], r[1])); pending.delete(k); dirty = true; }, function () { epaonnistui(k); });
      });
      // kaukaiset ruudut pois muistista
      var keep = new Set(near.map(function (t) { return t.x + '/' + t.y; }));
      tiles.forEach(function (v, k) { if (!keep.has(k)) { tiles.delete(k); dirty = true; } });
      var keepF = new Set(far.map(function (t) { return 'F' + t.x + '/' + t.y; }));
      farTiles.forEach(function (v, k) { if (!keepF.has(k)) { farTiles.delete(k); dirty = true; } });
    }
    // Päivitys joka kuvalla: st = aluksen tila, pimeys 0 ... 1
    function paivita(st, pimeys, dt) {
      if (pimeys <= 0.01) { pts.visible = false; if (U.uGlowI) U.uGlowI.value = 0; return; }
      sync(st.x, st.y);
      if (dirty) rebuild();
      hT += dt || 0; if (hT > 1.5) { hT = 0; updateHeights(400); }
      var cam = view.camera.getWorldPosition(tmp), kiik = !!(view.isBino && view.isBino());
      mat.uniforms.uDpr.value = view.renderer.getPixelRatio(); mat.uniforms.uPx.value = kiik ? 11 : 8;
      var sig = nakyvyysM > 0 ? Math.max(3.0 / nakyvyysM, SIGMA_SELKEA) : SIGMA_SELKEA;   // Allardin laki kuten loistoilla
      for (var i = 0; i < items.length; i++) {
        var dx = cam.x - pos[i * 3], dz = cam.z - pos[i * 3 + 2];
        alf[i] = kirkkaus(items[i].r, Math.hypot(dx, dz), sig, kiik) * pimeys;
      }
      geo.attributes.aI.needsUpdate = true; pts.visible = items.length > 0;
      // taivaan hehku kaupungin suuntaan
      if (U.uGlowI && U.uGlowDir) {
        if (!keskusta) { var w = P.lonlatToEN(KESKUSTA.lon, KESKUSTA.lat); keskusta = { e: w.e, n: w.n }; }
        var o = P.getOrigin(), gx = keskusta.e - o.e - cam.x, gz = -(keskusta.n - o.n) - cam.z, gd = Math.hypot(gx, gz);
        U.uGlowDir.value.set(gx / Math.max(1, gd), 0, gz / Math.max(1, gd));
        U.uGlowI.value = pimeys * 0.16 * Math.max(0.15, 1 - gd / 14000) * (nakyvyysM > 0 ? Math.min(1, nakyvyysM / 10000) : 1);
      }
    }
    var tmp = new THREE.Vector3();
    function rebase() { dirty = true; }
    function tilasto() { var kauko = 0; for (var i = 0; i < items.length; i++) if (items[i].far) kauko++; return { ruutuja: tiles.size, kaukoruutuja: farTiles.size, pisteita: items.length, kaukopisteita: kauko, ladataan: pending.size }; }
    return { paivita: paivita, rebase: rebase, tilasto: tilasto, asetaNakyvyys: asetaNakyvyys, points: pts };
  }

  var api = { create: create, hash: hash, taajamat: taajamat, taajamassa: taajamassa, kirkkaus: kirkkaus };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Kaupunginvalot3D = api;
})(typeof window !== 'undefined' ? window : globalThis);
