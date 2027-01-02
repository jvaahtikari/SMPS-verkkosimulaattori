/* Alueiden ja veneiden asetusten (alue.js) yksikkötesti Nodessa:  node testit/alue_test.js
 * Tarkistaa alueiden kentät, valinnan (osoiteparametri, muisti, oletus), alueen vaihdon osoitteen, vedenjakajan tunnetuilla pisteillä, veneiden taulukon
 * ja varaveneen (Turvan osat, liikemalli ja malli ovat testissä turva_test.js), sekä sen, että muut moduulit (paikka, aineisto, tutka, Google 3D, kaupungin valot, sillat) lukevat arvonsa valitusta alueesta.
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
ok(PY.lahto.lon === 23.764682 && PY.lahto.lat === 61.494183 && PY.lahto.nimi === 'Ratinan suvanto' && PY.lahto.mista === 'Ratinan suvannosta', 'Pyhäjärven lähtö on avovedessä Ratinan suvannon itäosassa (23,764682 E, 61,494183 N)');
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
  ['Laukontori', 23.7626, 61.4955, 'pyhajarvi'], ['Ratinan suvanto (lähtö)', 23.764682, 61.494183, 'pyhajarvi'], ['Vuolteen silta', 23.76504, 61.49542, 'pyhajarvi'], ['Laukon silta', 23.760502, 61.493706, 'pyhajarvi'], ['Ratinan silta', 23.758094, 61.491196, 'pyhajarvi'],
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
ok(Repa.malliValmis === true && Turva.malliValmis === true, 'kytkin malliValmis: Repa ja Turva ovat valmiit (Turva liitetty 2.1.2027)');
ok(A.vene('nasijarvi') === Repa && A.alueenVene('pyhajarvi') === Turva, 'alueenVene palauttaa alueelle määritellyn veneen');
ok(A.vene('pyhajarvi') === Turva && A.vene('nasijarvi') === Repa && A.VARAVENE === 'repa', 'Pyhäjärvellä käytössä oleva vene on Turva ja Näsijärvellä Repa');
ok(A.veneenOsa('liike', 'pyhajarvi') === Turva.liike && A.veneenOsa('liike', 'nasijarvi') === null && A.veneenOsa('malli') === null, 'veneenOsa palauttaa käytössä olevan veneen osan: Turvalla osat, Repalla null (moduulien oletukset)');
Turva.malliValmis = false; ok(A.vene('pyhajarvi') === Repa && A.veneenOsa('liike', 'pyhajarvi') === null && A.vene('nasijarvi') === Repa, 'jos kytkin käännetään pois, Pyhäjärvellä ajetaan varaveneellä Repa eikä Turvan osia käytetä'); Turva.malliValmis = true;
ok(Turva.pituus === 7.95 && Turva.leveys === 2.85 && Turva.syvays === 0.45 && Turva.korkeusVedesta === 3.46 && Turva.korkeusMastoAlhaalla === 1.75 && Turva.uppouma === 3.3, 'Turvan mitat yleisjärjestelypiirustuksesta');
const aj = Turva.ajo;
ok(aj.huippunopeusKn === 32 && aj.matkanopeusKn === 28 && aj.uppoumanopeusAlleKn === 6 && aj.liukuunNousuKn[0] === 10 && aj.liukuunNousuKn[1] === 20 && aj.kiihtyvyys.nopeuteenKn === 31 && aj.kiihtyvyys.sekuntia === 26.5 &&
  aj.crashStopM[0] === 12 && aj.crashStopM[1] === 15 && aj.kaantosadeLiukuM === 15 && aj.tyhjakayntiKn === 2.3 && aj.koeajopainoKg === 3016 && aj.taysiKuormaKg === 3400 && aj.vesisuihkuja === 1 && aj.keulaKaantyyRatinSuuntaan === true,
  'Turvan ajo-ominaisuuksien mitatut luvut ovat taulukossa (liikemalli on sovitettu niihin, testi turva_test.js)');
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
// Alueen omat alikulkukorkeudet (sillat.omat): Vuolteen silta on oletettu yläraja, ja varauma on kirjattu asetuksen kommenttiin
const omat = PY.sillat.omat, alueSrc = fs.readFileSync(js('alue.js'), 'utf8');
ok(omat.length === 1 && omat[0].nimi === 'Vuolteen silta' && omat[0].lon === 23.76504 && omat[0].lat === 61.49542 && omat[0].alikulku === 3.0 && N.sillat.omat.length === 0, 'Pyhäjärven omat alikulkukorkeudet: Vuolteen silta 3,0 m (61,49542 N, 23,76504 E), Näsijärvellä ei omia rivejä');
ok(omat[0].alikulku < Turva.korkeusVedesta && omat[0].alikulku >= PY.sillat.arvioAlaraja && A.alueKohdassa(omat[0].lon, omat[0].lat) === 'pyhajarvi' && !Sillat.lista.some((r) => /Vuolteen/.test(r.nimi)),
  'Vuolteen silta pysäyttää 3,46 m korkean Turvan (3,0 m), on Pyhäjärven alueella eikä ole Väyläviraston taulukossa');
ok(/Vuolteen silta[^\n]*\n[^\n]*OLETETTU YLÄRAJA/.test(alueSrc.replace(/\r/g, '')) || (/OLETETTU YLÄRAJA/.test(alueSrc) && /2\.1\.2027, että 3,46 m korkea vene/.test(alueSrc) && /tilaajan on vielä vahvistettava/.test(alueSrc)),
  'asetuksen kommentti kertoo, että 3,0 m on oletettu yläraja tilaajan ilmoituksesta 2.1.2027 ja että kolmannen sillan henkilöllisyys on vahvistamatta');
const suvanto = Sillat.lista.filter((r) => /Laukon silta|Ratinan silta/.test(r.nimi) && r.lahde === 'rekisteri').map((r) => r.nimi + ' ' + r.alikulku).sort().join(', ');
ok(suvanto === 'Laukon silta 6, Ratinan silta 7', 'Ratinan suvannon sillat taulukossa: ' + suvanto + ' m');
ok(Sillat.lista.filter((r) => /Murole/.test(r.nimi)).every((r) => r.avattava === true), 'Muroleen kääntösilta on merkitty avattavaksi, eikä sen 1 m:n korkeutta käytetä');
ok(Sillat.lista.filter((r) => !r.avattava && A.alueKohdassa(r.lon, r.lat) === 'nasijarvi' && r.lat < 61.8554 && r.lon > 23.45 && r.lon < 24.0).length === 0, 'Näsijärvellä Tampereen ja Muroleen kanavan välillä ei ole taulukon siltoja (sääntö ei muuta mitään siellä)');

// ---------- 5. lähtöpaikka ----------
const P0 = globalThis.Paikka;
const ln = A.lahto(P0, 'nasijarvi'), lp = A.lahto(P0, 'pyhajarvi'), llp = P0.enToLonLat(lp.e, lp.n);
ok(ln.e === 327184 && ln.n === 6823553 && ln.suunta === 350 && ln.nimi === 'Mustalahti', 'lahto(nasijarvi) palauttaa Mustalahden täsmälleen');
ok(Number.isInteger(lp.e) && Number.isInteger(lp.n) && near(llp.lon, 23.764682, 2e-5) && near(llp.lat, 61.494183, 1e-5) && lp.suunta === 262 && lp.nimi === 'Ratinan suvanto', 'lahto(pyhajarvi) muuntaa asteet TM35FIN-metreiksi (E ' + lp.e + ', N ' + lp.n + ')');
// Lähtösuunta osoittaa avovettä pitkin Laukon sillan kulkuaukkoon (taulukon merkin ja keskipisteen väliin), ei laituriin eikä muihin siltoihin
(function () {
  const suunta = (lon, lat) => { const q = P0.lonlatToEN(lon, lat); return { s: ((Math.atan2(q.e - lp.e, q.n - lp.n) * 180 / Math.PI) + 360) % 360, d: Math.hypot(q.e - lp.e, q.n - lp.n) }; };
  const ero = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const lau = Sillat.lista.filter((r) => r.nimi === 'Laukon silta').map((r) => suunta(r.lon, r.lat)), vu = suunta(omat[0].lon, omat[0].lat), ra = suunta(23.758094, 61.491196), laituri = suunta(23.7626, 61.4955);
  const lo = Math.min(lau[0].s, lau[1].s), hi = Math.max(lau[0].s, lau[1].s);
  console.log('lähtö: Laukon sillan pisteet ruutusuunnissa ' + lau.map((q) => q.s.toFixed(1) + '° (' + q.d.toFixed(0) + ' m)').join(' ja ') + ', Vuolteen silta ' + vu.s.toFixed(0) + '° (' + vu.d.toFixed(0) + ' m), Ratinan silta ' + ra.s.toFixed(0) + '° (' + ra.d.toFixed(0) + ' m), Laukontorin laituri ' + laituri.s.toFixed(0) + '° (' + laituri.d.toFixed(0) + ' m)');
  ok(lp.suunta >= lo && lp.suunta <= hi && lau.every((q) => q.d > 200), 'lähtösuunta ' + lp.suunta + '° on Laukon sillan taulukon pisteiden välissä (kulkuaukko), ja sillalle on yli 200 m');
  ok(ero(lp.suunta, vu.s) > 60 && ero(lp.suunta, laituri.s) > 45 && vu.d > 100 && near(laituri.d, 190, 15), 'lähtösuunta ei osoita Vuolteen siltaan eikä Laukontorin laituriin, joka on noin 190 m luoteessa (' + laituri.d.toFixed(0) + ' m)');
})();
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
ok(M.To.boatHeight() === 3.46, 'Pyhäjärvi: alikulkusääntö käyttää Turvan korkeutta masto ylhäällä (3,46 m), ei kaadetun maston lukua 1,75 m');
Turva.malliValmis = false; ok(M.To.boatHeight() === Repa.korkeusVedesta, 'Pyhäjärvi, kytkin pois: alikulkusääntö käyttää varaveneen Repa korkeutta (' + M.To.boatHeight() + ' m)'); Turva.malliValmis = true;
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

// ---------- 7. vesiluokat (2.1.2027): jarvi ja virtavesi ovat vettä, virtavesi_padon_takana ei ----------
// Pyhäjärven paketissa Ratinan suvanto on luokkaa virtavesi, ja Tammerkoski alimman padon yläpuolella on luokkaa virtavesi_padon_takana, joka ei ole kulkukelpoista vettä.
(function () {
  const lue = (f) => fs.readFileSync(js(f), 'utf8'), UUSI = 'virtavesi_padon_takana';
  // toiminnallinen koe: veneiden vesitesti (veneet3d.js) kolmella vierekkäisellä neliöllä samassa z16-ruudussa
  const Pk = globalThis.Paikka, V3 = require(js('veneet3d.js')), Z = 16, t0 = Pk.lonlatToTile(23.7647, 61.4942, Z), tx = Math.floor(t0.x), ty = Math.floor(t0.y);
  const nelio = (u0, luokka) => ({ type: 3, props: { luokka: luokka }, parts: [[u0, 1000, u0 + 800, 1000, u0 + 800, 1800, u0, 1800, u0, 1000]] });
  const kerros = { extent: 4096, features: [nelio(500, 'jarvi'), nelio(1500, 'virtavesi'), nelio(2500, UUSI)] };
  const onVesi = V3.luoVesiTesti([{ z: Z, x: tx, y: ty, layer: kerros }]);
  const piste = (u, v) => { const ll = Pk.tileLonLat(Z, tx, ty, u / 4096, v / 4096), en = Pk.lonlatToEN(ll.lon, ll.lat); return onVesi(en.e, en.n); };
  ok(piste(900, 1400) === true && piste(1900, 1400) === true && piste(2900, 1400) === false && piste(3700, 1400) === false, 'veneiden vesitesti: jarvi ja virtavesi ovat vettä, virtavesi_padon_takana ja luokaton alue eivät');
  // siltojen vesialueet (sillat3d.js tileItems): tie tasolla 1 kaikkien kolmen yli, veden päällä vain kahden ensimmäisen kohdalla
  const S3 = require(js('sillat3d.js'));
  const it = S3.tileItems(Z, tx, ty, { tie: { extent: 4096, features: [{ type: 2, props: { luokka: 12121, taso: 1, nimi: 'koe' }, parts: [[300, 1400, 3500, 1400]] }] }, maastokuvio: kerros });
  const vesi = []; (it.pieces || []).forEach((q) => { for (let i = 0; i < q.W.length; i++) if (q.W[i]) vesi.push(q.E[i]); });
  const eOf = (u) => { const ll = Pk.tileLonLat(Z, tx, ty, u / 4096, 1400 / 4096); return Pk.lonlatToEN(ll.lon, ll.lat).e; };
  ok(vesi.length > 0 && Math.min.apply(null, vesi) >= eOf(500) - 1 && Math.max.apply(null, vesi) <= eOf(2300) + 1 && vesi.some((e) => e > eOf(1500)), 'siltojen vesialueet: silta on veden päällä luokkien jarvi ja virtavesi kohdalla, ei luokan virtavesi_padon_takana kohdalla');
  // luokkalistat lähdekoodissa: kaikissa vesitesteissä ovat jarvi ja virtavesi, eikä uutta luokkaa ole missään vesiluokkien listassa
  const ms = lue('maasto.js'), hex = (k) => { const m = new RegExp(k + ": '#([0-9a-f]{6})'").exec(ms); return m ? m[1] : null; };
  const rgb = (h) => [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)], vesiVari = (h) => { const c = rgb(h); return c[2] > c[0] + 10; };
  ok(hex('jarvi') && hex('jarvi') === hex('virtavesi') && vesiVari(hex('jarvi')), 'maasto: jarvi ja virtavesi saavat saman veden värin (sininen pohjaväri = vesipikseli)');
  ok(hex(UUSI) && !vesiVari(hex(UUSI)), 'maasto: ' + UUSI + ' saa maan värin (#' + hex(UUSI) + ', sininen kanava enintään punainen + 10), joten se on maata korkeusmallin korkeudella eikä metsän värinen');
  ok(/classes: \{ jarvi: 1, virtavesi: 1 \}/.test(lue('vesimaski3d.js')), 'vesimaski: luokat jarvi ja virtavesi');
  ok((lue('tutka.js').match(/luokka !== 'jarvi' && f\.props\.luokka !== 'virtavesi'|lk !== 'jarvi' && lk !== 'virtavesi'/g) || []).length === 2, 'tutka: vesialueet ovat jarvi ja virtavesi (kaikumalli ja vertailurenkaat), muu on maata');
  ok(/luokka === 'jarvi' \|\| f\.props\.luokka === 'virtavesi'/.test(lue('plotteri.js')), 'plotteri: vetenä piirretään jarvi ja virtavesi');
  ok(['vesimaski3d.js', 'tutka.js', 'sillat3d.js', 'veneet3d.js', 'plotteri.js', 'pohja.js', 'aallot.js', 'tormays.js'].every((f) => lue(f).indexOf(UUSI) < 0), 'luokkaa ' + UUSI + ' ei ole yhdessäkään vesiluokkien listassa (vesimaski, tutka, sillat, veneet, plotteri)');
  ok(lue('pohja.js').indexOf('maastokuvio') < 0, 'pohjakosketus ei käytä maastokuviota: se perustuu syvyysalueisiin ja korkeusmallin maanpintaan, joten padon yläpuolinen uoma on maata korkeutensa vuoksi');
})();

console.log(fails ? 'VIRHEITÄ ' + fails : 'Kaikki aluetestit läpi');
process.exit(fails ? 1 : 0);
