/* Pv135 Turvan ja veneiden taulukon yksikkötesti Nodessa (2.1.2027):  node testit/turva_test.js
 *
 * 1. Repa ennallaan: liike.js Näsijärven alueella laskee täsmälleen samat luvut kuin versio ennen veneiden taulukon osia (testit/liike_ennen_veneet.js).
 *    Vertailu on bitintarkka (jokainen tilan luku joka sekunti) usealla ajolla: kiihdytys, käännökset, crash stop, peruutus, tuuli, paikallaan pito ja suora ohjaus.
 * 2. Veneiden taulukko: Repan rivillä ei ole osia (moduulien oletukset), Turvan rivillä on kaikki, ja Turvan liikemallin sarjassa on jokainen veneen
 *    fysikaalinen luku, joten mikään ei periydy Repalta huomaamatta.
 * 3. Turvan ajo-ominaisuudet: malli ajetaan ja tulosta verrataan veneiden taulukon mitattuihin lukuihin (alue.js, VENEET.turva.ajo, lähde
 *    Opetusohjelma/turva/AJO-OMINAISUUDET_turva.md) ilmoitetuilla toleransseilla. Saavutetut arvot tulostetaan.
 * 4. Yksi vesisuihku: keula kääntyy ratin suuntaan myös peruutettaessa, eikä vene pysy sivutuulessa paikallaan kuten Repa.
 * 5. Moduulit lukevat veneen osat: törmäysrunko, pohjakosketus, aallokon vaste, tutka-antenni, Google 3D -silmäpiste ja tekstit kummallakin alueella.
 * 6. Malli: mallit/Pv135_Turva.glb mitataan nimetyistä osista (venemalli.js) ja verrataan taulukon lukuihin (mitat, vesiviiva, silmäpisteet, valonheittimet,
 *    tutka-antenni, törmäysrungon ääriviiva). Jos malli vaihtuu ja mitat muuttuvat, tämä kohta kertoo, mitkä taulukon luvut pitää päivittää.
 * Verkkoa ei tarvita. */
'use strict';
const path = require('path'), fs = require('fs');
const js = (f) => path.join(__dirname, '..', 'js', f);
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'OK    ' : 'VIRHE ') + m); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2), f3 = (x) => x.toFixed(3);

const A = require(js('alue.js'));
const Repa = A.VENEET.repa, Turva = A.VENEET.turva, AJO = Turva.ajo;
// Lataa moduulit uudelleen annetulla alueella (moduulit lukevat alueen ja veneen latautuessaan)
function lataa(id) {
  Object.keys(require.cache).forEach((k) => { if (k.indexOf(path.join('simulaattori', 'js')) >= 0 && !/alue\.js$/.test(k)) delete require.cache[k]; });
  A.aseta(id); globalThis.Alue = A;
  delete globalThis.Paikka; delete globalThis.Liike;
  const Pk = require(js('paikka.js')); globalThis.Paikka = Pk;
  const L = require(js('liike.js')); globalThis.Liike = L;
  return { Pk, L, To: require(js('tormays.js')), Po: require(js('pohja.js')), Aa: require(js('aallot.js')), Tu: require(js('tutka.js')), G3: require(js('google3d.js')), Hj: require(js('harjoitus.js')) };
}

// ---------- 1. Repa ennallaan ----------
let M = lataa('nasijarvi');
const L0 = require(path.join(__dirname, 'liike_ennen_veneet.js')), LR = M.L;
ok(A.vene().id === 'repa' && Object.keys(LR.REPA).every((k) => LR.SETTINGS[k] === LR.REPA[k]) && Object.keys(L0.SETTINGS).every((k) => JSON.stringify(L0.SETTINGS[k]) === JSON.stringify(LR.SETTINGS[k])),
  'Näsijärvi: liikemallin asetukset ovat Repan ja samat kuin ennen (' + Object.keys(L0.SETTINGS).length + ' lukua)');
const KENTAT = ['t', 'x', 'y', 'hdg', 'v', 'vs', 'rate', 'trim', 'roll', 'lever', 'leverCmd', 'rudder', 'rudderCmd', 'dist', 'speedSense', 'leverTrim', 'orderHdg', 'orderSpeedKn', 'holdFy'];
const AJOT = {
  'kiihdytys 28 kn ja käännös 90°': (L, s, t) => { if (t === 0) L.orderSpeed(s, 28); if (t === 60) L.orderHeading(s, 90); if (t === 90) { L.toggleGentle(s); L.orderHeading(s, 20); } },
  'liukukynnys 14 kn ja hidastus': (L, s, t) => { if (t === 0) L.orderSpeed(s, 14); if (t === 80) L.orderSpeed(s, 35); if (t === 130) L.orderSpeed(s, 6); },
  'crash stop 28 kn:sta': (L, s, t) => { if (t === 0) L.orderSpeed(s, 28); if (t === 70) L.crashStop(s); if (t === 90) L.orderSpeed(s, 10); },
  'peruutus ja perän käskyt': (L, s, t) => { if (t === 0) L.orderReverse(s, 4); if (t === 20) L.orderStern(s, 'vasen'); if (t === 35) L.orderStraight(s); if (t === 45) L.orderStern(s, 'oikea'); if (t === 60) L.orderSpeed(s, 8); },
  'tuuli 10 m/s, ajo ja paikallaan pito': (L, s, t) => { if (t === 0) { L.setWind(s, 300, 10); L.orderSpeed(s, 20); } if (t === 50) L.orderHeading(s, 250); if (t === 80) L.orderSpeed(s, 0); },
  'jetit vapaalla tuulessa ja kytkentä': (L, s, t) => { if (t === 0) { L.setWind(s, 90, 8); L.orderSpeed(s, 6); } if (t === 30) L.setFree(s, true); if (t === 90) L.setFree(s, false); if (t === 120) L.stepSpeedOrder(s, 1); },
  'suora ohjaus (ei ruorimiestä)': (L, s, t) => { if (t === 0) { s.helmsman = false; s.leverCmd = 0.8; } if (t === 40) s.rudderCmd = 0.6; if (t === 60) { s.rudderCmd = -1; s.leverCmd = -0.5; } if (t === 100) s.leverCmd = 0; }
};
Object.keys(AJOT).forEach((nimi) => {
  const a = L0.create({ hdg: 10, conv: -3, clockMs: 0 }), b = LR.create({ hdg: 10, conv: -3, clockMs: 0 });
  let erot = 0, eka = '';
  for (let t = 0; t < 150; t++) {
    AJOT[nimi](L0, a, t); AJOT[nimi](LR, b, t);
    L0.advance(a, 1); LR.advance(b, 1);
    KENTAT.forEach((k) => { if (!Object.is(a[k], b[k]) && !(a[k] === b[k])) { erot++; if (!eka) eka = k + ' hetkellä ' + t + ': ' + a[k] + ' / ' + b[k]; } });
  }
  ok(erot === 0 && a.cmdLog.length === b.cmdLog.length, 'Repa, ' + nimi + ': jokainen tilan luku on sama kuin ennen 150 s:n ajan' + (erot ? ' (EROJA ' + erot + ', ensimmäinen ' + eka + ')' : '') + ', lopussa ' + f1(b.v / LR.KN) + ' kn, matka ' + f1(b.dist) + ' m');
});
ok(LR.crashStopDistance(28).dist === L0.crashStopDistance(28).dist && LR.turnRadius(20 * LR.KN) === L0.turnRadius(20 * L0.KN) && LR.leverForSpeed(28 * LR.KN) === L0.leverForSpeed(28 * L0.KN) && LR.maxTurnRate(-2) === L0.maxTurnRate(-2),
  'Repa: crash stopin matka (' + f1(LR.crashStopDistance(28).dist) + ' m), kääntösäde, vipu nopeudelle ja kääntymisnopeus ovat samat kuin ennen');
(function () { const s = LR.create({}); LR.orderSpeed(s, 60); ok(s.orderSpeedKn === 35, 'Repa: suurin nopeuskäsky on 35 kn kuten ennen'); })();

// ---------- 2. veneiden taulukko ----------
const OSAT = ['malli', 'runko', 'liike', 'aallot', 'tutka', 'tekstit'];
ok(OSAT.every((o) => Repa[o] === null && A.veneenOsa(o, 'nasijarvi') === null), 'Repan rivillä ei ole osia: moduulit käyttävät omia oletuksiaan (Repan arvot)');
ok(OSAT.every((o) => Turva[o] && typeof Turva[o] === 'object') && Turva.malliValmis === true && A.vene('pyhajarvi') === Turva && A.veneenOsa('liike', 'pyhajarvi') === Turva.liike, 'Turvan rivillä on kaikki osat, ja Pyhäjärvellä ne ovat käytössä');
// veneen fysikaaliset luvut: jokaisen pitää olla Turvan sarjassa. Yhteisiä ovat vain ruorimiehen toimintaa, käskyjen askelia ja laskentaa kuvaavat luvut.
const YHTEISET = ['helmsmanDelaySec', 'headingStepDeg', 'headingStepLongDeg', 'speedStepKn', 'sternStopLeadSec', 'hdgKp', 'hdgKd', 'hdgDeadDeg', 'hdgKi', 'hdgIMax', 'leverKpPerKn', 'leverKiPerKnSec', 'leverGuessPerKn',
  'leverRatePerSec', 'speedSenseLagSec', 'humpSenseLagSec', 'humpKpPerKn', 'maxSubStep', 'airRho', 'waterRho'];
const puuttuvat = Object.keys(LR.REPA).filter((k) => YHTEISET.indexOf(k) < 0 && !(k in Turva.liike));
ok(puuttuvat.length === 0, 'Turvan liikemallin sarjassa on veneen jokainen fysikaalinen luku (' + Object.keys(Turva.liike).length + ' lukua, yhteisiä ruorimiehen ja laskennan lukuja ' + YHTEISET.length + ')' + (puuttuvat.length ? ', PUUTTUU: ' + puuttuvat.join(', ') : ''));
ok(Object.keys(Turva.liike).every((k) => k in LR.REPA), 'Turvan sarjassa ei ole lukuja, joita liikemalli ei tunne');
ok(Turva.liike.massKg === Turva.uppouma * 1000 && Turva.liike.draftM === Turva.syvays && Turva.liike.massKg >= AJO.koeajopainoKg && Turva.liike.massKg <= AJO.taysiKuormaKg,
  'Turvan massa ' + Turva.liike.massKg + ' kg (noin 3,3 t, koeajopainon ' + AJO.koeajopainoKg + ' kg ja täyden kuorman ' + AJO.taysiKuormaKg + ' kg välissä) ja syväys ' + Turva.liike.draftM + ' m ovat samat kuin taulukon mitoissa');

// ---------- 3. Turvan ajo-ominaisuudet ----------
M = lataa('pyhajarvi');
const L = M.L, S = L.SETTINGS, KN = L.KN;
ok(A.vene().id === 'turva' && Object.keys(Turva.liike).every((k) => JSON.stringify(S[k]) === JSON.stringify(Turva.liike[k])) && YHTEISET.every((k) => S[k] === L.REPA[k]), 'Pyhäjärvi: liikemalli käyttää Turvan sarjaa, ja yhteiset ruorimiehen luvut ovat ennallaan');
console.log('\n--- Turvan ajo-ominaisuudet: tavoite (alue.js, VENEET.turva.ajo), toleranssi ja mallin tulos ---');
// 3.1 huippunopeus: täysi vipu, tasapaino
(function () {
  const s = L.create({ helmsman: false }); s.leverCmd = 1; let t31 = null, t = 0;
  for (; t < 240; t += 0.01) { L.stepOnce(s, 0.01); if (t31 == null && s.v >= AJO.kiihtyvyys.nopeuteenKn * KN) t31 = t + 0.01; }
  const top = s.v / KN;
  ok(near(top, AJO.huippunopeusKn, 0.3), 'huippunopeus: tavoite ' + AJO.huippunopeusKn + ' kn ± 0,3, malli ' + f2(top) + ' kn (täysi vipu)');
  ok(t31 != null && near(t31, AJO.kiihtyvyys.sekuntia, 1.0), 'kiihtyvyys 0 -> ' + AJO.kiihtyvyys.nopeuteenKn + ' kn: tavoite ' + AJO.kiihtyvyys.sekuntia + ' s ± 1,0, malli ' + (t31 == null ? 'ei saavutettu' : f1(t31) + ' s') + ' (täysi vipu levosta)');
  const q = L.create({}); L.orderSpeed(q, 60); ok(q.orderSpeedKn === AJO.huippunopeusKn && S.orderMaxKn === AJO.huippunopeusKn, 'suurin nopeuskäsky on huippunopeus ' + AJO.huippunopeusKn + ' kn');
})();
// 3.2 matkanopeus: ruorimies pitää 28 kn, vipu alle täyden
(function () {
  const s = L.create({}); L.orderSpeed(s, AJO.matkanopeusKn); let mn = 99, mx = -99;
  for (let i = 0; i < 1800; i++) { L.advance(s, 0.1); if (i > 1200) { mn = Math.min(mn, s.v / KN); mx = Math.max(mx, s.v / KN); } }
  const lev = L.leverForSpeed(AJO.matkanopeusKn * KN);
  ok(near(mn, AJO.matkanopeusKn, 0.2) && near(mx, AJO.matkanopeusKn, 0.2) && lev > 0.78 && lev < 0.90, 'matkanopeus: tavoite ' + AJO.matkanopeusKn + ' kn ± 0,2 vivulla 0,78 ... 0,90 (koeajo: 80 %:n kuorma 27,6 kn), malli ' + f2(mn) + ' ... ' + f2(mx) + ' kn vivulla ' + f3(lev));
})();
// 3.3 uppoumanopeus alle 6 kn ja liukuun nousu 10-20 kn keula ylhäällä
(function () {
  const lo = AJO.liukuunNousuKn[0], hi = AJO.liukuunNousuKn[1];
  let trimMax = 0, trimMaxKn = 0, levMaxKn = 0, levMax = 0, levMinKn = 0, levMin = 9, mono = true, edel = 0;
  for (let k = 0.5; k <= 32; k += 0.25) {
    const tr = L.trimTarget(k * KN), lv = L.leverForSpeed(k * KN);
    if (tr > trimMax) { trimMax = tr; trimMaxKn = k; }
    if (k <= hi && lv > levMax) { levMax = lv; levMaxKn = k; }
    if (k <= AJO.uppoumanopeusAlleKn + 4 && lv < edel) mono = false; edel = lv;
  }
  for (let k = levMaxKn; k <= 32; k += 0.25) { const lv = L.leverForSpeed(k * KN); if (lv < levMin) { levMin = lv; levMinKn = k; } }
  const r3 = L.resistance(3 * KN), r6 = L.resistance(6 * KN);
  ok(L.trimTarget(AJO.uppoumanopeusAlleKn * KN) <= 1.0 && mono && near(r6 / r3, 4, 0.4), 'uppoumanopeus alle ' + AJO.uppoumanopeusAlleKn + ' kn: trimmi enintään 1° (malli ' + f2(L.trimTarget(AJO.uppoumanopeusAlleKn * KN)) + '°), vastus kasvaa nopeuden neliössä (6 kn / 3 kn = ' + f2(r6 / r3) + ') ja tarvittava vipu kasvaa tasaisesti');
  ok(trimMaxKn >= lo && trimMaxKn <= hi && trimMax >= 4 && L.trimTarget(lo * KN) >= 2.5 && L.trimTarget(AJO.matkanopeusKn * KN) < trimMax - 1.5, 'liukuun nousu keula ylhäällä: trimmin huippu välillä ' + lo + ' ... ' + hi + ' kn ja vähintään 4° (malli ' + f1(trimMax) + '° nopeudella ' + f1(trimMaxKn) + ' kn, ' + lo + ' kn:ssa ' + f1(L.trimTarget(lo * KN)) + '°, matkanopeudessa ' + f1(L.trimTarget(AJO.matkanopeusKn * KN)) + '°)');
  ok(levMaxKn >= lo && levMaxKn <= hi && levMinKn > levMaxKn && levMinKn <= hi + 0.75 && levMin < levMax - 0.03, 'liukukynnys välillä ' + lo + ' ... ' + hi + ' kn: tarvittava vipu on suurimmillaan ' + f1(levMaxKn) + ' kn:ssa (' + f3(levMax) + ') ja pienenee ' + f1(levMinKn) + ' kn:iin (' + f3(levMin) + ')');
  // sama vivun asento pitää veneen joko kynnyksen alla tai liu'ussa
  const lev = (levMax + levMin) / 2, a = L.create({ helmsman: false }), b = L.create({ helmsman: false, v: AJO.matkanopeusKn * KN }); a.leverCmd = lev; b.leverCmd = lev;
  L.advance(a, 300); L.advance(b, 300);
  ok(a.v / KN < levMaxKn + 0.2 && a.v / KN > AJO.uppoumanopeusAlleKn && b.v / KN > hi - 0.5, 'sama vipu ' + f3(lev) + ' pitää veneen levosta lähtien kynnyksen alla (' + f1(a.v / KN) + ' kn) ja liu\'usta tultaessa liu\'ussa (' + f1(b.v / KN) + ' kn)');
  // merikoeajon kierroslukutaulukon vakaat pisteet (työntö suhteessa kierrosluvun neliöön): tiedoksi
  const RPM = [[2.2, 650], [3.3, 1000], [4.8, 1395], [5.8, 1800], [6.8, 2210], [7.7, 2595], [10.3, 2995], [20.6, 3405], [27.3, 3800], [27.6, 3900], [31.4, 4200]];
  console.log('      tiedoksi, merikoeajon taulukko: nopeus kn, (rpm / 4230)² ja mallin vipu: ' + RPM.map((r) => r[0] + ': ' + f2(Math.pow(r[1] / 4230, 2)) + ' / ' + f2(L.leverForSpeed(r[0] * KN))).join(', '));
  ok(near(L.leverForSpeed(10.3 * KN), Math.pow(2995 / 4230, 2), 0.03) && near(L.leverForSpeed(20.6 * KN), Math.pow(3405 / 4230, 2), 0.03) && near(L.leverForSpeed(27.3 * KN), Math.pow(3800 / 4230, 2), 0.03),
    'vastuskäyrä kulkee koeajon vakaiden pisteiden kautta (10,3, 20,6 ja 27,3 kn): vipu ± 0,03 kierrosluvun neliöstä');
})();
// 3.4 crash stop matkanopeudesta
(function () {
  const c = L.crashStopDistance(AJO.matkanopeusKn), s = L.create({}); L.orderSpeed(s, AJO.matkanopeusKn); L.advance(s, 150);
  const d0 = s.dist, v0 = s.v; let amax = 0, vp = s.v, t = 0; L.crashStop(s);
  while ((s.crashActive || s.crashCmd) && t < 60) { L.stepOnce(s, 0.01); t += 0.01; if (s.v > 0.5) amax = Math.max(amax, (vp - s.v) / 0.01); vp = s.v; }
  const d = s.dist - d0;
  ok(d >= AJO.crashStopM[0] && d <= AJO.crashStopM[1] && near(c.dist, d, 0.3), 'crash stop matkanopeudesta: tavoite ' + AJO.crashStopM[0] + ' ... ' + AJO.crashStopM[1] + ' m, malli ' + f1(d) + ' m ajassa ' + f1(t) + ' s (nopeudesta ' + f1(v0 / KN) + ' kn, suurin hidastuvuus ' + f2(amax / 9.81) + ' g)');
  L.advance(s, 20); ok(s.v === 0 && s.orderSpeedKn === 0, 'crash stopin jälkeen vene pysyy paikallaan ja nopeuskäsky on 0');
})();
// 3.5 pienin kääntösäde liu'ussa: täysi ruori, säde jäljestä
(function () {
  function sade(kn) {
    const s = L.create({ helmsman: false, v: kn * KN }); s.leverCmd = L.leverForSpeed(kn * KN); s.rudderCmd = 1; L.advance(s, 20);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 600; i++) { L.advance(s, 0.05); x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y); }
    return { r: (x1 - x0 + y1 - y0) / 4, kn: s.v / KN, g: s.v * Math.abs(s.rate) * Math.PI / 180 / 9.81, roll: Math.abs(s.roll) };
  }
  const hi = AJO.liukuunNousuKn[1], r20 = sade(hi); let pienin = 1e9, pieninKn = 0; const rivit = [];
  for (let k = hi; k <= AJO.huippunopeusKn; k += 2) { const q = sade(k); rivit.push(k + ' kn: ' + f1(q.r) + ' m (' + f2(q.g) + ' g)'); if (q.r < pienin) { pienin = q.r; pieninKn = k; } }
  ok(near(pienin, AJO.kaantosadeLiukuM, 0.5) && pieninKn === hi && near(r20.r, AJO.kaantosadeLiukuM, 0.5), 'pienin kääntösäde liu\'ussa: tavoite ' + AJO.kaantosadeLiukuM + ' m ± 0,5, malli ' + f1(pienin) + ' m nopeudella ' + pieninKn + ' kn (täysi ruori, jäljen ympyrästä). Liu\'ussa: ' + rivit.join(', '));
  const r6 = sade(6); console.log('      tiedoksi: hitaassa ajossa 6 kn täyden ruorin säde ' + f1(r6.r) + ' m (arvio, ei mittausta)');
})();
// 3.6 tyhjäkäynti eteen
(function () {
  const s = L.create({ helmsman: false }); s.leverCmd = S.idleLever; L.advance(s, 400);
  ok(S.idleLever > 0 && near(s.v / KN, AJO.tyhjakayntiKn, 0.1), 'tyhjäkäynti eteen: tavoite ' + AJO.tyhjakayntiKn + ' kn ± 0,1, malli ' + f2(s.v / KN) + ' kn vivulla ' + S.idleLever + ' (= (650 / 4230 rpm)² = ' + f3(Math.pow(650 / 4230, 2)) + ')');
})();
// 3.7 peruutusnopeuden raja kuten Repalla
(function () {
  const s = L.create({}); L.orderReverse(s, 9); L.advance(s, 60);
  ok(S.reverseMaxKn === L.REPA.reverseMaxKn && s.orderSpeedKn === -4 && near(s.v / KN, -4, 0.05), 'peruutusnopeuden raja ' + S.reverseMaxKn + ' kn kuten Repalla (malli ' + f2(s.v / KN) + ' kn)');
})();
// 3.8 ruorimiehen nopeuskäskyt: jokainen nappi (6, 12, 20, 28) ja liukukynnyksen nopeudet pysyvät, ei ylitystä
(function () {
  const tulos = [6, 12, 14, 16, 18, 20, 28].map((k) => {
    const s = L.create({}); L.orderSpeed(s, k); let mx = 0, mn = 99, huippu = 0;
    for (let i = 0; i < 2400; i++) { L.advance(s, 0.1); const v = s.v / KN; huippu = Math.max(huippu, v); if (i > 1600) { mx = Math.max(mx, v); mn = Math.min(mn, v); } }
    return { k, mn, mx, huippu };
  });
  // liukukynnyksen alueella (12-20 kn) vene ryntää hetkeksi yli käsketyn nopeuden, kun se pääsee kynnyksen yli: sallittu ylitys 1,2 kn, muualla 0,6 kn
  ok(tulos.every((r) => near(r.mn, r.k, 0.3) && near(r.mx, r.k, 0.3) && r.huippu < r.k + (r.k > 12 && r.k < 20 ? 1.2 : 0.6)), 'ruorimies pitää käsketyn nopeuden ± 0,3 kn, ylitys enintään 0,6 kn (liukukynnyksen alueella 1,2 kn): ' + tulos.map((r) => r.k + ' kn: ' + f2(r.mn) + ' ... ' + f2(r.mx) + ' (huippu ' + f2(r.huippu) + ')').join(', '));
})();
// 3.9 suuntakäskyt: ei ylitystä, tavallinen käännös liu'ussa kohtuullisella sivuttaiskiihtyvyydellä
(function () {
  const tulos = [[4, 90], [6, 90], [20, 90], [28, 90], [28, 5], [32, -120]].map((q) => {
    const s = L.create({ hdg: 0 }); L.orderSpeed(s, q[0]); L.advance(s, 150); const h0 = L.trueHdg(s); L.orderHeading(s, h0 + q[1]);
    let yli = 0, g = 0, valmis = null;
    for (let t = 0; t < 120; t += 0.05) { L.advance(s, 0.05); const e = L.wrap180(L.trueHdg(s) - (h0 + q[1])) * Math.sign(q[1]); if (e > yli && Math.abs(e) < 90) yli = e; g = Math.max(g, Math.abs(s.v * s.rate * Math.PI / 180 / 9.81)); if (valmis == null && Math.abs(e) < 1 && Math.abs(s.rate) < 0.5) valmis = t; }
    return { kn: q[0], d: q[1], yli, g, valmis };
  });
  ok(tulos.every((r) => r.yli < 1.0 && r.valmis != null && r.g < 0.4), 'suuntakäskyt: ylitys alle 1°, käännös valmistuu ja sivuttaiskiihtyvyys alle 0,4 g: ' + tulos.map((r) => r.kn + ' kn ' + r.d + '°: ' + f1(r.valmis) + ' s, ' + f2(r.g) + ' g').join('; '));
})();

// ---------- 4. yksi vesisuihku ----------
console.log('\n--- Yksi vesisuihku ---');
(function () {
  // peruutus suoralla ohjauksella: ratti oikealle, keula kääntyy oikealle (ruutusuunta kasvaa) Turvalla, Repalla vasemmalle
  function peruuta(LL) { const s = LL.create({ hdg: 100, helmsman: false }); s.leverCmd = -0.3; s.rudderCmd = 0.5; LL.advance(s, 15); return { v: s.v / LL.KN, d: LL.wrap180(s.hdg - 100) }; }
  const t = peruuta(L), r = peruuta(L0);
  ok(t.v < -1 && t.d > 10 && r.v < -1 && r.d < -10 && S.reverseSteerSign === 1, 'peruutettaessa ratti oikealle kääntää Turvan keulaa oikealle (' + f1(t.d) + '° 15 s:ssa nopeudella ' + f1(t.v) + ' kn), Repalla vasemmalle (' + f1(r.d) + '°)');
  const e = L.create({ hdg: 100, helmsman: false }); e.leverCmd = 0.1; e.rudderCmd = 0.5; L.advance(e, 15);
  ok(L.wrap180(e.hdg - 100) > 10 && AJO.keulaKaantyyRatinSuuntaan === true, 'eteenpäin sama ratin asento kääntää keulaa oikealle: keula kääntyy ratin suuntaan kulkusuunnasta riippumatta');
  // ruorimies toteuttaa perän käskyt oikein myös Turvalla: perä vasemmalle = keula oikealle
  const q = L.create({ hdg: 100, conv: 0 }); L.orderReverse(q, 4); L.advance(q, 30); const h0 = L.trueHdg(q); L.orderStern(q, 'vasen'); L.advance(q, 10);
  const d1 = L.wrap180(L.trueHdg(q) - h0); L.orderStraight(q); L.advance(q, 10);
  ok(d1 > 10 && Math.abs(q.rate) < 0.3 && q.rudder > -0.05, 'peruutuksessa käsky Perä vasen kääntää keulaa oikealle (' + f1(d1) + '° 10 s:ssa) ja Suoraan pysäyttää kierron');
  // paikallaan pito sivutuulessa 10 m/s: Repa pysyy, Turva ajelehtii sivulle mutta pitää keulan suunnan ja paikan pituussuunnassa
  function pito(LL) { const s = LL.create({ hdg: 0, conv: 0 }); LL.setWind(s, 90, 10); LL.advance(s, 60); return { sivu: Math.abs(s.x), pitkin: Math.abs(s.y), hdg: Math.abs(LL.wrap180(s.hdg)), vs: Math.abs(s.vs) / LL.KN }; }
  const pt = pito(L), pr = pito(L0);
  ok(pt.sivu > 20 && pt.pitkin < 2 && pt.hdg < 3 && pr.sivu < 2 && S.holdMaxFyN === 0, 'sivutuuli 10 m/s, nopeuskäsky 0: Turva ajelehtii 60 s:ssa ' + f1(pt.sivu) + ' m sivulle (' + f2(pt.vs) + ' kn), pituussuunnassa ' + f2(pt.pitkin) + ' m ja keula ' + f1(pt.hdg) + '° käsketystä. Repa pysyy ' + f2(pr.sivu) + ' m:n sisällä.');
  // pysäytys tyynellä: ruorimies jarruttaa peruutuskauhalla (stopLeverPerKn) ja pitää sitten paikan
  const ty = L.create({ hdg: 0 }); L.orderSpeed(ty, 6); L.advance(ty, 60); const ya = ty.y; L.orderSpeed(ty, 0); let tp = null;
  for (let t = 0; t < 60; t += 0.1) { L.advance(ty, 0.1); if (tp == null && Math.abs(ty.v) < 0.1 * KN) tp = t; }
  const x0 = ty.x, y0 = ty.y, pm = y0 - ya; L.advance(ty, 60);
  ok(tp != null && tp < 25 && pm < 25 && Math.abs(ty.v) < 0.02 * KN && Math.hypot(ty.x - x0, ty.y - y0) < 0.1, 'nopeuskäsky 0 nopeudesta 6 kn tyynellä: Turva pysähtyy ' + f1(tp) + ' s:ssa ' + f1(pm) + ' m:n matkalla ja pysyy sen jälkeen paikallaan (siirtymä minuutissa ' + f2(Math.hypot(ty.x - x0, ty.y - y0)) + ' m)');
  const vap = L.create({ hdg: 0 }); L.orderSpeed(vap, 6); L.advance(vap, 60); L.setFree(vap, true); L.advance(vap, 30);
  ok(vap.v / KN > 0.8 && vap.lever === 0, 'jetti vapaalla vene liukuu eteenpäin ilman jarrutusta (30 s:n jälkeen ' + f1(vap.v / KN) + ' kn)');
})();

// ---------- 5. moduulit lukevat veneen osat ----------
console.log('\n--- Moduulit ---');
function rungonMitat(To) { let x0 = 1e9, x1 = -1e9, y1 = 0; To.hullPolygon().forEach((p) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, Math.abs(p[1])); }); return { pit: x1 - x0, lev: 2 * y1, keula: x1, pera: x0, n: To.hullPolygon().length }; }
let rm = rungonMitat(M.To);
ok(near(rm.pit, 7.98, 0.03) && near(rm.lev, 2.72, 0.03) && near(rm.keula, Turva.runko.keulaX - Turva.runko.pivotX, 1e-9), 'Pyhäjärvi: törmäysrunko on Turvan (' + f2(rm.pit) + ' m x ' + f2(rm.lev) + ' m, keula ' + f2(rm.keula) + ' m kääntöpisteen edessä, ' + rm.n + ' kärkeä)');
ok(near(rm.pit, Turva.pituus, 0.05) && rm.lev <= Turva.leveys, 'törmäysrungon pituus vastaa taulukon pituutta ' + Turva.pituus + ' m, ja leveys ponttonin yli (' + f2(rm.lev) + ' m) on enintään taulukon suurin leveys ' + Turva.leveys + ' m');
(function () {   // polygoni on yksinkertainen ja symmetrinen: jokaisella oikean laidan kärjellä on peilikuva
  const H = M.To.hullPolygon(); let sym = true; H.forEach((p) => { if (!H.some((q) => near(q[0], p[0], 1e-9) && near(q[1], -p[1], 1e-9))) sym = false; });
  let ala = 0; for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length]; ala += a[0] * b[1] - b[0] * a[1]; }
  ok(sym && Math.abs(ala / 2) > 15 && Math.abs(ala / 2) < 21, 'törmäysrunko on symmetrinen ja sen pinta-ala on ' + f1(Math.abs(ala / 2)) + ' m² (suorakulmio 7,98 x 2,72 olisi 21,7 m²)');
})();
ok(M.Po.HALF_LEN === Turva.runko.pohjaPuolipituus && M.Po.HALF_LEN < rm.keula, 'Pyhäjärvi: pohjakosketuksen keulapiste ' + M.Po.HALF_LEN + ' m kääntöpisteen edessä (keulan kärki ' + f2(rm.keula) + ' m), syväys ' + S.draftM + ' m');
ok(M.Aa.HULL.massKg === 3300 && M.Aa.HULL.L === Turva.aallot.L && M.Aa.HULL.humpPeakKn[0] === 12, 'Pyhäjärvi: aallokon vaste käyttää Turvan runkoa (pituus ' + M.Aa.HULL.L + ' m, massa ' + M.Aa.HULL.massKg + ' kg)');
ok(near(M.G3.SETTINGS.eyeFwdM, Turva.malli.vara.silma.nav.x - Turva.runko.pivotX, 1e-9) && M.G3.SETTINGS.eyeStbdM === Turva.malli.vara.silma.nav.y && near(M.G3.SETTINGS.eyeStandM, Turva.malli.vara.silma.seisten - Turva.runko.vesiviivaZ, 1e-9),
  'Pyhäjärvi: Google 3D -kameran oletussilmäpiste on Turvan navigoijan paikka (' + f2(M.G3.SETTINGS.eyeFwdM) + ' m eteen, ' + f2(M.G3.SETTINGS.eyeStbdM) + ' m oikealle, ' + f2(M.G3.SETTINGS.eyeStandM) + ' m vedestä seisten)');
ok(M.Hj.cmdText && M.Hj.cmdText({ kind: 'vapaa' }) === 'Jetti vapaalle' && M.Hj.cmdText({ kind: 'kytke' }) === 'Jetti kytketty' && Turva.tekstit.suihkut === 'Jetti' && Turva.ajo.vesisuihkuja === 1, 'Pyhäjärvi: komentolokin tekstit yksikössä (Jetti vapaalle, Jetti kytketty)');
(function () {   // aallokon vaste toimii Turvan luvuilla: 10 m/s ja 2 km pyyhkäisy, 20 kn vasta-aallokkoon
  const meri = M.Aa.createMeri(), s = L.create({ hdg: 0, v: 20 * KN }), sea = { hs: M.Aa.waveHs(10, 2000), tp: M.Aa.waveTp(10, 2000), toGrid: 180 }; let mxP = 0, mxZ = 0, kaikki = true;
  for (let i = 0; i < 600; i++) { s.t += 0.05; s.y += s.v * 0.05; const w = meri.step(s, sea, 0.05); if (w) { mxP = Math.max(mxP, Math.abs(w.pitch)); mxZ = Math.max(mxZ, Math.abs(w.z)); if (!isFinite(w.pitch + w.roll + w.z + s.waveFx + s.waveYaw)) kaikki = false; } }
  ok(kaikki && mxP > 0.2 && mxP < 15 && mxZ < 1, 'aallokon vaste Turvalla (Hs ' + f2(sea.hs) + ' m, 20 kn vasta-aallokkoon): nyökkäys enintään ' + f1(mxP) + '°, nousu enintään ' + f2(mxZ) + ' m, luvut äärellisiä');
})();
M = lataa('nasijarvi');
rm = rungonMitat(M.To);
ok(near(rm.pit, 13.52, 0.01) && near(rm.lev, 4.42, 0.01) && near(rm.keula, 7.257, 1e-9) && M.Po.HALF_LEN === 6.5 && M.L.SETTINGS.draftM === 1.1 && M.Aa.HULL.massKg === 15500 && M.Aa.HULL.L === 12.25 && M.G3.SETTINGS.eyeFwdM === 1.1 && M.G3.SETTINGS.eyeStbdM === -0.75 && M.G3.SETTINGS.eyeStandM === 2.72 && M.G3.SETTINGS.eyeSitM === 2.67,
  'Näsijärvi: törmäysrunko (' + f2(rm.pit) + ' m x ' + f2(rm.lev) + ' m), pohjakosketus (6,5 m, syväys 1,1 m), aallokon vaste ja Google 3D -silmäpiste ovat Repan kuten ennen');
ok(M.Hj.cmdText({ kind: 'vapaa' }) === 'Jetit vapaalle' && M.Hj.cmdText({ kind: 'kytke' }) === 'Jetit kytketty', 'Näsijärvi: komentolokin tekstit monikossa kuten ennen (Jetit vapaalle, Jetit kytketty)');
// tutka-antennin korkeus: tutka.js lukee sen latautuessaan (Tutka.M.antenniM)
ok(M.Tu.M.antenniM === 5.4, 'Näsijärvi: tutka-antennin korkeus on Repan 5,4 m vedestä kuten ennen');
M = lataa('pyhajarvi');
ok(M.Tu.M.antenniM === Turva.tutka.antenniM && Turva.tutka.antenniM > 2 && Turva.tutka.antenniM < 3, 'Pyhäjärvi: tutka-antennin korkeus on Turvan ' + M.Tu.M.antenniM + ' m vedestä (veneiden taulukko)');
M = lataa('nasijarvi');

// ---------- 6. malli ----------
console.log('\n--- Malli mallit/Pv135_Turva.glb ---');
const V = require(js('venemalli.js'));
const glb = path.join(__dirname, '..', 'mallit', Turva.malli.tiedosto);
ok(fs.existsSync(glb), 'mallitiedosto on hakemistossa mallit/ nimellä ' + Turva.malli.tiedosto);
if (fs.existsSync(glb)) {
  const osat = V.osatGlb(fs.readFileSync(glb)), m = V.mittaa(osat, Turva.malli), rk = Turva.runko, va = Turva.malli.vara, wl = rk.vesiviivaZ;
  console.log('      malli: ' + JSON.stringify(osat.tiedot) + ', pituus ' + m.pituus + ' m (x ' + m.x0 + ' ... ' + m.x1 + '), leveys ' + m.leveys + ' m, köli ' + m.pohjaZ + ', kansi ' + m.kansiZ + ', mastovalo ' + m.mastoZ + ', korkein kohta ' + m.huippuZ + ' m');
  console.log('      istuimet (x, y oikealle, tyynyn yläpinta): ' + m.istuimet.map((i) => '(' + i.x + ', ' + i.y + ', ' + i.ylapinta + ')').join(' ') + ', ohjauspyörä y ' + (m.ruori ? m.ruori.y : '-'));
  ok(m.puuttuu.length === 0, 'mallista löytyvät kaikki nimetyt osat (kansi, satulaistuimet ja istuintyynyt, ohjauspyörä, hakuvalot, tutka-antenni, mastovalo)' + (m.puuttuu.length ? ', PUUTTUU: ' + m.puuttuu.join(', ') : ''));
  ok(near(m.pituus, Turva.pituus, 0.05) && near(m.leveys, 2.72, 0.03) && Math.abs(m.pohjaZ) < 0.02, 'mallin pituus ' + f2(m.pituus) + ' m (taulukko ' + Turva.pituus + ' m ± 0,05), leveys ponttonin yli ' + f2(m.leveys) + ' m (piirustus 2,72 m ± 0,03) ja köli korkeudella 0');
  ok(near(wl, Turva.syvays, 1e-9) && near(m.mastoZ - wl, Turva.korkeusVedesta, 0.03), 'vesiviiva ' + wl + ' m köliviivasta on suunnittelusyväys, ja mastovalon yläpää on ' + f2(m.mastoZ - wl) + ' m vedestä (taulukko ' + Turva.korkeusVedesta + ' m ± 0,03). VHF-antennin kärki on ' + f2(m.huippuZ - wl) + ' m vedestä (taipuisa, ei mukana alikulkukorkeudessa).');
  const pont = osat.filter((o) => o.nimi === 'ponttoni');
  ok(pont.length > 0 && pont[0].min[1] >= wl && pont[0].min[1] - wl < 0.15, 'vesiviiva on ponttonin alareunan (' + (pont.length ? f2(pont[0].min[1]) : '-') + ' m) alapuolella enintään 0,15 m: ponttoni ei ole upoksissa eikä vene kellu korkealla');
  ok(m.istuimet.length === 3 && m.istuimet.filter((i) => near(i.x, m.istuimet[0].x, 0.3)).length === 2 && near(m.istuimet[2].y, 0, 0.05), 'istuimia on kolme: kaksi rinnakkain konsolin takana ja yksi niiden takana keskellä');
  ok(m.ruori && m.helm.y < 0 && m.nav.y > 0 && near(m.helm.y, -m.nav.y, 0.02) && Math.abs(m.ruori.y - m.helm.y) < Math.abs(m.ruori.y - m.nav.y), 'ohjauspyörä on vasemmalla (y ' + (m.ruori ? f2(m.ruori.y) : '-') + '), joten ruorimies on vasemmalla etuistuimella (y ' + f2(m.helm.y) + ') ja navigoija oikealla (y ' + f2(m.nav.y) + ')');
  ok(near(m.helm.x, va.silma.helm.x, 0.02) && near(m.helm.y, va.silma.helm.y, 0.02) && near(m.nav.x, va.silma.nav.x, 0.02) && near(m.nav.y, va.silma.nav.y, 0.02) && near(m.seisten, va.silma.seisten, 0.02) && near(m.istuen, va.silma.istuen, 0.02),
    'silmäpisteiden vara-arvot vastaavat mallia ± 0,02 m: seisten ' + f2(m.seisten) + ' m ja istuen ' + f2(m.istuen) + ' m köliviivasta eli ' + f2(m.seisten - wl) + ' ja ' + f2(m.istuen - wl) + ' m vedestä');
  ok(['helm', 'nav'].every((k) => near(m.heittimet[k].x, va.heittimet[k].x, 0.02) && near(m.heittimet[k].y, va.heittimet[k].y, 0.02) && near(m.heittimet[k].z, va.heittimet[k].z, 0.02)) && m.heittimet.helm.y < 0 && m.heittimet.nav.y > 0,
    'valonheittimien vara-arvot vastaavat mallin hakuvaloja ± 0,02 m (x ' + m.heittimet.helm.x + ', y ± ' + m.heittimet.nav.y + ', z ' + m.heittimet.helm.z + '): ruorimiehen valo vasemmalla, navigoijan oikealla');
  ok(near(m.tutkaZ, va.tutkaZ, 0.02) && near(m.tutkaZ - wl, Turva.tutka.antenniM, 0.02) && near(m.mastoZ, va.mastoZ, 0.02) && near(m.huippuZ, va.huippuZ, 0.02), 'tutka-antennin keskikohta ' + f2(m.tutkaZ) + ' m köliviivasta eli ' + f2(m.tutkaZ - wl) + ' m vedestä (taulukko ' + Turva.tutka.antenniM + ' m)');
  const kv = rk.kansiviiva, lev = 2 * Math.max.apply(null, kv.map((p) => p[1])), perax = Math.min.apply(null, rk.pera.map((p) => p[0]));
  ok(near(rk.keulaX, m.x1, 0.02) && near(perax, m.x0, 0.02) && near(lev, m.leveys, 0.02), 'törmäysrungon ääriviiva vastaa mallia ± 0,02 m: keula x ' + rk.keulaX + ', peräkannen takareuna x ' + perax + ', leveys ' + f2(lev) + ' m');
  // ilman nimettyjä osia mittaus palauttaa vara-arvot eikä kaadu
  const tyhja = V.mittaa(osat.map((o) => ({ nimi: 'x', ryhmat: [], min: o.min, max: o.max })), Turva.malli);
  ok(tyhja.puuttuu.length >= 5 && tyhja.helm === va.silma.helm && tyhja.seisten === va.silma.seisten && tyhja.heittimet === va.heittimet && tyhja.tutkaZ === va.tutkaZ, 'jos mallista ei löydy nimettyjä osia, mittaus palauttaa taulukon vara-arvot (puuttuu: ' + tyhja.puuttuu.join(', ') + ')');
  // solmujen järjestys ei vaikuta: sama tulos käänteisessä järjestyksessä
  const kaann = V.mittaa(osat.slice().reverse(), Turva.malli);
  ok(JSON.stringify(kaann.helm) === JSON.stringify(m.helm) && JSON.stringify(kaann.nav) === JSON.stringify(m.nav) && JSON.stringify(kaann.heittimet) === JSON.stringify(m.heittimet), 'mittaus ei riipu osien järjestyksestä tiedostossa');
}

console.log(fails ? '\nVIRHEITÄ ' + fails : '\nKaikki Turvan ja veneiden taulukon testit läpi');
process.exit(fails ? 1 : 0);
