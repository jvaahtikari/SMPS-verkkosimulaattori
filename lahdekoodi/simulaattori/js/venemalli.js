/* Simulaattori – veneen GLB-mallin mittaus nimetyistä osista (2.1.2027).
 *
 * Veneen 3D-malli (mallit/*.glb) vaihtuu uusiin versioihin, joten simulaattori ei luota verkkojen määrään eikä solmujen järjestykseen. Silmäpisteet,
 * valonheittimien paikat, tutka-antennin korkeus ja korkein kohta mitataan mallin nimetyistä osista latauksen jälkeen. Osien nimet ja ihmisen mitat
 * (silmän korkeus kannesta seisten ja istuintyynystä istuen) ovat veneiden taulukossa (alue.js, VENEET[vene].malli), samoin varalla olevat arvot,
 * joita käytetään, kunnes malli on ladattu tai jos nimettyä osaa ei löydy.
 *
 * Mallin koordinaatit (glTF): x keulaan peräpeilistä, y ylös köliviivasta, z oikealle (SB), metriä. Tulos on simulaattorin venekoordinaateissa
 * (nakyma.js): x keulaan peräpeilistä, y oikealle (SB), z ylös köliviivasta.
 *
 * Osa = { nimi, ryhmat: [{ nimi, id }, ...] (esivanhemmat juuresta alkaen), min: [x, y, z], max: [x, y, z] } mallin koordinaateissa.
 *  - osatGlb(tavut): osat suoraan GLB-tiedostosta (Node: testit ja työkalut, ei three.js:ää). Rajauslaatikko lasketaan verkon POSITION-attribuutin
 *    min- ja max-arvoista solmujen muunnoksilla.
 *  - osatThree(THREE, ryhma): osat ladatusta three.js-ryhmästä (selain). Nimi on glTF-solmun alkuperäinen nimi (userData.name), koska GLTFLoader
 *    muuttaa nimet yksilöllisiksi (satulaistuin, satulaistuin_1 ...).
 *  - mittaa(osat, malli): { istuimet, helm, nav, seisten, istuen, heittimet, tutkaZ, mastoZ, huippuZ, kansiZ, ruori, pituus, leveys, x0, x1, puuttuu }
 *
 * Istuimet: ryhmät, joiden nimi on malli.osat.istuin. Istuimen paikka on sen istuintyynyn (malli.osat.tyyny) keskikohta ja yläpinta. Ruorimiehen istuin
 * on eturivin istuin, joka on lähinnä ohjauspyörää (malli.osat.ruori) sivusuunnassa, ja navigoijan istuin on eturivin toinen istuin. Eturivi = istuimet,
 * jotka ovat enintään 0,3 m etummaisen istuimen takana. Jos eturivissä on vain yksi istuin, navigoija on seuraavalla istuimella sen takana.
 *
 * Moduuli toimii selaimessa (window.Venemalli) ja Nodessa (module.exports). */
(function (root) {
  'use strict';

  // ---------- GLB-tiedosto ----------
  function solmuMatriisi(n) {
    if (n.matrix) return n.matrix.slice();
    var t = n.translation || [0, 0, 0], r = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], x = r[0], y = r[1], z = r[2], w = r[3];
    return [(1 - 2 * (y * y + z * z)) * s[0], (2 * (x * y + z * w)) * s[0], (2 * (x * z - y * w)) * s[0], 0,
      (2 * (x * y - z * w)) * s[1], (1 - 2 * (x * x + z * z)) * s[1], (2 * (y * z + x * w)) * s[1], 0,
      (2 * (x * z + y * w)) * s[2], (2 * (y * z - x * w)) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
  }
  function kerro(a, b) {
    var o = new Array(16), c, r, k, s;
    for (c = 0; c < 4; c++) for (r = 0; r < 4; r++) { s = 0; for (k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; }
    return o;
  }
  // GLB:n JSON-osa. tavut: Buffer, ArrayBuffer tai Uint8Array.
  function glbJson(tavut) {
    var u8 = tavut instanceof Uint8Array ? tavut : new Uint8Array(tavut), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('Tiedosto ei ole GLB');
    var len = dv.getUint32(12, true), txt = '';
    if (typeof TextDecoder !== 'undefined') txt = new TextDecoder('utf-8').decode(u8.subarray(20, 20 + len));
    else txt = Buffer.from(u8.buffer, u8.byteOffset + 20, len).toString('utf8');
    return JSON.parse(txt);
  }
  function osatGlb(tavut) {
    var J = glbJson(tavut), out = [], kolmiot = 0;
    function kulje(i, pm, ryhmat) {
      var n = J.nodes[i], m = kerro(pm, solmuMatriisi(n));
      if (n.mesh != null) {
        var mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
        J.meshes[n.mesh].primitives.forEach(function (p) {
          var a = J.accessors[p.attributes.POSITION]; if (!a || !a.min || !a.max) return;
          kolmiot += (p.indices != null ? J.accessors[p.indices].count : a.count) / 3;
          for (var k = 0; k < 8; k++) {
            var x = k & 1 ? a.max[0] : a.min[0], y = k & 2 ? a.max[1] : a.min[1], z = k & 4 ? a.max[2] : a.min[2];
            var w = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
            for (var q = 0; q < 3; q++) { if (w[q] < mn[q]) mn[q] = w[q]; if (w[q] > mx[q]) mx[q] = w[q]; }
          }
        });
        if (mx[0] >= mn[0]) out.push({ nimi: n.name || '', ryhmat: ryhmat, min: mn, max: mx });
      }
      var r2 = ryhmat.concat([{ nimi: n.name || '', id: i }]);
      (n.children || []).forEach(function (c) { kulje(c, m, r2); });
    }
    var I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    (J.scenes[J.scene || 0].nodes || []).forEach(function (r) { kulje(r, I, []); });
    out.tiedot = { solmuja: J.nodes.length, verkkoja: J.meshes.length, materiaaleja: (J.materials || []).length, tekstuureja: (J.textures || []).length, kolmioita: Math.round(kolmiot) };
    return out;
  }

  // ---------- three.js-ryhmä ----------
  function osatThree(THREE, ryhma) {
    var out = [], v = new THREE.Vector3();
    ryhma.updateMatrixWorld(true);
    function nimi(o) { return (o.userData && o.userData.name) || o.name || ''; }
    ryhma.traverse(function (o) {
      if (!o.isMesh || !o.geometry) return;
      var g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      var b = g.boundingBox; if (!b || !(b.max.x >= b.min.x)) return;
      var mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (var k = 0; k < 8; k++) {
        v.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld);
        if (v.x < mn[0]) mn[0] = v.x; if (v.y < mn[1]) mn[1] = v.y; if (v.z < mn[2]) mn[2] = v.z;
        if (v.x > mx[0]) mx[0] = v.x; if (v.y > mx[1]) mx[1] = v.y; if (v.z > mx[2]) mx[2] = v.z;
      }
      var ryhmat = [];
      for (var p = o.parent; p; p = p.parent) { ryhmat.unshift({ nimi: nimi(p), id: p.id }); if (p === ryhma) break; }
      out.push({ nimi: nimi(o), ryhmat: ryhmat, min: mn, max: mx });
    });
    return out;
  }

  // ---------- mittaus ----------
  function yhdista(lista) {
    if (!lista.length) return null;
    var mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    lista.forEach(function (o) { for (var q = 0; q < 3; q++) { if (o.min[q] < mn[q]) mn[q] = o.min[q]; if (o.max[q] > mx[q]) mx[q] = o.max[q]; } });
    return { min: mn, max: mx, cx: (mn[0] + mx[0]) / 2, cy: (mn[1] + mx[1]) / 2, cz: (mn[2] + mx[2]) / 2 };
  }
  function alkaa(nimi, alku) { return !!alku && String(nimi).toLowerCase().indexOf(String(alku).toLowerCase()) === 0; }
  function sama(nimi, n) { return !!n && String(nimi).toLowerCase() === String(n).toLowerCase(); }
  function py(x) { return Math.round(x * 1000) / 1000; }

  function mittaa(osat, malli) {
    malli = malli || {};
    var N = malli.osat || {}, vara = malli.vara || {}, puuttuu = [], R = {};
    var kaikki = yhdista(osat);
    if (kaikki) { R.x0 = py(kaikki.min[0]); R.x1 = py(kaikki.max[0]); R.pituus = py(kaikki.max[0] - kaikki.min[0]); R.leveys = py(kaikki.max[2] - kaikki.min[2]); R.huippuZ = py(kaikki.max[1]); R.pohjaZ = py(kaikki.min[1]); }
    else puuttuu.push('malli');
    // kansi
    var kansi = yhdista(osat.filter(function (o) { return sama(o.nimi, N.kansi); }));
    if (kansi) R.kansiZ = py(kansi.min[1]); else puuttuu.push('kansi');
    // ohjauspyörä
    var ruori = yhdista(osat.filter(function (o) { return alkaa(o.nimi, N.ruori); }));
    if (ruori) R.ruori = { x: py(ruori.cx), y: py(ruori.cz), z: py(ruori.cy) }; else puuttuu.push('ruori');
    // istuimet: ryhmät nimeltä N.istuin, paikka istuintyynystä (tai koko istuimesta, jos tyynyä ei ole nimetty)
    var ryh = {}, jarj = [];
    osat.forEach(function (o) {
      for (var i = o.ryhmat.length - 1; i >= 0; i--) if (sama(o.ryhmat[i].nimi, N.istuin)) { var id = o.ryhmat[i].id; if (!ryh[id]) { ryh[id] = []; jarj.push(id); } ryh[id].push(o); break; }
    });
    var istuimet = jarj.map(function (id) {
      var ty = yhdista(ryh[id].filter(function (o) { return sama(o.nimi, N.tyyny); })), b = ty || yhdista(ryh[id]);
      return { x: py(b.cx), y: py(b.cz), ylapinta: py(ty ? ty.max[1] : b.max[1]), tyyny: !!ty };
    }).sort(function (a, b) { return b.x - a.x || a.y - b.y; });
    R.istuimet = istuimet;
    var helm = null, nav = null;
    if (istuimet.length) {
      var etu = istuimet.filter(function (s) { return s.x >= istuimet[0].x - 0.3; }), ry = ruori ? ruori.cz : (vara.silma && vara.silma.helm ? vara.silma.helm.y : etu[0].y);
      helm = etu.slice().sort(function (a, b) { return Math.abs(a.y - ry) - Math.abs(b.y - ry); })[0];
      var muut = etu.filter(function (s) { return s !== helm; });
      if (muut.length) nav = muut.sort(function (a, b) { return Math.abs(b.y - helm.y) - Math.abs(a.y - helm.y); })[0];
      else { var takana = istuimet.filter(function (s) { return s !== helm; }); nav = takana.length ? takana[0] : helm; }
    } else puuttuu.push('istuimet');
    var sS = malli.silmaSeistenM, sI = malli.silmaIstuenM, vs = vara.silma || {};
    if (helm && nav) {
      R.helm = { x: helm.x, y: helm.y }; R.nav = { x: nav.x, y: nav.y };
      R.istuen = sI != null ? py(Math.max(helm.ylapinta, nav.ylapinta) + sI) : vs.istuen;
    } else { R.helm = vs.helm || null; R.nav = vs.nav || null; R.istuen = vs.istuen; }
    R.seisten = kansi && sS != null ? py(kansi.min[1] + sS) : vs.seisten;
    // valonheittimet: ruorimiehen valo on hänen puolellaan
    var hv = osat.filter(function (o) { return alkaa(o.nimi, N.heitin); }).map(function (o) { return { x: py((o.min[0] + o.max[0]) / 2), y: py((o.min[2] + o.max[2]) / 2), z: py((o.min[1] + o.max[1]) / 2) }; });
    if (hv.length && R.helm && R.nav) {
      var lahin = function (y) { return hv.slice().sort(function (a, b) { return Math.abs(a.y - y) - Math.abs(b.y - y); })[0]; };
      R.heittimet = { helm: lahin(R.helm.y), nav: lahin(R.nav.y) };
    } else { R.heittimet = vara.heittimet || null; if (!hv.length) puuttuu.push('heittimet'); }
    // tutka-antenni ja masto
    var tutka = yhdista(osat.filter(function (o) { return alkaa(o.nimi, N.tutka); }));
    if (tutka) R.tutkaZ = py(tutka.cy); else { R.tutkaZ = vara.tutkaZ; puuttuu.push('tutka'); }
    var masto = yhdista(osat.filter(function (o) { return alkaa(o.nimi, N.masto); }));
    if (masto) R.mastoZ = py(masto.max[1]); else { R.mastoZ = vara.mastoZ; puuttuu.push('masto'); }
    if (R.huippuZ == null) R.huippuZ = vara.huippuZ;
    R.puuttuu = puuttuu;
    return R;
  }

  var api = { osatGlb: osatGlb, osatThree: osatThree, mittaa: mittaa, glbJson: glbJson };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Venemalli = api;
})(typeof window !== 'undefined' ? window : globalThis);
