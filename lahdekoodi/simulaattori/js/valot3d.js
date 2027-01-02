/* Simulaattori – yön valot (vaihe 4, 28.10.2026): loistojen ja valoviittojen valot valotunnusten mukaan sekä aluksen valonheitin.
 *
 * Loistot: Merkit3D.valot() -lista (Väyläviraston turvalaiterekisteri: valotunnus, valon korkeus, sektorit, näkyvyys). Jokainen valo piirretään hehkuvana
 * pisteenä (additiivinen, syvyystesti päällä, joten maasto peittää valon). Väri on katsojan suunnassa olevan sektorin väri, ja sektorin ulkopuolelta
 * valoa ei näy. Sektorit ovat merikartan tapaan suuntia merelta valoa kohti. Kirkkaus himmenee näkyvyysetäisyyden mukaan ja hämärän mukaan
 * (pimeys 0 päivällä, 1 yöllä). Rytmi tulkitaan valotunnuksesta (rytmi()).
 *
 * Valonheittimet: kaksi kohdevaloa (THREE.SpotLight) ohjaamon katolla ruorimiehen ja navigoijan yläpuolella, kummallakin oma, suunta keulasta (aste, positiivinen oikealle).
 * Paikat (heitinX, heitinY, heitinSivu) ovat Repan. Muulla veneellä paikat tulevat näkymältä (view.veneenHeittimet: veneiden taulukon vara-arvot ja ladatusta
 * mallista mitatut hakuvalot, Turvalla targakaaressa ruorimies vasemmalla ja navigoija oikealla), ja ne päivittyvät, kun malli on ladattu (view.onBoatModel). Valaisee Lambert-materiaalit (maasto,
 * rakennukset, veneet, sillat, laiturit), vesi saa valaistun alueen omassa shaderissaan (nakyma.js uSpot*), ja keila näkyy ilmassa heikkona kartiona.
 * Valo on aina näkymässä (voimakkuus 0, kun pois), jotta valojen määrän muutos ei käännä varjostimia uudelleen kesken ajon.
 *
 * Moduuli toimii selaimessa (window.Valot3D) ja Nodessa (module.exports, vain valotunnusten tulkinta). */
(function (root) {
  'use strict';
  var RAD = Math.PI / 180;

  // ---------- valotunnus ----------
  // Tulkitsee esim. "VQ (3) 5 s", "Fl 5 s", "Q", "Iso 4 s", "Oc (2) 8 s", "LFl 10 s", "F", "Al WR", "VQ (6) + LFl 10 s", "Fl (2+1) 10 s".
  // Palauttaa { laji, ryhma, ryhmat, pitka, jakso } (jakso sekunteina). ryhmat = yhdistetyn ryhmävilkun osaryhmät, pitka = ryhmän jälkeen kestovilkku
  // (etelämerkki: NPv (6) + V 10 s tai Pv (6) + V 15 s, lisävilkun pituus vähintään 2 s; Liikenneviraston määräys 28.5.2015, 12 §).
  function tulkitse(txt) {
    var s = String(txt || '').replace(/,/g, '.').trim();
    var m = /^(?:Al\.?\s*)?(F|LFl|Fl|IVQ|IQ|VQ|UQ|Q|Iso|Oc|Mo)\b\s*(?:\(([^)]*)\))?\s*(\+\s*LFl\b)?\s*(?:[A-Za-z]{1,3}\.?\s+)?(\d+(?:\.\d+)?)?\s*s?/i.exec(s);
    if (!m) return { laji: 'F', ryhma: 1, ryhmat: null, pitka: false, jakso: 0 };
    var laji = m[1].toUpperCase().replace('LFL', 'LFl').replace('FL', 'Fl').replace('ISO', 'Iso').replace('OC', 'Oc').replace('MO', 'Mo');
    var osat = m[2] ? m[2].split('+').map(function (x) { return parseInt(x, 10) || 0; }).filter(function (x) { return x > 0; }) : [];
    var ryhma = 1, g = osat.reduce(function (a, b) { return a + b; }, 0);
    if (g > 0 && laji !== 'Mo') ryhma = g;
    return { laji: laji, ryhma: ryhma, ryhmat: osat.length > 1 && laji !== 'Mo' ? osat : null, pitka: !!m[3], jakso: m[4] ? Number(m[4]) : 0 };
  }
  // Valon tila hetkellä t (s): 0 ... 1, reunat pehmennetty hieman
  function rytmi(tun, t) {
    var L = tun.laji, n = tun.ryhma, P = tun.jakso, ph;
    // Tarkka valotunnus (Väylävirasto): n välähdystä (välähdys + tauko), sitten pimeää jakson loppuun, esim. 5 x (0,20 + 0,25) + 3,75 = 6,00 s
    if (tun.tarkka) {
      var k = tun.tarkka, jv = k[1] + k[2], Pt = k[0] * jv + k[3];
      if (Pt > 0) { var pt = ((t % Pt) + Pt) % Pt; return pt < k[0] * jv && (pt % jv) < k[1] ? 1 : 0; }
    }
    // n välähdystä (kesto, väli) jakson alussa, loppu pimeää. Yhdistetyssä ryhmässä (ryhmat) osaryhmien välissä on pidempi tauko (ryhmaVali).
    // pitka: ryhmän jälkeen kestovilkku (2 s).
    function pulssit(kesto, vali, ryhmaVali) {
      var x = ph, jaks = kesto + vali, osat = tun.ryhmat || [n];
      for (var gi = 0; gi < osat.length; gi++) {
        for (var i = 0; i < osat[gi]; i++) { if (x < kesto) return 1; if (x < jaks) return 0; x -= jaks; }
        if (gi < osat.length - 1) { var lisa = Math.max(0, (ryhmaVali || vali * 2.5) - vali); if (x < lisa) return 0; x -= lisa; }
      }
      if (tun.pitka) return x < 2.0 ? 1 : 0;
      return 0;
    }
    if (L === 'F') return 1;
    if (L === 'Q' || L === 'VQ' || L === 'UQ' || L === 'IQ' || L === 'IVQ') {
      var f = L === 'Q' || L === 'IQ' ? 1 : L === 'UQ' ? 4 : 2, jj = 1 / f, on = jj * 0.42;
      if (n > 1 || P > 0 || tun.pitka) { // ryhmä tai jakso: n välähdystä, sitten pimeää jakson loppuun (IQ: jatkuva, mutta tauko jakson lopussa)
        var Pq = P || (n * jj + (tun.pitka ? 2 + 3 : 2));
        ph = ((t % Pq) + Pq) % Pq;
        if (L === 'IQ' || L === 'IVQ') { var dark = Math.max(0.5, Pq * 0.25); return ph > Pq - dark ? 0 : (ph % jj) < on ? 1 : 0; }
        return pulssit(on, jj - on);
      }
      ph = ((t % jj) + jj) % jj; return ph < on ? 1 : 0;
    }
    if (L === 'Iso') { var Pi = P || 2; ph = ((t % Pi) + Pi) % Pi; return ph < Pi / 2 ? 1 : 0; }
    if (L === 'Oc') {                    // pimennys: valo on päällä suurimman osan jaksosta, n lyhyttä pimennystä
      var Po = P || 4; ph = ((t % Po) + Po) % Po;
      var d = Math.min(1, Po * 0.2 / Math.max(1, n * 0.6)), x2 = ph;
      for (var k = 0; k < n; k++) { if (x2 < d) return 0; if (x2 < d * 2) return 1; x2 -= d * 2; }
      return 1;
    }
    if (L === 'LFl') { var Pl = P || 10; ph = ((t % Pl) + Pl) % Pl; return pulssit(2, Math.max(1, Pl / Math.max(1, n) - 2)); }
    if (L === 'Mo') { var Pm = P || 8; ph = ((t % Pm) + Pm) % Pm; return ph < 0.4 || (ph > 0.8 && ph < 2.0) ? 1 : 0; }
    // Fl (välähdys): 0,5 s tai jakson mukaan lyhyempi
    var Pf = P || Math.max(2, n * 1.5 + 1); ph = ((t % Pf) + Pf) % Pf;
    var kesto = Math.min(0.6, Pf / (n * 3)), vali = Math.max(0.6, kesto * 2);
    if (n > 1 && n * (kesto + vali) > Pf * 0.75) vali = Math.max(kesto, Pf * 0.75 / n - kesto);   // lyhyt jakso: välähdykset mahtuvat jaksoon ja loppuun jää selvä tauko
    return pulssit(kesto, vali);
  }
  // Sektorin valinta katsojan suunnasta: suunta merelta valoa kohti (tosisuunta, aste)
  function sektori(sek, suunta) {
    if (!sek || !sek.length) return null;
    for (var i = 0; i < sek.length; i++) {
      var a = ((Number(sek[i].alku) % 360) + 360) % 360, b = ((Number(sek[i].loppu) % 360) + 360) % 360, s = ((suunta % 360) + 360) % 360;
      if (a === b ? true : a < b ? s >= a && s <= b : s >= a || s <= b) return sek[i];
    }
    return false;
  }

  // ---------- selain: valot ja valonheitin ----------
  function create(view, opts) {
    opts = opts || {};
    var THREE = root.THREE, P = root.Paikka, scene = view.scene, U = view.uniforms;
    // Näkyvyysmalli (30.12.2026): valon kirkkaus havaitaan logaritmisesti; täysi kirkkaus alle valoLahiM:n päässä, kynnys nimellisellä kantamalla (nakyvyys, M).
    // Maantieteellinen kantama 2,03 M * (sqrt(h_valo) + sqrt(h_silmä)) katkaisee valon horisontin taakse. Kiikari (7x50) kerää noin 50-kertaisesti valoa, joten
    // kantama kerrotaan kiikariKerroin-arvolla ja piste piirretään suurempana. Heijastimet: valo kulkee matkan kahdesti (1/d^4), havaittuna logaritmisesti:
    // täysi kirkkaus heijLahiM:n päässä, kynnys heijMatka-etäisyydellä (noin 1 Mcd:n valonheitin, selkeä sää).
    // Sumu (31.12.2026, Allardin laki): valaistusvoimakkuus E = I exp(-sigma d) / d^2. Nimellinen kantama Rn on määritelty 10 M:n näkyvyydelle (sigma10 = 3 / 18 520 m),
    // joten E / kynnys = (Rn / d)^2 exp(sigma10 Rn - sigma d). Kirkkaus on tämän logaritmi suhteessa arvoon valoLahiM:n päässä selkeällä säällä. Kiikari (7x50)
    // vahvistaa pistemäistä valoa noin 40-kertaisesti (kiikariVahvistus). Heijastin: valo kulkee matkan kahdesti, (Rh / d)^4 exp(-2 sigma d).
    var S = { valoPx: 15, heijPx: 8, heijMatka: 2500, heijLahiM: 700, valoLahiM: 400, kiikariVahvistus: 40, heijKiikariKerroin: 1.8, sigma10: 3 / 18520, sigmaSelkea: 0.000139, heitinKulma: 5.5, heitinMatka: 900, heitinI: 3.2, heitinX: 1.1, heitinY: 3.05, heitinSivu: 0.75, keilaPituus: 320, keilaAlfa: 0.075 };
    if (opts.settings) for (var k in opts.settings) S[k] = opts.settings[k];

    // loistot: pistepilvi, jonka attribuutit päivitetään joka kuvalla
    var maxN = 400, pos = new Float32Array(maxN * 3), col = new Float32Array(maxN * 3), alf = new Float32Array(maxN);
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aI', new THREE.BufferAttribute(alf, 1));
    geo.setDrawRange(0, 0);
    var mat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: S.valoPx }, uDpr: { value: 1 } }, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
      vertexShader: 'attribute vec3 aColor; attribute float aI; uniform float uPx; uniform float uDpr; varying vec3 vC; varying float vI; void main(){ vC = aColor; vI = aI; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aI > 0.001 ? uPx * uDpr * (0.55 + 0.45 * aI) : 0.0; }',
      fragmentShader: 'varying vec3 vC; varying float vI; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard; float core = smoothstep(0.35, 0.0, r); float halo = pow(1.0 - r, 2.2) * 0.55; gl_FragColor = vec4(vC * (core * 1.6 + halo) * vI + vec3(core * 0.6 * vI), 1.0); }'
    });
    var pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 50; scene.add(pts);
    var lista = [], listaSrc = null, vaihe = [];

    // heijastimet (viitat, poijut, reunamerkit, kummelit): pienet välkkeet, jotka syttyvät valonheittimen keilassa. Heijastin palauttaa valon
    // takaisin valon suuntaan, joten katolla olevan valonheittimen alla oleva silmä näkee sen selkeällä säällä paljon kauempaa kuin
    // keila valaisee maastoa (S.heijMatka vs. S.heitinMatka). Sumussa valo kulkee matkan kahdesti, joten matka on enintään puolet näkyvyydestä.
    var maxH = 900, hPos = new Float32Array(maxH * 3), hCol = new Float32Array(maxH * 3), hAlf = new Float32Array(maxH);
    var hGeo = new THREE.BufferGeometry();
    hGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3)); hGeo.setAttribute('aColor', new THREE.BufferAttribute(hCol, 3)); hGeo.setAttribute('aI', new THREE.BufferAttribute(hAlf, 1));
    hGeo.setDrawRange(0, 0);
    var hMat = mat.clone(); hMat.uniforms = { uPx: { value: S.heijPx }, uDpr: { value: 1 } };
    var hPts = new THREE.Points(hGeo, hMat); hPts.frustumCulled = false; hPts.renderOrder = 51; scene.add(hPts);
    var hLista = [], hSrc = null, nakyvyysM = 0;

    // valonheittimet ohjaamon katolla ruorimiehen (oikea) ja navigoijan (vasen) yläpuolella (rig: +x keula, +y ylös, +z oikea puoli).
    // Kummallakin on oma valonsa: 'helm' ja 'nav'.
    function teeHeitin(id, sivu) {
      var h = { id: id, on: false, kulma: 0, korotus: -1.5 };
      h.spot = new THREE.SpotLight(0xfff1d6, 0, S.heitinMatka, S.heitinKulma * RAD, 0.45, 1);
      var vp = view.veneenHeittimet ? view.veneenHeittimet() : null, p0 = vp && vp[id];   // muun veneen heittimen paikka (null = Repan oletus)
      if (p0) h.spot.position.set(p0.x, p0.y, p0.z); else h.spot.position.set(S.heitinX, S.heitinY, sivu * S.heitinSivu);
      view.rig.add(h.spot);
      h.tgt = new THREE.Object3D(); view.rig.add(h.tgt); h.spot.target = h.tgt;
      // näkyvä keila: kartio kärki valossa, avautuu valon suuntaan
      var g = new THREE.ConeGeometry(Math.tan(S.heitinKulma * RAD) * S.keilaPituus, S.keilaPituus, 28, 1, true);
      g.translate(0, -S.keilaPituus / 2, 0); g.rotateZ(Math.PI / 2);   // kärki origossa, kartio +x-suuntaan
      h.mat = new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 }, uL: { value: S.keilaPituus } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false,
        vertexShader: 'varying float vX; varying vec3 vN; varying vec3 vP; void main(){ vX = position.x; vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float uA; uniform float uL; varying float vX; varying vec3 vN; varying vec3 vP; void main(){ float r = abs(dot(normalize(vN), normalize(-vP))); float a = uA * r * r * pow(1.0 - clamp(vX / uL, 0.0, 1.0), 1.6) * smoothstep(0.0, 6.0, vX); gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * a, 1.0); }'
      });
      h.keila = new THREE.Mesh(g, h.mat); h.keila.frustumCulled = false; h.keila.renderOrder = 60; h.keila.position.copy(h.spot.position); h.keila.visible = false; view.rig.add(h.keila);
      h.wPos = new THREE.Vector3(); h.wDir = new THREE.Vector3(1, 0, 0);
      return h;
    }
    var heittimet = { helm: teeHeitin('helm', 1), nav: teeHeitin('nav', -1) };
    // kun veneen malli on ladattu ja mitattu, heittimet siirretään mallin hakuvalojen kohdalle
    if (view.onBoatModel) view.onBoatModel(function () {
      var vp = view.veneenHeittimet ? view.veneenHeittimet() : null; if (!vp) return;
      ['helm', 'nav'].forEach(function (id) { var p = vp[id], h = heittimet[id]; if (p && h) { h.spot.position.set(p.x, p.y, p.z); h.keila.position.copy(h.spot.position); } });
    });
    var tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
    function hh(id) { return heittimet[id] || heittimet.helm; }
    function asetaHeitin(id, on) { hh(id).on = !!on; }
    function asetaSuunta(id, deg) { hh(id).kulma = Math.max(-170, Math.min(170, Number(deg) || 0)); }
    // näkyvyys metreinä (0 = selkeä sää), rajaa heijastimien näkymistä
    function asetaNakyvyys(m) { nakyvyysM = Number(m) > 0 ? Number(m) : 0; }

    function rakennaHeijastimet() {
      var v = view.aids.heijastimet ? view.aids.heijastimet() : [];
      if (v === hSrc) return;
      hSrc = v; hLista = (v || []).slice(0, maxH);
      hLista.forEach(function (h, i) {
        hPos[i * 3] = h.x; hPos[i * 3 + 1] = h.z; hPos[i * 3 + 2] = -h.y;
        hCol[i * 3] = h.rgb[0]; hCol[i * 3 + 1] = h.rgb[1]; hCol[i * 3 + 2] = h.rgb[2];
      });
      hGeo.attributes.position.needsUpdate = true; hGeo.attributes.aColor.needsUpdate = true; hGeo.setDrawRange(0, hLista.length);
    }

    function rakennaLista() {
      var v = view.aids.valot ? view.aids.valot() : [];
      if (v === listaSrc) return;
      listaSrc = v; lista = (v || []).slice(0, maxN); vaihe = [];
      lista.forEach(function (l, i) {
        var h = l.valoKorkeus != null ? Number(l.valoKorkeus) : 3;
        // Valon korkeus on aineistossa vedenpinnasta (31.12.2026): aiemmin siihen lisättiin maanpinnan korkeus, jolloin kiinteän loiston valopiste oli
        // maanpinnan verran lyhdyn yläpuolella (Rypynniemi 2,7 m, Mustalahti 1,6 m). Sama sääntö kuin 3D-mallissa: vähintään 2,5 m maanpinnasta.
        var mp = l.maanpinta > 0 ? l.maanpinta : 0;
        pos[i * 3] = l.x; pos[i * 3 + 1] = h > 0 ? Math.max(h, mp > 0 ? mp + 2.5 : 2.15) : mp + 3; pos[i * 3 + 2] = -l.y;
        l._tun = tulkitse(l.valotunnus); if (l.tarkka && l.tarkka.length === 4) l._tun.tarkka = l.tarkka;
        var s = String(l.numero || l.nimi || i); var hsh = 0; for (var c = 0; c < s.length; c++) hsh = (hsh * 31 + s.charCodeAt(c)) % 9973;
        vaihe[i] = (hsh / 9973) * 30;     // toistettava vaihe, etteivät kaikki valot vilku samaan tahtiin
      });
      geo.attributes.position.needsUpdate = true; geo.setDrawRange(0, lista.length);
    }

    // Päivitys joka kuvalla: st = aluksen tila (x, y, hdg ruutusuuntana), simSek = simulaatioaika (s), pimeys 0 ... 1
    function paivita(st, simSek, pimeys) {
      rakennaLista();
      var cam = view.camera.getWorldPosition(tmpA), n = lista.length, kiik = !!(view.isBino && view.isBino());
      mat.uniforms.uDpr.value = view.renderer.getPixelRatio(); mat.uniforms.uPx.value = S.valoPx * (kiik ? 1.5 : 1);
      var hEye = Math.max(0.5, cam.y), geoEye = 2030 * Math.sqrt(hEye);
      for (var i = 0; i < n; i++) {
        var l = lista[i], dx = cam.x - pos[i * 3], dy = -cam.z - (-pos[i * 3 + 2]), d = Math.hypot(dx, dy);
        var I = 0, r = 1, g = 1, b = 0.8;
        if (pimeys > 0.01) {
          var Rn = (Number(l.nakyvyys) > 0 ? Number(l.nakyvyys) : 3) * 1852, sig = nakyvyysM > 0 ? Math.max(3.0 / nakyvyysM, S.sigmaSelkea) : S.sigmaSelkea;
          var lnb = 2 * Math.log(Rn / Math.max(d, 1)) + S.sigma10 * Rn - sig * d + (kiik ? Math.log(S.kiikariVahvistus) : 0);
          var lnb0 = Math.max(0.5, 2 * Math.log(Rn / S.valoLahiM) + S.sigma10 * Rn - S.sigmaSelkea * S.valoLahiM);
          var vis = Math.max(0, Math.min(1, lnb / lnb0));
          var geoR = geoEye + 2030 * Math.sqrt(Math.max(0.5, pos[i * 3 + 1]));   // maantieteellinen kantama (m): valo häviää horisontin taakse
          if (d > geoR * 0.92) vis *= Math.max(0, 1 - (d - geoR * 0.92) / (geoR * 0.1));
          if (vis > 0) {
            // suunta merelta valoa kohti (tosisuunta): katsojasta valoon
            var gridBrg = Math.atan2(-dx, -dy) / RAD, tos = P ? P.gridToTrue(gridBrg, pos[i * 3], -pos[i * 3 + 2]) : gridBrg;
            var sk = sektori(l.sektorit, tos);
            if (sk !== false) {
              var rgb = sk && sk.rgb ? sk.rgb : (l.sektorit && l.sektorit[0] && l.sektorit[0].rgb) || [1, 0.95, 0.75];
              r = rgb[0] > 1 ? rgb[0] / 255 : rgb[0]; g = rgb[1] > 1 ? rgb[1] / 255 : rgb[1]; b = rgb[2] > 1 ? rgb[2] / 255 : rgb[2];
              I = rytmi(l._tun, simSek + vaihe[i]) * vis * pimeys;
            }
          }
        }
        col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b; alf[i] = I;
      }
      geo.attributes.aColor.needsUpdate = true; geo.attributes.aI.needsUpdate = true;
      pts.visible = pimeys > 0.01 && n > 0;
      // valonheittimet
      view.rig.updateMatrixWorld(true);
      var paalla = [];
      ['helm', 'nav'].forEach(function (id, j) {
        var h = heittimet[id], a = h.kulma * RAD, e = h.korotus * RAD, sp = h.spot.position;
        h.tgt.position.set(sp.x + Math.cos(a) * Math.cos(e) * 100, sp.y + Math.sin(e) * 100, sp.z + Math.sin(a) * Math.cos(e) * 100);
        h.spot.intensity = h.on ? S.heitinI : 0;
        h.keila.rotation.set(0, -a, e); h.mat.uniforms.uA.value = h.on ? S.keilaAlfa * Math.max(0.15, pimeys) : 0; h.keila.visible = h.on;
        h.tgt.updateMatrixWorld(true);
        h.spot.getWorldPosition(h.wPos); h.tgt.getWorldPosition(tmpB); h.wDir.copy(tmpB.sub(h.wPos).normalize());
        if (h.on) paalla.push(h);
        // vesi: valonheittimen paikka ja suunta maailmassa
        var sfx = j ? '2' : '';
        if (U && U['uSpotI' + sfx]) {
          U['uSpotPos' + sfx].value.copy(h.wPos); U['uSpotDir' + sfx].value.copy(h.wDir);
          U.uSpotCos.value = Math.cos(S.heitinKulma * RAD); U['uSpotI' + sfx].value = h.on ? 1 : 0;
        }
      });
      // heijastimet keilan sisällä
      rakennaHeijastimet();
      var kiik2 = !!(view.isBino && view.isBino()), RhMax = S.heijMatka * (kiik2 ? S.heijKiikariKerroin : 1);
      var nh = hLista.length, Rh = RhMax, R0 = S.heijLahiM, lnR = 4 * Math.log(S.heijMatka / R0), sigH = nakyvyysM > 0 ? 3.0 / nakyvyysM : 0;
      var c1 = Math.cos(S.heitinKulma * 1.25 * RAD), c0 = Math.cos(S.heitinKulma * 0.55 * RAD);
      hMat.uniforms.uDpr.value = mat.uniforms.uDpr.value; hMat.uniforms.uPx.value = S.heijPx * (kiik2 ? 1.5 : 1);
      for (var q = 0; q < nh; q++) {
        var Ih = 0;
        if (paalla.length && pimeys > 0.01) {
          for (var w = 0; w < paalla.length; w++) {
            var L = paalla[w], hx = hPos[q * 3] - L.wPos.x, hy = hPos[q * 3 + 1] - L.wPos.y, hz = hPos[q * 3 + 2] - L.wPos.z, hd = Math.sqrt(hx * hx + hy * hy + hz * hz);
            if (hd < 1 || hd > Rh) continue;
            var cs = (hx * L.wDir.x + hy * L.wDir.y + hz * L.wDir.z) / hd;
            if (cs <= c1) continue;
            var kk = Math.min(1, (cs - c1) / (c0 - c1)), dd = Math.max(0, Math.min(1, (4 * Math.log(Rh / Math.max(hd, 1)) - 2 * sigH * hd) / lnR));   // (Rh/d)^4 exp(-2 sigma d) logaritmisesti havaittuna
            Ih = Math.max(Ih, kk * kk * (3 - 2 * kk) * dd);
          }
        }
        hAlf[q] = Ih * pimeys;
      }
      hGeo.attributes.aI.needsUpdate = true;
      hPts.visible = paalla.length > 0 && nh > 0 && pimeys > 0.01;
    }
    function rebase() { listaSrc = null; hSrc = null; }
    function tila() { return { valoja: lista.length, palaa: alf.reduce(function (s, v) { return s + (v > 0.05 ? 1 : 0); }, 0), heijastimia: hLista.length, heijastaa: hAlf.reduce(function (s, v, i) { return s + (i < hLista.length && v > 0.05 ? 1 : 0); }, 0), heitin: heitin('helm'), heitin2: heitin('nav') }; }
    function heitin(id) { var h = hh(id); return { on: h.on, kulma: h.kulma }; }
    return { paivita: paivita, asetaHeitin: asetaHeitin, asetaSuunta: asetaSuunta, asetaNakyvyys: asetaNakyvyys, heitin: heitin, rebase: rebase, tila: tila, settings: S };
  }

  var api = { tulkitse: tulkitse, rytmi: rytmi, sektori: sektori, create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Valot3D = api;
})(typeof window !== 'undefined' ? window : globalThis);
