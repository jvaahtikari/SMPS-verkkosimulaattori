/* Siltojen alikulkusäännön yksikkötesti Nodessa (sillat3d.js ja tormays.js, 2.1.2027):  node testit/sillat_alikulku_test.js
 * Synteettinen Ratinan suvanto: kolme siltaa peräkkäin pohjoisesta etelään. Kahdella on alikulkukorkeus taulukossa (6 m ja 7 m) ja kolmannella ei,
 * jolloin sen korkeus on arvio sillan päiden maanpinnasta (noin 2,9 m). Testi tarkistaa, että
 *  - taulukon piste liittyy oikeaan siltaan, avattavan sillan riviä ei käytetä ja kansi piirretään ilmoitetulle korkeudelle
 *  - taulukon pisteen kohdalle jää kulkuaukko ilman pilaria, ja 3D-verkon ja törmäyksen pilarit ovat samat
 *  - vene pysähtyy sillan kanteen vain, kun se on alikulkukorkeutta korkeampi, ja kulkee muuten ali
 *  - 3,46 m korkean veneen (Turva, masto ylhäällä) pysäyttää kolmesta sillasta täsmälleen yksi
 *  - Pyhäjärven asetuksen oma rivi (Vuolteen silta 3,0 m, oletettu yläraja) liittyy kolmanteen siltaan ja pysäyttää Turvan, ja kaksi muuta päästävät läpi
 *  - Näsijärven asetuksilla (arvio ei ole este, alaraja 4 m) silta ilman taulukon riviä toimii kuten ennen
 * Verkkoa tai aineistopakettia ei tarvita. */
'use strict';
const path = require('path');
const js = (f) => path.join(__dirname, '..', 'js', f);
globalThis.THREE = require(path.join(__dirname, '..', 'lib', 'three.min.js'));
const A = require(js('alue.js')); globalThis.Alue = A;
globalThis.Paikka = require(js('paikka.js'));
const S3 = require(js('sillat3d.js')); globalThis.Sillat3D = S3;
const T = require(js('tormays.js'));
const KN = 1852 / 3600;
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'OK    ' : 'VIRHE ') + m); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const f2 = (x) => (x == null ? 'null' : x.toFixed(2));

const O = { e: 327500, n: 6822000 };
Paikka.setOrigin(O.e, O.n);

// Suora itä-länsisuuntainen tieosuus, jonka taso on suurempi kuin 0: pisteet 2 m välein, vesi välillä [w0, w1] (metriä osuuden alusta)
function ketju(nimi, k, luokka, e0, n, len, w0, w1) {
  const E = [], N = [], W = [];
  for (let s = 0; s <= len; s += 2) { E.push(e0 + s); N.push(n); W.push(s >= w0 && s <= w1 ? 1 : 0); }
  return { k: k, luokka: luokka, name: nimi, num: null, E: E, N: N, W: W };
}
// Kolme siltaa: A = kevyen liikenteen silta (taulukossa 6 m), B = valtatie kahtena ajoratana (taulukossa 7 m), C = katu ilman taulukon riviä
const N_A = 6822066, N_B = 6821793, N_C = 6822245;
function sillat() {
  return S3.spansOf([
    ketju('Laukonsilta', 'path', 12314, 327500, N_A, 140, 20, 120),
    ketju('Tampereen valtatie', 'major', 12111, 327360, N_B + 5, 140, 20, 120), ketju('Tampereen valtatie', 'major', 12111, 327360, N_B - 5, 140, 20, 120),
    ketju('Vuolteenkatu', 'road', 12121, 327760, N_C, 110, 20, 90)
  ]);
}
// Taulukko kuten sillat.js: rekisterin piste ja merkki kummallekin tunnetulle sillalle, avattava silta ja kaukana oleva piste
const TAULU = [
  { nimi: 'Laukon silta', e: 327570, n: N_A + 4, alikulku: 6.0, lahde: 'rekisteri' }, { nimi: 'Laukon silta', e: 327568, n: N_A + 16, alikulku: 6.0, lahde: 'merkki' },
  { nimi: 'Ratinan silta', e: 327430, n: N_B, alikulku: 7.0, lahde: 'rekisteri' }, { nimi: 'Ratinan silta (W)', e: 327438, n: N_B + 9, alikulku: 7.0, lahde: 'merkki' },
  { nimi: 'Kääntösilta', e: 327810, n: N_C, alikulku: 1.0, lahde: 'rekisteri', avattava: true },
  { nimi: 'Kaukana', e: 327810, n: N_C + 60, alikulku: 1.5, lahde: 'merkki' }
];
// Maanpinnan korkeus vedestä sillan päissä: A 5 m, B 6 m ja C 2,8 ... 3,0 m (matala katusilta)
function maa(e, n) { return Math.abs(n - N_C) < 30 ? 2.8 + 0.2 * (e - 327775) / 80 : Math.abs(n - N_A) < 30 ? 5 : 6; }
function rakenna(spans) { return S3.buildGeometry(spans, 0, 0, 5000, O, maa); }

// ---------- 1. taulukon liittäminen siltoihin ----------
const pts = S3.clearancePoints(TAULU);
ok(pts.length === 5 && !pts.some((p) => p.nimi === 'Kääntösilta'), 'avattavan sillan riviä ei käytetä (rivejä ' + pts.length + ')');
ok(S3.clearancePoints([{ nimi: 'x', lon: 23.760502, lat: 61.493706, alikulku: 6 }]).length === 1 && near(S3.clearancePoints([{ nimi: 'x', lon: 23.760502, lat: 61.493706, alikulku: 6 }])[0].e, 327565, 2), 'taulukon rivi asteina muunnetaan TM35FIN-metreiksi (Laukon silta E 327565)');
S3.SETTINGS.minClear = 2;   // Pyhäjärven asetus (alue.js, sillat.arvioAlaraja)
let spans = S3.applyClearances(sillat(), pts);
const by = (nimi) => spans.filter((s) => s.name === nimi);
ok(spans.length === 4, 'siltaosuuksia 4 (A, B kahtena ajoratana ja C)');
const sA = by('Laukonsilta')[0], sB = by('Tampereen valtatie'), sC = by('Vuolteenkatu')[0];
ok(sA.clear === 6 && sA.clearName === 'Laukon silta' && sA.open.length === 2, 'A: alikulkukorkeus 6 m taulukosta, kaksi pistettä (rekisteri ja merkki)');
ok(sB.length === 2 && sB.every((s) => s.clear === 7 && s.open.length === 2), 'B: molemmat ajoradat saavat korkeuden 7 m');
ok(sC.clear === null && sC.open.length === 0, 'C: ei taulukossa (avattavan sillan rivi ja 60 m päässä oleva piste eivät liity siihen)');
ok(near(sA.E[0], 327504, 1e-6) && near(sA.sw0, 15, 1e-6), 'siltaosuus alkaa 15 m ennen vettä (E ' + sA.E[0] + ')');
ok(near(S3.nearestOnSpan(sA, 327570, N_A + 4).d, 4, 1e-6) && near(S3.nearestOnSpan(sA, 327570, N_A + 4).s, 66, 1e-6), 'pisteen etäisyys sillasta 4 m ja kohta 66 m osuuden alusta');
const kaksi = S3.applyClearances(sillat(), pts.concat([{ e: 327540, n: N_A, alikulku: 4.5, nimi: 'Sivuaukko' }])).filter((s) => s.name === 'Laukonsilta')[0];
ok(kaksi.clear === 4.5 && kaksi.clearName === 'Sivuaukko', 'usean pisteen sillalla käytetään pienintä korkeutta');

// ---------- 2. kannen korkeus ----------
ok(S3.deckBottom(sA, 65, 5, 5) === 6 && S3.deckBottom(sA, 15, 5, 5) === 6 && S3.deckBottom(sA, 0, 5, 5) === 6, 'A: kansi 6 m veden päällä ja päissä (maa 5 m on alempana)');
ok(S3.deckBottom(sA, 65, 9, 8) === 6 && near(S3.deckBottom(sA, 0, 9, 8), 9, 1e-9) && near(S3.deckBottom(sA, sA.L, 9, 8), 8, 1e-9) && near(S3.deckBottom(sA, 7.5, 9, 8), 7.5, 1e-9),
  'tunnettu korkeus: veden päällä 6 m, maalla kansi nousee pään maanpinnan tasolle (9 m ja 8 m)');
ok(near(S3.deckBottom(sC, 0, 2.8, 3.0), 2.8, 1e-9) && near(S3.deckBottom(sC, sC.L, 2.8, 3.0), 3.0, 1e-9), 'C: arvio on päiden maanpinnan korkeus (2,8 ... 3,0 m)');
ok(S3.deckBottom(sC, 10, 0.5, 1.0) === 2, 'arvion alaraja on asetus minClear (2 m)');
let r = rakenna(spans);
const rivi = (nimi) => r.stats.list.filter((b) => b.name === nimi)[0];
ok(rivi('Laukonsilta').clearance === 6 && rivi('Laukonsilta').clearSrc === 'taulukko' && rivi('Laukonsilta').deckBottomA === 6, 'verkko: A:n alapinta 6 m (taulukko)');
ok(rivi('Vuolteenkatu').clearSrc === 'arvio' && near(rivi('Vuolteenkatu').clearance, 2.81, 0.01) && sC.clearEst === rivi('Vuolteenkatu').clearance, 'verkko: C:n alikulkukorkeus on arvio ' + f2(rivi('Vuolteenkatu').clearance) + ' m (alapinnan pienin korkeus veden päällä)');
ok(S3.clearanceOf(sA).src === 'taulukko' && S3.clearanceOf(sC).src === 'arvio' && S3.clearanceOf({ clear: null, clearEst: null }).m === null, 'clearanceOf kertoo korkeuden lähteen');
const eiMaata = S3.applyClearances(sillat(), pts).filter((s) => s.name === 'Vuolteenkatu');
S3.buildGeometry(eiMaata, 0, 0, 5000, O, () => null);
ok(eiMaata[0].clearEst === null, 'arviota ei ole, ennen kuin päiden maanpinta on luettu korkeusmallista');

// ---------- 3. pilarit ja kulkuaukko ----------
const pilarit = (sp) => T.pierObstacles([sp], S3.widthOf).map((o) => Math.round((o.cx - sp.E[0]) * 10) / 10);
const sA0 = sillat().filter((s) => s.name === 'Laukonsilta')[0];   // sama silta ilman taulukkoa
console.log('A:n pilarit ilman taulukkoa kohdissa ' + pilarit(sA0).join(', ') + ' m, taulukon kanssa ' + pilarit(sA).join(', ') + ' m (kulkuaukko kohdissa ' + sA.open.join(' ja ') + ' m, +-15 m)');
ok(pilarit(sA0).join() === '37.5,62.5,87.5,112.5', 'ilman taulukkoa pilarit ovat 25 m välein veden päällä kuten ennen');
ok(pilarit(sA).join() === '37.5,87.5,112.5' && S3.inOpening(sA, 62.5) && !S3.inOpening(sA, 87.5) && !S3.inOpening(sA0, 62.5), 'taulukon pisteen kohdalle jää kulkuaukko: pilari 62,5 m jää pois');
ok(rivi('Laukonsilta').piers === pilarit(sA).length && rivi('Vuolteenkatu').piers === T.pierObstacles([sC], S3.widthOf).length, '3D-verkossa ja törmäyksessä on samat pilarit');

// ---------- 4. ajo siltojen ali ----------
T.clear(); T.setBridgeSource(() => spans);
// Ajo suoraan pohjoiseen tai etelään pisteestä (e, n0) pisteeseen (e, n1) 6 solmun nopeudella: palauttaa ensimmäisen osuman tai null
function aja(e, n0, n1) {
  const S = { x: e - O.e, y: n0 - O.n, hdg: n1 > n0 ? 0 : 180, v: 6 * KN, rate: 0 }, step = n1 > n0 ? 0.5 : -0.5;
  for (let i = 0; i < 2000 && (step > 0 ? S.y + O.n < n1 : S.y + O.n > n1); i++) {
    const prev = { x: S.x, y: S.y, hdg: S.hdg }; S.y += step;
    const hit = T.resolve(S, prev, O); if (hit) return { hit: hit, n: S.y + O.n };
  }
  return null;
}
const ALI = { A: [327570, N_A - 40, N_A + 40], B: [327430, N_B - 45, N_B + 45], C: [327810, N_C - 40, N_C + 40] };
function tulos(korkeus) {
  T.setBoatHeight(korkeus);
  const o = {}; Object.keys(ALI).forEach((k) => { const a = ALI[k], h = aja(a[0], a[1], a[2]); o[k] = h ? h.hit : null; });
  return o;
}
T.setUseEstimates(true);   // Pyhäjärven asetus: arvioitu kansi on este
let t = tulos(3.46);
ok(t.A === null && t.B === null, '3,46 m korkea vene (Turva, masto ylhäällä) kulkee A:n (6 m) ja B:n (7 m) ali');
ok(t.C && t.C.kind === 'silta' && t.C.type === 'tormays' && t.C.src === 'arvio' && near(t.C.clear, 2.81, 0.01), '3,46 m korkea vene pysähtyy C:n kanteen (arvio ' + f2(t.C && t.C.clear) + ' m), osuma on törmäys kuten muutkin esteet');
ok(Object.keys(t).filter((k) => t[k]).length === 1, 'kolmesta sillasta täsmälleen yksi pysäyttää 3,46 m korkean veneen');
const lb = T.lowBridges();
console.log('esteeksi tulleet sillat: ' + JSON.stringify(lb));
ok(lb.length === 1 && lb[0].nimi === 'Vuolteenkatu' && lb[0].lahde === 'arvio' && lb[0].veneenKorkeus === 3.46 && near(lb[0].alikulku, 2.81, 0.01) && near(lb[0].e, 327815, 1) && lb[0].n === N_C && lb[0].lat != null,
  'lowBridges luettelee esteeksi tulleen sillan nimen, paikan, alikulkukorkeuden, lähteen ja veneen korkeuden');
t = tulos(5.24);
ok(t.A === null && t.B === null && t.C && t.C.kind === 'silta', '5,24 m korkea Repa kulkee A:n ja B:n ali ja pysähtyy C:hen');
t = tulos(6.5);
ok(t.A && t.A.kind === 'silta' && t.A.clear === 6 && t.A.name === 'Laukon silta' && t.A.src === 'taulukko' && t.B === null, '6,5 m korkea vene pysähtyy A:han (6 m, taulukko) ja kulkee B:n (7 m) ali');
t = tulos(7.5);
ok(t.A && t.B && t.B.clear === 7 && t.C, '7,5 m korkea vene ei mahdu minkään sillan ali');
ok(tulos(6).A === null && tulos(6.01).A !== null, 'raja: vene, jonka korkeus on sama kuin alikulkukorkeus, mahtuu, ja korkeampi ei');
// vene pysähtyy ennen kantta: keula (7,26 m kääntöpisteen edessä) ei ole kannen (leveys 4 m) alla
T.setBoatHeight(6.5);
const pys = aja(327570, N_A - 40, N_A + 40);
ok(pys && pys.n + 7.257 <= N_A - 2 + 1e-6 && pys.n + 7.257 > N_A - 2 - 0.6, 'alus pysäytetään kannen reunaan (keula ' + f2(N_A - 2 - (pys.n + 7.257)) + ' m reunasta), runko ei mene kannen alle');
const pysE = aja(327570, N_A + 40, N_A - 40);
ok(pysE && pysE.hit.kind === 'silta', 'sama silta pysäyttää myös toisesta suunnasta');
// kosketus alle 1 kn
(function () {
  const S = { x: 327570 - O.e, y: N_A - 2 - 7.257 - 0.1 - O.n, hdg: 0, v: 0.5 * KN, rate: 0 }, prev = { x: S.x, y: S.y, hdg: 0 }; S.y += 0.3;
  const h = T.resolve(S, prev, O);
  ok(h && h.kind === 'silta' && h.type === 'kosketus' && S.v === 0 && S.y === prev.y, 'alle 1 kn:n osuma kanteen on kosketus, ja alus palautetaan edelliseen asentoon');
})();
// pilari on edelleen este korkeudesta riippumatta: C:n pilari kohdassa 37,5 m
T.setBoatHeight(1.0);
const pil = aja(sC.E[0] + 37.5, N_C - 40, N_C + 40);
ok(pil && pil.hit.kind === 'pilari', 'matalakin vene (1 m) törmää sillan pilariin');
ok(aja(327810, N_C - 40, N_C + 40) === null, '1 m korkea vene kulkee C:n ali pilarien välistä');

// ---------- 5. oma alikulkukorkeus (alue.js, sillat.omat) ohittaa arvion ----------
spans = S3.applyClearances(sillat(), S3.clearancePoints(TAULU.concat([{ nimi: 'Vuolteen silta', e: 327815, n: N_C, alikulku: 4.0 }])));
rakenna(spans); T.clear(); T.setBridgeSource(() => spans);
ok(spans.filter((s) => s.name === 'Vuolteenkatu')[0].clear === 4 && tulos(3.46).C === null && tulos(5.24).C.clear === 4 && tulos(5.24).C.src === 'taulukko', 'oma rivi 4,0 m: 3,46 m korkea vene mahtuu ali ja 5,24 m korkea ei');

// ---------- 5b. Pyhäjärven asetus: Vuolteen silta 3,0 m (oletettu yläraja, alue.js sillat.omat) ----------
// Synteettinen Vuolteenkatu on oikean Vuolteen sillan kohdalla (E 327816, N 6822245), joten alueen oma rivi (asteina) liittyy siihen.
(function () {
  const omat = A.ALUEET.pyhajarvi.sillat.omat, pe = S3.clearancePoints(omat)[0];
  ok(omat.length === 1 && near(pe.e, 327816, 2) && near(pe.n, N_C, 2) && pe.alikulku === 3, 'alueen oma rivi Vuolteen silta muuntuu paikkaan E ' + pe.e.toFixed(0) + ', N ' + pe.n.toFixed(0) + ' (3,0 m)');
  spans = S3.applyClearances(sillat(), S3.clearancePoints(TAULU.concat(omat)));
  rakenna(spans); T.clear(); T.setBridgeSource(() => spans);
  const vu = spans.filter((q) => q.name === 'Vuolteenkatu')[0], t346 = tulos(3.46);
  ok(vu.clear === 3 && t346.A === null && t346.B === null && t346.C && t346.C.kind === 'silta' && t346.C.clear === 3 && t346.C.src === 'taulukko' && t346.C.name === 'Vuolteen silta',
    'Pyhäjärven asetuksilla 3,46 m korkea Turva kulkee Laukon sillan (6 m) ja Ratinan sillan (7 m) ali ja pysähtyy Vuolteen siltaan (3,0 m, alueen oma rivi)');
  ok(Object.keys(t346).filter((k) => t346[k]).length === 1 && T.lowBridges().length === 1 && T.lowBridges()[0].nimi === 'Vuolteen silta' && T.lowBridges()[0].alikulku === 3, 'kolmesta sillasta täsmälleen yksi pysäyttää Turvan, ja se on Vuolteen silta');
  ok(tulos(3.0).C === null && tulos(3.01).C !== null, 'raja: 3,0 m korkea vene mahtuisi Vuolteen sillan ali, 3,01 m korkea ei (luku on oletettu yläraja, ei mitattu)');
})();

// ---------- 6. arvion päivittyminen: esteet lasketaan uudelleen, kun siltojen versio vaihtuu ----------
spans = S3.applyClearances(sillat(), pts); T.clear(); T.setBridgeSource(() => spans); T.setBoatHeight(3.46);
ok(aja(327810, N_C - 40, N_C + 40) === null && T.lowBridges().length === 0, 'ennen verkon rakennusta arviota ei ole, eikä C ole este');
rakenna(spans); spans.rev = 1;
ok(aja(327810, N_C - 40, N_C + 40) !== null && T.lowBridges().length === 1, 'kun verkko on rakennettu (versio vaihtuu), C:n arvio on käytössä');

// ---------- 7. Näsijärven asetukset: silta ilman taulukon riviä toimii kuten ennen ----------
S3.SETTINGS.minClear = 4; T.setUseEstimates(null);   // alueen asetus: Nodessa oletusalue Näsijärvi
ok(A.nyt().id === 'nasijarvi' && T.useEstimates() === false, 'Näsijärvi: arvioitu kansi ei ole este (alueen asetus)');
spans = S3.applyClearances(sillat(), []); r = rakenna(spans); spans.rev = 2; T.clear(); T.setBridgeSource(() => spans);
ok(r.stats.list.every((b) => b.clear === null && b.clearSrc === 'arvio') && rivi('Vuolteenkatu').clearance === 4 && rivi('Vuolteenkatu').deckBottomA === 4 && rivi('Laukonsilta').deckBottomA === 5 && rivi('Tampereen valtatie').deckBottomA === 6,
  'ilman taulukkoa kannet ovat arvion mukaan: vähintään 4 m tai päiden maanpinnan korkeus (4, 5 ja 6 m)');
T.setBoatHeight(null);
ok(T.boatHeight() === 5.24, 'veneen korkeus tulee veneiden taulukosta (Repa 5,24 m)');
ok(aja(327810, N_C - 40, N_C + 40) === null && aja(327585, N_A - 40, N_A + 40) === null && T.lowBridges().length === 0, 'Repa kulkee arvioitujen kansien ali kuten ennen, eikä yksikään silta ole este');
ok(aja(spans.filter((s) => s.name === 'Laukonsilta')[0].E[0] + 62.5, N_A - 40, N_A + 40).hit.kind === 'pilari', 'ilman taulukkoa A:n keskipilari (62,5 m) on paikallaan kuten ennen');
T.setUseEstimates(true);
ok(aja(327810, N_C - 40, N_C + 40).hit.clear === 4 && aja(327585, N_A - 40, N_A + 40).hit.clear === 5 && aja(327430, N_B - 45, N_B + 45) === null, 'jos arvio olisi este, 5,24 m korkea Repa pysähtyisi 4 m:n ja 5 m:n kansiin ja kulkisi 6 m:n kannen ali');
T.setUseEstimates(null); T.setBoatHeight(null);

console.log(fails ? 'VIRHEITÄ ' + fails : 'Kaikki siltojen alikulkutestit läpi');
process.exit(fails ? 1 : 0);
