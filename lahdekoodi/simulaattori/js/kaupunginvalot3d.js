/* Simulaattori – kaupungin ja rannan valot yöllä (30.12.2026).
 *
 * Yöllä Näsijärven etelärannalla näkyy Tampereen valomeri: katuvalot, rakennusten valaistut ikkunat ja taivaan hehku kaupungin suunnassa.
 * Ilman niitä yönäkymä oli pikimusta, jossa näkyivät vain loistot. Valot tehdään z14-ruutujen tie- ja rakennus-kerroksista (sama MVT-aineisto
 * kuin maastossa) aluksen ympäriltä: katuvalo noin 45 m välein teiden varsilla 8 m korkeudella ja 1-2 valaistua ikkunaa noin 65 %:ssa rakennuksista.
 * Pisteet piirretään samanlaisina hehkuvina pistespriteinä kuin loistot (valot3d.js), syvyystesti päällä (mäet ja rakennukset peittävät), ja kirkkaus
 * havaitaan logaritmisesti etäisyyden mukaan (täysi 150 m:n päässä, kynnys katuvalolla 3,5 km ja ikkunalla 2 km, kiikarilla kaksinkertainen).
 * Taivaan hehku: nakyma.js:n taivasvarjostimen uGlowDir/uGlowI (suunta kaupungin keskustaan, voimakkuus etäisyyden mukaan).
 *
 * Korkeus: maaston heightAt, kun maasto on rakennettu; muuten 0 ja korkeus tarkistetaan uudelleen myöhemmin. Ruudut luetaan vasta hämärässä. */
(function (root) {
  'use strict';
  var Z = 14, RADIUS_M = 4500, STEP_M = 45, MAX_PTS = 16000, RANGE_KATU = 3500, RANGE_IKKUNA = 2000, LAHI = 150;
  var KESKUSTA = { lon: 23.7610, lat: 61.4978 };   // Tampereen keskusta (Keskustori): taivaan hehkun suunta
  var C_LED = [1.0, 0.93, 0.80], C_NA = [1.0, 0.70, 0.36], C_IKK = [1.0, 0.82, 0.56];

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }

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
    var tiles = new Map(), pending = new Set(), items = [], dirty = false, last = { x: 1e9, y: 1e9 }, hT = 0, keskusta = null, nakyvyysM = 0;
    function asetaNakyvyys(m) { nakyvyysM = Number(m) > 0 ? Number(m) : 0; }

    function tileList(cx, cy) {
      var ll = P.worldToLonLat(cx, cy), t = P.lonlatToTile(ll.lon, ll.lat, Z);
      var tw = 40075016.686 * Math.cos(ll.lat * Math.PI / 180) / Math.pow(2, Z), k = Math.ceil(RADIUS_M / tw) + 1, list = [];
      for (var dy = -k; dy <= k; dy++) for (var dx = -k; dx <= k; dx++) {
        var tx = Math.floor(t.x) + dx, ty = Math.floor(t.y) + dy, c = P.tileLonLat(Z, tx, ty, 0.5, 0.5), w = P.lonlatToWorld(c.lon, c.lat);
        var d = Math.hypot(w.x - cx, w.y - cy); if (d <= RADIUS_M + tw * 0.75) list.push({ x: tx, y: ty, d: d });
      }
      list.sort(function (a, b) { return a.d - b.d; });
      return list;
    }
    // ruudun valopisteet TM35FIN-koordinaateissa: { e, n, h (korkeus maasta), c (väri), r (kantama), g (maanpinta tai null) }
    function buildTile(tx, ty, lyr) {
      var out = [], key = tx + '/' + ty;
      function toEN(q, ext) { var ll = P.tileLonLat(Z, tx, ty, q[0] / ext, q[1] / ext); return P.lonlatToEN(ll.lon, ll.lat); }
      var tie = lyr.tie; if (tie) tie.features.forEach(function (f, fi) {
        if (f.type !== 2) return;
        var seed = hash(key + 't' + fi), na = seed < 0.3;
        f.parts.forEach(function (ln, pi) {
          var acc = STEP_M * (0.3 + 0.7 * hash(key + fi + '/' + pi)), prev = null;
          for (var i = 0; i + 1 < ln.length; i += 2) {
            var en = toEN([ln[i], ln[i + 1]], tie.extent);
            if (prev) {
              var dx = en.e - prev.e, dy = en.n - prev.n, L = Math.hypot(dx, dy), s = 0;
              while (acc <= L) { var f2 = acc / L; out.push({ e: prev.e + dx * f2, n: prev.n + dy * f2, h: 8, c: na ? C_NA : C_LED, r: RANGE_KATU, g: null }); acc += STEP_M; }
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
        var en = toEN([sx / n, sy / n], rak.extent), kpl = seed < 0.25 ? 2 : 1;
        for (var k = 0; k < kpl; k++) {
          var a = hash(key + fi + 'a' + k) * 6.28, rr = 4 + 5 * hash(key + fi + 'b' + k);
          out.push({ e: en.e + Math.cos(a) * rr, n: en.n + Math.sin(a) * rr, h: 2.5 + 5 * hash(key + fi + 'h' + k), c: C_IKK, r: RANGE_IKKUNA, g: null });
        }
      });
      return out;
    }
    function rebuild() {
      // lähimmät ruudut ensin, jotta pisteiden yläraja karsii kaukaisimmat
      var o0 = P.getOrigin(), cx = last.x + o0.e, cy = last.y + o0.n, order = [];
      tiles.forEach(function (t, k) { if (t.length) order.push({ t: t, d: Math.hypot(t[0].e - cx, t[0].n - cy) }); });
      order.sort(function (a, b) { return a.d - b.d; });
      items = []; order.forEach(function (q) { for (var i = 0; i < q.t.length && items.length < MAX_PTS; i++) items.push(q.t[i]); });
      var o = P.getOrigin();
      for (var i = 0; i < items.length; i++) { var it = items[i]; pos[i * 3] = it.e - o.e; pos[i * 3 + 1] = (it.g || 0) + it.h; pos[i * 3 + 2] = -(it.n - o.n); col[i * 3] = it.c[0]; col[i * 3 + 1] = it.c[1]; col[i * 3 + 2] = it.c[2]; }
      geo.attributes.position.needsUpdate = true; geo.attributes.aColor.needsUpdate = true; geo.setDrawRange(0, items.length); dirty = false;
    }
    // maanpinnan korkeus maastosta, kun se on rakennettu; tarkistetaan erissä
    function updateHeights(budget) {
      var T = view.terrain; if (!T || !T.heightAt) return;
      var o = P.getOrigin(), n = 0;
      for (var i = 0; i < items.length && n < budget; i++) {
        var it = items[i]; if (it.g != null) continue;
        var h = T.heightAt(it.e - o.e, it.n - o.n); if (h == null) continue;
        it.g = Math.max(0, h); pos[i * 3 + 1] = it.g + it.h; n++;
      }
      if (n) geo.attributes.position.needsUpdate = true;
    }
    function sync(x, y) {
      if (!A || !A.layers) return;
      if (Math.hypot(x - last.x, y - last.y) < 800 && tiles.size) return;
      last = { x: x, y: y };
      tileList(x, y).forEach(function (t) {
        var k = t.x + '/' + t.y; if (tiles.has(k) || pending.has(k)) return;
        pending.add(k);
        A.layers(Z, t.x, t.y, ['tie', 'rakennus']).then(function (l) { tiles.set(k, l ? buildTile(t.x, t.y, l) : []); pending.delete(k); dirty = true; }, function () { tiles.set(k, []); pending.delete(k); });
      });
      // kaukaiset ruudut pois muistista
      var keep = new Set(tileList(x, y).map(function (t) { return t.x + '/' + t.y; }));
      tiles.forEach(function (v, k) { if (!keep.has(k)) { tiles.delete(k); dirty = true; } });
    }
    // Päivitys joka kuvalla: st = aluksen tila, pimeys 0 ... 1
    function paivita(st, pimeys, dt) {
      if (pimeys <= 0.01) { pts.visible = false; if (U.uGlowI) U.uGlowI.value = 0; return; }
      sync(st.x, st.y);
      if (dirty) rebuild();
      hT += dt || 0; if (hT > 1.5) { hT = 0; updateHeights(400); }
      var cam = view.camera.getWorldPosition(tmp), kiik = !!(view.isBino && view.isBino()), kk = kiik ? 2 : 1;
      mat.uniforms.uDpr.value = view.renderer.getPixelRatio(); mat.uniforms.uPx.value = kiik ? 11 : 8;
      var lnLahi = Math.log(LAHI), sigX = nakyvyysM > 0 ? Math.max(0, 3.0 / nakyvyysM - 0.000139) : 0;   // sumun lisävaimennus (Allardin laki)
      for (var i = 0; i < items.length; i++) {
        var dx = cam.x - pos[i * 3], dz = cam.z - pos[i * 3 + 2], d = Math.hypot(dx, dz), R = items[i].r * kk;
        var v = Math.max(0, Math.min(1, (2 * (Math.log(R) - Math.log(Math.max(d, 1))) - sigX * d) / (2 * (Math.log(R) - lnLahi))));
        alf[i] = v * pimeys;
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
    function tilasto() { return { ruutuja: tiles.size, pisteita: items.length, ladataan: pending.size }; }
    return { paivita: paivita, rebase: rebase, tilasto: tilasto, asetaNakyvyys: asetaNakyvyys, points: pts };
  }

  var api = { create: create, hash: hash };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Kaupunginvalot3D = api;
})(typeof window !== 'undefined' ? window : globalThis);
