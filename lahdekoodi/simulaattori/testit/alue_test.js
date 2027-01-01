/* Alueiden ja veneiden asetusten (alue.js) yksikkötesti Nodessa:  node testit/alue_test.js
 * Tarkistaa alueiden kentät, valinnan (osoiteparametri, muisti, oletus), alueen vaihdon osoitteen, vedenjakajan tunnetuilla pisteillä, veneiden taulukon
 * ja varaveneen, sekä sen, että muut moduulit (paikka, aineisto, tutka, Google 3D, kaupungin valot, sillat) lukevat arvonsa valitusta alueesta.
 * Verkkoa ei tarvita. */
'use strict';
const path = require('path'), fs = require('fs');
const js = (f) => path.join(__dirname, '..', 'js', f);
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'OK    ' : 'VIRHE ') + m); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const A = require(js('alue.js'));

// ---------- 1. alueiden kentät ----------
const N = A.ALUEET.nasijarvi, PY = A.ALUEET.pyhajarvi;
ok(A.OLETUS === 'nasijarvi' && A.nyt() === N, 'oletusalue on Näsijärvi (Nodessa ei ole osoitetta eikä muistia)');
ok(Object.keys(A.ALUEET).join(',') === 'nasijarvi,pyhajarvi' && A.lista().length === 2, 'alueita on kaksi: nasijarvi ja pyhajarvi');
['id', 'nimi', 'nimiAdessiivi', 'kuvaus', 'kattavuus', 'aineistoUrl', 'vektoritiedosto', 'vedenpinta', 'vene', 'lahto', 'harjoitus', 'saa', 'kalibrointi', 'sillat'].forEach((k) => {
  ok(N[k] !== undefined && PY[k] !== undefined, 'kenttä ' + k + ' on molemmilla alueilla');
});
ok(N.aineistoUrl === 'https://jvaahtikari.github.io/reittikartta-aineisto/' && N.vektoritiedosto === 'nasijarvi.pmtiles', 'Näsijärven paketti on ennallaan (juuri, nasijarvi.pmtiles)');
ok(PY.aineistoUrl === 'https://jvaahtikari.github.io/reittikartta-aineisto/pyhajarvi/' && PY.vektoritiedosto === 'pyhajarvi.pmtiles', 'Pyhäjärven paketti on alihakemistossa pyhajarvi/ (pyhajarvi.pmtiles)');
ok(/\/$/.test(N.aineistoUrl) && /\/$/.test(PY.aineistoUrl), 'pakettien osoitteet päättyvät kauttaviivaan');
ok(N.vedenpinta === 95.5 && PY.vedenpinta === 77.2, 'vedenpinta: Näsijärvi 95,5 m ja Pyhäjärvi 77,2 m N2000');
ok(N.harjoitus === true && PY.harjoitus === false, 'demoreitti on vain Näsijärvellä');
ok(N.kalibrointi === true && PY.kalibrointi === false, 'Google 3D -kalibrointityökalu on vain Näsijärvellä');
ok(N.lahto.e === 327184 && N.lahto.n === 6823553 && N.lahto.suunta === 350, 'Näsijärven vapaan ajon lähtö on ennallaan (Mustalahti E 327184, N 6823553, suunta 350)');
ok(PY.lahto.lon === 23.7626 && PY.lahto.lat === 61.4955 && PY.lahto.nimi === 'Laukontori', 'Pyhäjärven lähtö on Laukontori (23,7626 E, 61,4955 N)');
ok(N.saa.lat === 61.53 && N.saa.lon === 23.74, 'Näsijärven sään hakupaikka on ennallaan');
ok(N.sillat.arvioEste === false && N.sillat.arvioAlaraja === 4, 'Näsijärvi: arvioitu sillan kansi ei ole este ja alaraja on 4 m kuten ennen');
ok(PY.sillat.arvioEste === true && PY.sillat.arvioAlaraja < 3.46, 'Pyhäjärvi: arvioitu kansi on este ja alaraja alle Turvan korkeuden');

// ---------- 2. valinta ----------
const muisti = (v) => ({ d: v === undefined ? {} : { 'sim.alue': v }, getItem(k) { return k in this.d ? this.d[k] : null; }, setItem(k, x) { this.d[k] = String(x); } });
ok(A.valittu('', null) === 'nasijarvi', 'ei parametria eikä muistia: oletus');
ok(A.valittu('', muisti('pyhajarvi')) === 'pyhajarvi', 'muistissa pyhajarvi');
ok(A.valittu('', muisti('saimaa')) === 'nasijarvi', 'tuntematon arvo muistissa: oletus');
ok(A.valittu('?alue=pyhajarvi', muisti('nasijarvi')) === 'pyhajarvi', 'osoiteparametri ohittaa muistin');
ok(A.valittu('?alku=1&alue=nasijarvi&x=2', muisti('pyhajarvi')) === 'nasijarvi', 'parametri muiden joukossa');
ok(A.valittu('?alue=tuntematon', muisti('pyhajarvi')) === 'pyhajarvi', 'tuntematon parametri: muistin arvo');
ok(A.valittu('?maalue=pyhajarvi', null) === 'nasijarvi', 'toisen parametrin loppuosa ei kelpaa parametriksi alue');
ok(A.valittu('?alue=pyhajarvi', { getItem() { throw new Error('estetty'); } }) === 'pyhajarvi' && A.valittu('', { getItem() { throw new Error('estetty'); } }) === 'nasijarvi', 'muistin virhe ei kaada valintaa');
const m1 = muisti();
ok(A.tallenna('pyhajarvi', m1) === true && m1.d['sim.alue'] === 'pyhajarvi' && A.valittu('', m1) === 'pyhajarvi', 'tallenna kirjoittaa avaimen sim.alue ja valinta säilyy');
ok(A.tallenna('saimaa', m1) === false && m1.d['sim.alue'] === 'pyhajarvi', 'tuntematonta aluetta ei tallenneta');
ok(A.tallenna('nasijarvi', { setItem() { throw new Error('täynnä'); }, getItem() { return null; } }) === false, 'tallennuksen epäonnistuminen palauttaa false');
ok(A.osoite('http://x/sim.html', 'pyhajarvi', false) === 'http://x/sim.html', 'osoite ilman parametria pysyy, kun muisti toimii');
ok(A.osoite('http://x/sim.html', 'pyhajarvi', true) === 'http://x/sim.html?alue=pyhajarvi', 'osoitteeseen lisätään parametri, kun muisti ei toimi');
ok(A.osoite('http://x/sim.html?alku=1', 'pyhajarvi', true) === 'http://x/sim.html?alku=1&alue=pyhajarvi', 'parametri lisätään muiden perään');
ok(A.osoite('http://x/sim.html?alue=nasijarvi&alku=1#a', 'pyhajarvi', false) === 'http://x/sim.html?alue=pyhajarvi&alku=1#a', 'osoitteessa oleva parametri korvataan ja ankkuri säilyy');
ok(A.kelpaa('pyhajarvi') && !A.kelpaa('toString') && !A.kelpaa(null), 'kelpaa hyväksyy vain alueiden tunnisteet');
let heitti = false; try { A.aseta('saimaa'); } catch (e) { heitti = true; }
ok(heitti && A.nyt() === N, 'aseta hylkää tuntemattoman alueen');

// ---------- 3. vedenjakaja: mikä järvi ----------
const pisteet = [
  ['Mustalahden apuloisto', 23.750366, 61.506053, 'nasijarvi'], ['Santalahden apuloisto', 23.707024, 61.508851, 'nasijarvi'], ['Naistenlahti läntinen', 23.768553, 61.509397, 'nasijarvi'],
  ['Siilinkari', 23.753916, 61.517582, 'nasijarvi'], ['Muroleen kanava', 23.9068, 61.8554, 'nasijarvi'], ['Virrat (Koronranta)', 23.652549, 62.214947, 'nasijarvi'],
  ['Laukontori (lähtö)', 23.7626, 61.4955, 'pyhajarvi'], ['Laukon silta', 23.760502, 61.493706, 'pyhajarvi'], ['Ratinan silta', 23.758094, 61.491196, 'pyhajarvi'],
  ['Ratinan kummeli', 23.75356, 61.48972, 'pyhajarvi'], ['Rajasalmen silta', 23.593505, 61.472317, 'pyhajarvi'], ['Nokia, Sotkanvirta', 23.4869, 61.4440, 'pyhajarvi'],
  ['Lempäälän kanavan silta', 23.751682, 61.30727, 'pyhajarvi'], ['Vesilahti', 23.61, 61.32, 'pyhajarvi'],
  ['Kulovesi (Siuro)', 23.331, 61.472, 'nasijarvi'], ['Mallasvesi (Valkeakoski)', 24.03, 61.265, 'nasijarvi'], ['Kangasala, Pelisalmi', 24.2112, 61.4675, 'nasijarvi']
];
pisteet.forEach((p) => ok(A.alueKohdassa(p[1], p[2]) === p[3], p[0] + ' kuuluu alueeseen ' + p[3]));
ok(A.kuuluu(23.7626, 61.4955) === false && A.kuuluu(23.7626, 61.4955, 'pyhajarvi') === true, 'kuuluu käyttää valittua aluetta, ellei aluetta anneta');
ok(near(A.jakoLat(23.0), 61.51, 1e-9) && near(A.jakoLat(24.4), 61.4995, 1e-9) && A.jakoLat(23.72) > 61.4995 && A.jakoLat(23.72) < 61.5073, 'vedenjakajan leveysaste on jatkuva murtoviiva');

// Valaistut turvalaitteet (loistot.js): taulukko on yhteinen, ja simulaattori näyttää vain valitun alueen valot
const Loistot = require(js('loistot.js'));
const valotN = Loistot.lista.filter((a) => A.alueKohdassa(a.lon, a.lat) === 'nasijarvi').length, valotP = Loistot.lista.length - valotN;
console.log('valaistuja turvalaitteita: Näsijärvi ' + valotN + ', Pyhäjärvi ' + valotP);
ok(valotN === Loistot.lista.length, 'kaikki taulukon valot ovat Näsijärven alueella (Näsijärven yönäkymä ei muutu suodatuksesta)');

// ---------- 4. veneet ----------
const Repa = A.VENEET.repa, Turva = A.VENEET.turva;
ok(N.vene === 'repa' && PY.vene === 'turva', 'alueiden veneet: Näsijärvi Repa ja Pyhäjärvi Turva');
ok(Repa.malliValmis === true && Turva.malliValmis === false, 'kytkin malliValmis: Repa valmis, Turva ei vielä');
ok(A.vene('nasijarvi') === Repa && A.alueenVene('pyhajarvi') === Turva, 'alueenVene palauttaa alueelle määritellyn veneen');
ok(A.vene('pyhajarvi') === Repa && A.VARAVENE === 'repa', 'Pyhäjärvellä käytössä oleva vene on Repa, kunnes Turvan malli on valmis');
Turva.malliValmis = true; ok(A.vene('pyhajarvi') === Turva && A.vene('nasijarvi') === Repa, 'kun kytkin käännetään, Pyhäjärven vene on Turva ja Näsijärven edelleen Repa'); Turva.malliValmis = false;
ok(Turva.pituus === 7.95 && Turva.leveys === 2.85 && Turva.syvays === 0.45 && Turva.korkeusVedesta === 3.46 && Turva.korkeusMastoAlhaalla === 1.75 && Turva.uppouma === 3.3, 'Turvan mitat yleisjärjestelypiirustuksesta');
const aj = Turva.ajo;
ok(aj.huippunopeusKn === 32 && aj.matkanopeusKn === 28 && aj.uppoumanopeusAlleKn === 6 && aj.liukuunNousuKn[0] === 10 && aj.liukuunNousuKn[1] === 20 && aj.kiihtyvyys.nopeuteenKn === 31 && aj.kiihtyvyys.sekuntia === 26.5 &&
  aj.crashStopM[0] === 12 && aj.crashStopM[1] === 15 && aj.kaantosadeLiukuM === 15 && aj.tyhjakayntiKn === 2.3 && aj.koeajopainoKg === 3016 && aj.taysiKuormaKg === 3400 && aj.vesisuihkuja === 1 && aj.keulaKaantyyRatinSuuntaan === true,
  'Turvan ajo-ominaisuuksien lähtöarvot ovat taulukossa (ei vielä käytössä)');
// Repan luvut ovat samat kuin muualla koodissa
const Liike = require(js('liike.js')), Runko = require(js('runko.js'));
const wl = Number(/waterlineZ:\s*([\d.]+)/.exec(fs.readFileSync(js('nakyma.js'), 'utf8'))[1]);
const mast = Runko.DATA.superstructure.mast;
const huippu = Math.max.apply(null, mast.rods.map((r) => r.z1).concat([mast.radar.z1, mast.platform_top.z + mast.platform_top.t]));
console.log('Repa: runkomallin korkein kohta ' + huippu + ' m köliviivasta, vesiviiva ' + wl + ' m, korkeus vedestä ' + (huippu - wl).toFixed(2) + ' m (tutka-antennin yläpinta ' + (mast.radar.z1 - wl).toFixed(2) + ' m)');
ok(near(Repa.korkeusVedesta, huippu - wl, 0.005), 'Repan korkeus vesiviivasta vastaa runkomallin korkeinta kohtaa (' + (huippu - wl).toFixed(2) + ' m)');
ok(Repa.syvays === Liike.SETTINGS.draftM, 'Repan syväys on sama kuin liikemallissa (' + Liike.SETTINGS.draftM + ' m)');
ok(Repa.uppouma * 1000 === Liike.SETTINGS.massKg, 'Repan uppouma on sama kuin liikemallin massa (' + Liike.SETTINGS.massKg + ' kg)');
ok(Repa.leveys === Runko.DATA.beam, 'Repan leveys on sama kuin runkomallissa (' + Runko.DATA.beam + ' m)');
globalThis.Paikka = require(js('paikka.js'));
const T0 = require(js('tormays.js'));
let x0 = 1e9, x1 = -1e9; T0.hullPolygon().forEach((p) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); });
ok(near(Repa.pituus, x1 - x0, 0.05), 'Repan pituus vastaa törmäysrunkoa (' + (x1 - x0).toFixed(2) + ' m)');
ok(T0.boatHeight() === Repa.korkeusVedesta, 'siltojen alikulkusääntö lukee veneen korkeuden taulukosta (Näsijärvi: ' + T0.boatHeight() + ' m)');

// Siltojen alikulkukorkeuksien taulukko (sillat.js): mitkä sillat pysäyttäisivät veneen kummallakin alueella
const Sillat = require(js('sillat.js'));
[['nasijarvi', Repa], ['pyhajarvi', Repa], ['pyhajarvi', Turva]].forEach((t) => {
  const rivit = Sillat.lista.filter((r) => !r.avattava && A.alueKohdassa(r.lon, r.lat) === t[0]), matalat = rivit.filter((r) => r.alikulku < t[1].korkeusVedesta);
  const nimet = Array.from(new Set(matalat.map((r) => r.nimi + ' ' + r.alikulku + ' m (' + r.lat.toFixed(3) + ' N)')));
  console.log(A.ALUEET[t[0]].nimi + ', ' + t[1].nimi + ' (' + t[1].korkeusVedesta + ' m): taulukon rivejä ' + rivit.length + ', liian matalia ' + (nimet.length ? nimet.join('; ') : 'ei yhtään'));
  if (t[0] === 'pyhajarvi') ok(matalat.length === 0, 'Pyhäjärven taulukon sillat (pienin ' + Math.min.apply(null, rivit.map((r) => r.alikulku)) + ' m) eivät pysäytä venettä ' + t[1].nimi);
});
const suvanto = Sillat.lista.filter((r) => /Laukon silta|Ratinan silta/.test(r.nimi) && r.lahde === 'rekisteri').map((r) => r.nimi + ' ' + r.alikulku).sort().join(', ');
ok(suvanto === 'Laukon silta 6, Ratinan silta 7', 'Ratinan suvannon sillat taulukossa: ' + suvanto + ' m');
ok(Sillat.lista.filter((r) => /Murole/.test(r.nimi)).every((r) => r.avattava === true), 'Muroleen kääntösilta on merkitty avattavaksi, eikä sen 1 m:n korkeutta käytetä');
ok(Sillat.lista.filter((r) => !r.avattava && A.alueKohdassa(r.lon, r.lat) === 'nasijarvi' && r.lat < 61.8554 && r.lon > 23.45 && r.lon < 24.0).length === 0, 'Näsijärvellä Tampereen ja Muroleen kanavan välillä ei ole taulukon siltoja (sääntö ei muuta mitään siellä)');

// ---------- 5. lähtöpaikka ----------
const P0 = globalThis.Paikka;
const ln = A.lahto(P0, 'nasijarvi'), lp = A.lahto(P0, 'pyhajarvi'), llp = P0.enToLonLat(lp.e, lp.n);
ok(ln.e === 327184 && ln.n === 6823553 && ln.suunta === 350 && ln.nimi === 'Mustalahti', 'lahto(nasijarvi) palauttaa Mustalahden täsmälleen');
ok(Number.isInteger(lp.e) && Number.isInteger(lp.n) && near(llp.lon, 23.7626, 2e-5) && near(llp.lat, 61.4955, 1e-5) && lp.suunta === 210, 'lahto(pyhajarvi) muuntaa asteet TM35FIN-metreiksi (E ' + lp.e + ', N ' + lp.n + ')');
ok(A.alueKohdassa(llp.lon, llp.lat) === 'pyhajarvi', 'Pyhäjärven lähtöpaikka on Pyhäjärven alueella');
const Hj = require(js('harjoitus.js'));
const h1 = P0.enToLonLat(Hj.EXERCISES.h1.route[0].e, Hj.EXERCISES.h1.route[0].n);
ok(Hj.EXERCISES.h1.route.every((q) => { const l = P0.enToLonLat(q.e, q.n); return A.alueKohdassa(l.lon, l.lat) === 'nasijarvi'; }), 'demoreitin kaikki pisteet ovat Näsijärvellä (alku ' + h1.lat.toFixed(4) + ' N)');

// ---------- 6. muut moduulit lukevat arvonsa valitusta alueesta ----------
function lataa(id) {
  Object.keys(require.cache).forEach((k) => { if (k.indexOf(path.join('simulaattori', 'js')) >= 0 && !/alue\.js$/.test(k)) delete require.cache[k]; });
  A.aseta(id); globalThis.Alue = A;
  delete globalThis.Paikka;
  const Pk = require(js('paikka.js')); globalThis.Paikka = Pk;
  const Ai = require(js('aineisto.js')), G3 = require(js('google3d.js')), Tu = require(js('tutka.js')), Kv = require(js('kaupunginvalot3d.js'));
  globalThis.THREE = globalThis.THREE || require(path.join(__dirname, '..', 'lib', 'three.min.js'));
  const S3 = require(js('sillat3d.js')), To = require(js('tormays.js'));
  return { Pk, Ai, G3, Tu, Kv, S3, To };
}
let M = lataa('pyhajarvi');
ok(M.Pk.LAKE_Z === 77.2, 'Pyhäjärvi: Paikka.LAKE_Z = 77,2');
ok(M.Ai.DEFAULT_URL === PY.aineistoUrl && M.Ai.getBase() === PY.aineistoUrl && M.Ai.FILES.vec === 'pyhajarvi.pmtiles' && M.Ai.FILES.dem === 'maasto.pmtiles' && M.Ai.FILES.tree === 'puusto.pmtiles' && M.Ai.FILES.surf === 'pinta.pmtiles',
  'Pyhäjärvi: Aineisto lukee osoitteesta ' + M.Ai.getBase() + ' tiedoston ' + M.Ai.FILES.vec + ', muut tiedostot samannimiset');
ok(M.G3.SETTINGS.waterN2000M === 77.2 && near(M.G3.camera({ lat: 61.49, lon: 23.76, hdgTrue: 0, lookDeg: 0, vfovDeg: 45 }).eye.altitude, 77.2 + M.G3.SETTINGS.eyeStandM, 1e-9), 'Pyhäjärvi: Google 3D -kameran korkeus lasketaan 77,2 m:n vedenpinnasta');
ok(M.Tu.LAKE_Z === 77.2, 'Pyhäjärvi: tutkan vedenpinta 77,2');
ok(M.S3.SETTINGS.minClear === PY.sillat.arvioAlaraja && M.To.useEstimates() === true, 'Pyhäjärvi: siltojen arvion alaraja ' + M.S3.SETTINGS.minClear + ' m ja arvioitu kansi on este');
ok(M.To.boatHeight() === Repa.korkeusVedesta, 'Pyhäjärvi: alikulkusääntö käyttää Repan korkeutta (' + M.To.boatHeight() + ' m), koska Turvan malli ei ole valmis');
Turva.malliValmis = true; ok(M.To.boatHeight() === 3.46, 'Pyhäjärvi, kytkin käännettynä: alikulkusääntö käyttää Turvan korkeutta masto ylhäällä (3,46 m), ei kaadetun maston lukua 1,75 m'); Turva.malliValmis = false;
M = lataa('nasijarvi');
ok(M.Pk.LAKE_Z === 95.5 && M.Ai.DEFAULT_URL === N.aineistoUrl && M.Ai.FILES.vec === 'nasijarvi.pmtiles' && M.G3.SETTINGS.waterN2000M === 95.5 && M.Tu.LAKE_Z === 95.5 && M.S3.SETTINGS.minClear === 4 && M.To.useEstimates() === false,
  'Näsijärvi: vedenpinta 95,5, paketti juuressa, nasijarvi.pmtiles, siltojen alaraja 4 m eikä arvioitu kansi ole este (kuten ennen)');
// Ilman aluemoduulia (yksittäinen testisivu selaimessa, ei require-funktiota) moduulit käyttävät Näsijärven arvoja
(function () {
  const src = fs.readFileSync(js('paikka.js'), 'utf8'), win = {};
  new Function('window', 'module', 'require', src)(win, undefined, undefined);
  ok(win.Paikka && win.Paikka.LAKE_Z === 95.5, 'paikka.js toimii ilman aluemoduulia Näsijärven arvolla');
  const src2 = fs.readFileSync(js('aineisto.js'), 'utf8'), win2 = {};
  new Function('window', 'module', 'require', src2)(win2, undefined, undefined);
  ok(win2.Aineisto && win2.Aineisto.FILES.vec === 'nasijarvi.pmtiles' && win2.Aineisto.DEFAULT_URL === N.aineistoUrl, 'aineisto.js toimii ilman aluemoduulia Näsijärven paketilla');
})();

console.log(fails ? 'VIRHEITÄ ' + fails : 'Kaikki aluetestit läpi');
process.exit(fails ? 1 : 0);
