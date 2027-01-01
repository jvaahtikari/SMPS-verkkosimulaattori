/* Merimerkkien mallit päivätunnuksen mukaan (merimerkit3d.js, paivatunnukset.js), 1.1.2027. node merimerkit3d_test.js */
globalThis.THREE = require('../lib/three.min.js');
var M = require('../js/merimerkit3d.js'), PT = require('../js/paivatunnukset.js'), virheita = 0;
function ok(c, t) { if (!c) { virheita++; console.log('VIRHE: ' + t); } }
function lahes(a, b, e) { return Math.abs(a - b) <= (e || 0.02); }
var AS = { tulostaLoki: false };
function luo(t) { var o = M.luoMerkki(t, AS), mesh = o.children[0].children[0]; mesh.geometry.computeBoundingBox(); return { o: o, u: o.userData, mesh: mesh, bb: mesh.geometry.boundingBox }; }
function kummeli(n, mp) { return { tyyppi: 'Kummeli', navigointilaji: 99, valaistu: 'E', numero: String(n), maanpinta: mp || 0, paivatunnus: PT.numerolla(n) }; }
function vareja(mesh) {   // mallin eri värit (pyöristettynä) merkkijonoina
  var c = mesh.geometry.getAttribute('color'), s = {};
  for (var i = 0; i < c.count; i++) s[[c.getX(i), c.getY(i), c.getZ(i)].map(function (v) { return v.toFixed(2); }).join(',')] = 1;
  return s;
}
var PUN = M.VARI.r.map(function (v) { return v.toFixed(2); }).join(','), VALK = '1.00,1.00,1.00';

// --- taulukko ---
ok(PT.lukumaara >= 150, 'päivätunnuksia vähintään 150, saatiin ' + PT.lukumaara);
var jl = PT.numerolla(28122), mu = PT.numerolla('29183');
ok(jl && jl.muoto === 'suorakaide' && jl.korkeus === 3 && jl.leveys === 1.5 && jl.maasta === 3.5 && jl.tunnus === 'J', 'Jänislahden kummeli: suorakaide 3,0 x 1,5 m, huippu 3,5 m, tunnus J');
ok(jl && typeof jl.suunta === 'number' && jl.suunta >= 0 && jl.suunta < 360, 'levykummelilla on suunta väylälle');
ok(mu && mu.muoto === 'kartio' && mu.maasta === 9.2 && mu.vedesta === 11.5, 'Mustalahden päivätunnus: huippu 9,2 m maasta ja 11,5 m vedestä');
ok(PT.numerolla(28129).muoto === 'koju' && PT.numerolla(28127).muoto === 'pylvas', 'Rypynniemi on loistokoju ja Naistenlahti läntinen pylväs');
ok(PT.numerolla(1) === null, 'tuntematon numero palauttaa null');

// --- kummelit ---
var vanha = luo({ tyyppi: 'Kummeli', navigointilaji: 99, valaistu: 'E', maanpinta: 0 });
ok(vanha.u.malli === 'kummeli' && vanha.mesh.scale.x === 1 && vanha.mesh.scale.z === 1, 'kummeli ilman päivätunnusta on entinen kivikasa ilman skaalausta');
var lev = luo(kummeli(28122));
ok(lev.u.malli === 'kummeli_levy_suorakaide', 'Jänislahti on levykummeli, saatiin ' + lev.u.malli);
ok(lahes(lev.bb.max.x - lev.bb.min.x, 1.5) && lahes(lev.bb.max.z, 3.5 + 0.51), 'levyn leveys 1,5 m ja huippu 3,5 m + heijastin, saatiin ' + (lev.bb.max.x - lev.bb.min.x).toFixed(2) + ' ja ' + lev.bb.max.z.toFixed(2));
ok(lev.u.osat.join(' ').indexOf('tunnus J') >= 0, 'levyssä on tunnus J');
ok(Object.keys(M.atlas().slotit).some(function (k) { return k === 'kirjain|J'; }), 'tunnuskirjaimelle on atlasruutu');
var lie = luo(kummeli(38069));   // Tuulikallio, lieriömäinen, 2,0 m maasta
ok(lie.u.malli === 'kummeli_lierio' && lahes(lie.bb.max.z, 2.0 + 0.51), 'Tuulikallio on 2,0 m korkea lieriö');
ok(lahes(lie.bb.max.x - lie.bb.min.x, 1.2, 0.05), 'lieriön oletusleveys 0,6 x korkeus = 1,2 m');
var kar = luo(kummeli(85511));   // Turri, kartiomainen 2,3 x 1,5 m
ok(kar.u.malli === 'kummeli' && lahes(kar.mesh.scale.z, 2.3 / 1.75) && lahes(kar.mesh.scale.x, 1.5 / 2.9), 'kartiomainen kummeli on kivikasa, jonka skaala tulee aineistosta (2,3 x 1,5 m)');
ok(kar.mesh.geometry === vanha.mesh.geometry, 'kivikasan geometria on yhteinen, mitat tulevat skaalasta');
var k1 = luo(kummeli(38069, 0)), k2 = luo(kummeli(38069, 3.25));
ok(k1.mesh.geometry === k2.mesh.geometry, 'kummelin geometria ei riipu maanpinnasta');
// korkeus vedestä, kun korkeutta maasta ei ole: huippu = vedestä - maanpinta
var km = M.kummeliMitat(M._normalisoi({ tyyppi: 'Kummeli', maanpinta: 1.0, paivatunnus: { muoto: 'lierio', varit: ['w'], kuvio: 'yksi', vedesta: 3.6 } }, M.ASETUKSET));
ok(km.laji === 'lierio' && lahes(km.H, 2.6), 'huippu vedestä 3,6 m ja maanpinta 1,0 m antaa korkeuden 2,6 m, saatiin ' + km.H);
var kmV = M.kummeliMitat(M._normalisoi({ tyyppi: 'Kummeli', maanpinta: 0 }, M.ASETUKSET));
ok(kmV.laji === 'kasa' && kmV.skaala === null && lahes(kmV.heijZ, 1.95), 'ilman päivätunnusta heijastin on entisellä korkeudella 1,95 m');
ok(lahes(M.kummeliMitat(M._normalisoi(kummeli(28122), M.ASETUKSET)).heijZ, 3.84), 'levykummelin heijastin on huipun yläpuolella');
// jokainen taulukon kummeli rakentuu, ja korkeus on järkevä
var lajit = {};
Object.keys(PT.taulu).forEach(function (n) {
  var r = PT.taulu[n]; if (r[0] === 'koju') return;
  var t = kummeli(n, 0.5), x;
  try { x = luo(t); } catch (e) { ok(false, 'kummeli ' + n + ' kaatui: ' + e.message); return; }
  var mit = M.kummeliMitat(M._normalisoi(t, M.ASETUKSET)); lajit[mit.laji] = (lajit[mit.laji] || 0) + 1;
  ok(mit.H >= 0.8 && mit.H <= 12, 'kummelin ' + n + ' korkeus ' + mit.H + ' m on välillä 0,8-12 m');
  ok(isFinite(x.bb.max.z) && x.bb.max.z > 0.5, 'kummelin ' + n + ' geometria on ehjä');
});
ok(lajit.kasa > 30 && lajit.lierio > 40 && lajit.levy > 40, 'aineistossa on kivikasoja, lieriöitä ja levyjä: ' + JSON.stringify(lajit));

// --- loistot ---
function loisto(tyyppi, n, nimi, F, mp) { return { tyyppi: tyyppi, navigointilaji: 99, valaistu: 'K', nimi: nimi, numero: String(n), valon_korkeus_vedesta: F, maanpinta: mp, paivatunnus: PT.numerolla(n) }; }
var mus = luo(loisto('Apuloisto', 29183, 'Mustalahti', 11.5, 2.25));
ok(mus.u.malli === 'apuloisto_mustalahti', 'Mustalahdella on oma mallinsa, saatiin ' + mus.u.malli);
ok(lahes(mus.u.valo.z, 9.25) && lahes(mus.bb.max.x - mus.bb.min.x, 2.0, 0.05), 'Mustalahti: valo 9,25 m mallin juuresta, kartion leveys 2,0 m (aineisto)');
var mv = vareja(mus.mesh);
ok(mv[PUN] && mv[VALK], 'Mustalahden kartiossa on punaista ja valkoista');
// ruudut: itäpuolella alarivi on punainen ja ylärivi valkoinen, länsipuolella päinvastoin (Street View 10/2012)
(function () {
  var pos = mus.mesh.geometry.getAttribute('position'), col = mus.mesh.geometry.getAttribute('color'), t = { ia: [0, 0], iy: [0, 0], la: [0, 0], ly: [0, 0] };
  for (var i = 0; i < pos.count; i += 3) {   // kolmion keskipiste
    var x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3, r = Math.abs(x);
    if (r < 0.25 || z > 4.2 || z < 0.05) continue;
    var k = (x > 0 ? 'i' : 'l') + (z < 2.0 ? 'a' : 'y'), pun = col.getX(i) > 0.8 && col.getY(i) < 0.3;
    t[k][pun ? 0 : 1]++;
  }
  ok(t.ia[0] > t.ia[1] && t.iy[1] > t.iy[0] && t.la[1] > t.la[0] && t.ly[0] > t.ly[1], 'Mustalahden ruudut: itä alhaalla punainen ja ylhäällä valkoinen, länsi päinvastoin ' + JSON.stringify(t));
})();
ok(mus.u.osat.join(' ').indexOf('masto') >= 0 && lahes(mus.bb.max.z, 9.45), 'Mustalahden kartion päällä on masto valoon asti (huippu 9,45 m)');
var ryp = luo(loisto('Sektoriloisto', 28129, 'Rypynniemi', 7.9, 4.5));
ok(ryp.u.malli === 'sektoriloisto_koju', 'Rypynniemi on loistokoju, saatiin ' + ryp.u.malli);
ok(ryp.bb.max.x - ryp.bb.min.x > 1.6, 'loistokoju on vähintään 1,6 m leveä (aiemmin 0,4 m pylväs), saatiin ' + (ryp.bb.max.x - ryp.bb.min.x).toFixed(2));
ok(lahes(ryp.u.valo.z, 3.4), 'loistokojun valo on valon korkeudella (7,9 - 4,5 = 3,4 m)');
var sol = luo(loisto('Apuloisto', 28128, 'Solkiankari', 3.0, 0.5)), sv = vareja(sol.mesh);
ok(sol.u.malli === 'apuloisto_koju' && sv[VALK] && sv[M.VARI.b.map(function (v) { return v.toFixed(2); }).join(',')], 'Solkiankarin koju on ylhäältä valkoinen ja alhaalta musta');
var nai = luo(loisto('Apuloisto', 28127, 'Naistenlahti läntinen', 4.1, 1.5));
ok(nai.u.malli === 'apuloisto_pylvas' && nai.bb.max.x - nai.bb.min.x < 0.4, 'Naistenlahden apuloisto on ohut pylväs');
var ras = luo(loisto('Apuloisto', 28844, 'Rasukari', 5.8, 1.0));
ok(ras.u.malli === 'apuloisto_kartio' && ras.bb.max.x - ras.bb.min.x > 1.2, 'Rasukari on kartio');
var sii = luo(loisto('Apuloisto', 28843, 'Siilinkari', 6.5, 1.0));
ok(sii.u.malli === 'apuloisto_siilinkari', 'Siilinkarilla säilyy oma mallinsa');
var ilman = luo({ tyyppi: 'Sektoriloisto', navigointilaji: 99, valaistu: 'K', valon_korkeus_vedesta: 7.9, maanpinta: 0 });
ok(ilman.u.malli === 'sektoriloisto', 'loisto ilman päivätunnusta on entinen torni');
ok(M.loistoMalli(M._normalisoi(loisto('Apuloisto', 29183, 'Mustalahti', 11.5, 2.25), M.ASETUKSET)) === 'mustalahti', 'loistoMalli tunnistaa Mustalahden numerosta');

// --- instanssit: kummelit omissa ryhmissään, indeksit talteen, kivikasan skaala instanssin matriisissa ---
var lista = [
  { turvalaite: kummeli(85511), x: 0, y: 0, z: 1 },        // kivikasa, skaala
  { turvalaite: kummeli(34790), x: 10, y: 0, z: 1 },       // kivikasa, eri korkeus
  { turvalaite: kummeli(38069), x: 20, y: 0, z: 1 },       // lieriö
  { turvalaite: kummeli(28122), x: 30, y: 0, z: 1, suunta: 36 }
];
var g = M.luoInstanssit(lista, { ylos: 'y', tulostaLoki: false });
ok(lista.every(function (it) { return it._verkko && it._verkko.isInstancedMesh && typeof it._indeksi === 'number'; }), 'jokaiselle kohteelle on merkitty instanssiverkko ja indeksi');
ok(lista[0]._verkko === lista[1]._verkko && lista[0]._indeksi !== lista[1]._indeksi, 'kivikasat ovat samassa ryhmässä eri indekseillä');
ok(lista[2]._verkko !== lista[0]._verkko && lista[3]._verkko !== lista[2]._verkko, 'lieriö ja levy ovat omissa ryhmissään');
var A = new THREE.Matrix4(); lista[0]._verkko.getMatrixAt(lista[0]._indeksi, A);
var sk = new THREE.Vector3(), po = new THREE.Vector3(), qu = new THREE.Quaternion(); A.decompose(po, qu, sk);
ok(lahes(sk.z, 2.3 / 1.75) && lahes(sk.x, 1.5 / 2.9), 'kivikasan instanssin skaala on aineiston mitoista');
ok(g.userData.tilasto.kohteita === 4 && g.userData.tilasto.varamalleja === 0, 'neljä kohdetta, ei varamalleja');

console.log(virheita ? virheita + ' virhettä' : 'merimerkit3d: kaikki testit läpi');
process.exit(virheita ? 1 : 0);
