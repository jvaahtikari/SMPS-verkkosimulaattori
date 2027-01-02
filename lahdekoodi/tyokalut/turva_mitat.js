#!/usr/bin/env node
/* Veneen GLB-mallin mittaus veneiden taulukkoa varten (2.1.2027).
 *
 * Ajo:  node lahdekoodi/tyokalut/turva_mitat.js [tiedosto.glb] [veneen tunniste]
 * Oletus on lahdekoodi/simulaattori/mallit/Pv135_Turva.glb ja vene turva.
 *
 * Tulostaa mallista ne luvut, jotka ovat veneiden taulukossa (lahdekoodi/simulaattori/js/alue.js, VENEET[vene].malli ja .runko), ja vertaa niitä taulukkoon:
 *  - päämitat ja nimetyistä osista mitatut silmäpisteet, valonheittimet, tutka-antenni ja maston huippu (sama mittaus kuin simulaattorissa, venemalli.js)
 *  - ääriviiva ylhäältä (suurin puolileveys viipaleittain) törmäysrunkoa varten ja vesiviivan puolileveys vanavettä varten
 * Kun malli vaihtuu uuteen versioon, aja tämä, päivitä taulukon luvut tulosteen mukaan ja aja testi lahdekoodi/simulaattori/testit/turva_test.js.
 * Simulaattori mittaa silmäpisteet ja valonheittimet mallista itse latauksen jälkeen, joten taulukon vara-arvot ovat käytössä vain latauksen ajan.
 * Törmäysrungon ääriviiva, vesiviiva ja tutka-antennin korkeus tulevat aina taulukosta. */
'use strict';
const fs = require('fs'), path = require('path');
const JS = path.join(__dirname, '..', 'simulaattori', 'js');
const A = require(path.join(JS, 'alue.js')), V = require(path.join(JS, 'venemalli.js'));
const id = process.argv[3] || 'turva', vene = A.VENEET[id];
if (!vene || !vene.malli || !vene.runko) { console.error('Veneellä ' + id + ' ei ole taulukossa osia malli ja runko.'); process.exit(2); }
const tiedosto = process.argv[2] || path.join(__dirname, '..', 'simulaattori', 'mallit', vene.malli.tiedosto);
const tavut = fs.readFileSync(tiedosto), J = V.glbJson(tavut), WL = vene.runko.vesiviivaZ;

// ---------- nimetyt osat ----------
const osat = V.osatGlb(tavut), m = V.mittaa(osat, vene.malli), va = vene.malli.vara;
console.log('Tiedosto ' + tiedosto + ' (' + tavut.length + ' tavua): ' + JSON.stringify(osat.tiedot));
console.log('Päämitat: pituus ' + m.pituus + ' m (x ' + m.x0 + ' ... ' + m.x1 + '), leveys ' + m.leveys + ' m, köli ' + m.pohjaZ + ' m, kansi ' + m.kansiZ + ' m, mastovalon yläpää ' + m.mastoZ + ' m, korkein kohta ' + m.huippuZ + ' m köliviivasta');
console.log('Vesiviiva taulukossa ' + WL + ' m köliviivasta: korkeus vedestä mastovalon yläpäähän ' + (m.mastoZ - WL).toFixed(2) + ' m (taulukko korkeusVedesta ' + vene.korkeusVedesta + ' m), korkeimpaan kohtaan ' + (m.huippuZ - WL).toFixed(2) + ' m');
console.log('Istuimet (x, y oikealle, tyynyn yläpinta): ' + m.istuimet.map((i) => '(' + i.x + ', ' + i.y + ', ' + i.ylapinta + ')').join(' ') + ', ohjauspyörä ' + JSON.stringify(m.ruori));
if (m.puuttuu.length) console.log('HUOM: nimettyjä osia ei löytynyt: ' + m.puuttuu.join(', ') + ' (nimet: ' + JSON.stringify(vene.malli.osat) + ')');
function rivi(nimi, malli, taulu) { const sama = JSON.stringify(malli) === JSON.stringify(taulu) || (typeof malli === 'number' && Math.abs(malli - taulu) <= 0.02); console.log((sama ? '  ok     ' : '  MUUTA  ') + nimi + ': malli ' + JSON.stringify(malli) + ', taulukko ' + JSON.stringify(taulu)); }
console.log('Vertailu taulukon vara-arvoihin (toleranssi 0,02 m):');
['helm', 'nav'].forEach((k) => { rivi('silma.' + k + '.x', m[k].x, va.silma[k].x); rivi('silma.' + k + '.y', m[k].y, va.silma[k].y); });
rivi('silma.seisten', m.seisten, va.silma.seisten); rivi('silma.istuen', m.istuen, va.silma.istuen);
['helm', 'nav'].forEach((k) => ['x', 'y', 'z'].forEach((q) => rivi('heittimet.' + k + '.' + q, m.heittimet[k][q], va.heittimet[k][q])));
rivi('tutkaZ', m.tutkaZ, va.tutkaZ); rivi('mastoZ', m.mastoZ, va.mastoZ); rivi('huippuZ', m.huippuZ, va.huippuZ);
rivi('tutka.antenniM (tutkaZ - vesiviiva)', Math.round((m.tutkaZ - WL) * 100) / 100, vene.tutka.antenniM);

// ---------- ääriviiva: kolmioiden leikkaus tasolla x = vakio ----------
const binAlku = 20 + tavut.readUInt32LE(12) + 8, bin = tavut.subarray(binAlku, binAlku + tavut.readUInt32LE(20 + tavut.readUInt32LE(12)));
function acc(i) {
  const a = J.accessors[i], bv = J.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], sz = { 5126: 4, 5123: 2, 5125: 4, 5121: 1 }[a.componentType];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0), st = bv.byteStride || sz * n, out = new Float64Array(a.count * n);
  for (let k = 0; k < a.count; k++) for (let q = 0; q < n; q++) { const o = off + k * st + q * sz; out[k * n + q] = a.componentType === 5126 ? bin.readFloatLE(o) : a.componentType === 5123 ? bin.readUInt16LE(o) : a.componentType === 5125 ? bin.readUInt32LE(o) : bin.readUInt8(o); }
  return out;
}
function mat(n) {
  if (n.matrix) return n.matrix.slice();
  const t = n.translation || [0, 0, 0], r = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], x = r[0], y = r[1], z = r[2], w = r[3];
  return [(1 - 2 * (y * y + z * z)) * s[0], (2 * (x * y + z * w)) * s[0], (2 * (x * z - y * w)) * s[0], 0, (2 * (x * y - z * w)) * s[1], (1 - 2 * (x * x + z * z)) * s[1], (2 * (y * z + x * w)) * s[1], 0,
    (2 * (x * z + y * w)) * s[2], (2 * (y * z - x * w)) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
}
function kerro(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
const verkot = [];
(function kulje(i, pm) {
  const n = J.nodes[i], mm = kerro(pm, mat(n));
  if (n.mesh != null) J.meshes[n.mesh].primitives.forEach((p) => {
    if (p.mode != null && p.mode !== 4) return;
    const P = acc(p.attributes.POSITION), W = new Float64Array(P.length);
    for (let k = 0; k < P.length; k += 3) { const x = P[k], y = P[k + 1], z = P[k + 2]; W[k] = mm[0] * x + mm[4] * y + mm[8] * z + mm[12]; W[k + 1] = mm[1] * x + mm[5] * y + mm[9] * z + mm[13]; W[k + 2] = mm[2] * x + mm[6] * y + mm[10] * z + mm[14]; }
    verkot.push({ pos: W, idx: p.indices != null ? acc(p.indices) : null });
  });
  (n.children || []).forEach((c) => kulje(c, mm));
})(J.scenes[J.scene || 0].nodes[0], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
function viipale(x0, ymax) {
  let hw = 0, ymin = 9;
  verkot.forEach((v) => {
    const P = v.pos, I = v.idx, n = I ? I.length : P.length / 3;
    for (let t = 0; t + 2 < n; t += 3) for (let e = 0; e < 3; e++) {
      const a = (I ? I[t + e] : t + e) * 3, b = (I ? I[t + (e + 1) % 3] : t + (e + 1) % 3) * 3;
      if ((P[a] - x0) * (P[b] - x0) > 0 || P[a] === P[b]) continue;
      const f = (x0 - P[a]) / (P[b] - P[a]), y = P[a + 1] + f * (P[b + 1] - P[a + 1]), z = Math.abs(P[a + 2] + f * (P[b + 2] - P[a + 2]));
      if ((ymax == null || y <= ymax) && z > hw) hw = z;
      if (y < ymin) ymin = y;
    }
  });
  return { hw: hw, ymin: ymin };
}
// taulukon ääriviivan puolileveys kohdassa x (lineaarinen kansiviivan pisteiden välillä, perässä peräkannen kulmat)
function taulukonHw(x) {
  const rk = vene.runko, pts = rk.pera.slice().reverse().concat(rk.kansiviiva).concat([[rk.keulaX, 0]]);
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0] && x >= pts[i - 1][0]) { const d = pts[i][0] - pts[i - 1][0]; return d > 1e-9 ? pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0]) / d : Math.max(pts[i][1], pts[i - 1][1]); }
  return 0;
}
console.log('Ääriviiva: x peräpeilistä, suurin puolileveys mallissa, taulukon törmäysrunko, ero, vesiviivan (y <= ' + WL + ') puolileveys, alin kohta');
let suurinEro = 0;
for (let x = Math.ceil(m.x0 * 4) / 4; x <= m.x1; x += 0.25) {
  const a = viipale(x, null), w = viipale(x, WL + 0.005), t = taulukonHw(x), ero = t - a.hw; if (Math.abs(ero) > Math.abs(suurinEro)) suurinEro = ero;
  console.log('  ' + x.toFixed(2).padStart(6) + '  ' + a.hw.toFixed(3) + '  ' + t.toFixed(3) + '  ' + (ero >= 0 ? '+' : '') + ero.toFixed(3) + '  ' + w.hw.toFixed(3) + '  ' + a.ymin.toFixed(3));
}
console.log('Törmäysrungon suurin ero mallin ääriviivaan ' + suurinEro.toFixed(3) + ' m (positiivinen = törmäysrunko on mallia leveämpi).');
let keulaWl = null; for (let x = m.x1; x > 0; x -= 0.01) { if (viipale(x, null).ymin <= WL) { keulaWl = x; break; } }
console.log('Vesiviivan keulapää x ' + (keulaWl == null ? '-' : keulaWl.toFixed(2)) + ' m eli ' + (keulaWl == null ? '-' : (keulaWl - vene.runko.pivotX).toFixed(2)) + ' m kääntöpisteen edessä (taulukko vesiviiva.keula ' + vene.runko.vesiviiva.keula + ' m)');
