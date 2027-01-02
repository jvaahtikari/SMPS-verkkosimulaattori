/* Simulaattori – sovellus: aloitusnäyttö, näkymät, komennot, harjoitus ja purku.
 *
 * Yksi simulaation tila (Liike.create), kolme näkymää (plotteri, tutka ja kuljettajan näkymä). Puhelimessa yksi mittari (plotteri tai tutka)
 * ja kuljettajan näkymä vaihtavat päänäkymää napilla, tutka ja plotteri vaihtuvat toisiinsa mittarin omalla napilla. Leveällä näytöllä (vähintään
 * 1024 px) mittari ja 3D ovat rinnakkain, ja vähintään 1440 px leveällä näytöllä plotteri, 3D ja tutka ovat kolmena ruutuna.
 * Simulaatio etenee 0,1 s:n kiinteillä askelilla, joten tallenne ja automaattiohjaus ovat samat nopeutuksesta riippumatta.
 * Alue (Näsijärvi tai Pyhäjärvi) ja käytössä oleva vene tulevat moduulista alue.js. Alue on kiinteä koko sivun eliniän, ja vaihto lataa sivun uudelleen.
 * URL-parametrit (kehitys ja testit): alue (nasijarvi tai pyhajarvi, ohittaa muistin), aineisto (paketin osoite), harjoitus (h1, free, rk1, rk2 ... tai Reittikartan reitin tunniste), suunta=kaanteinen (lähtö viimeisestä pisteestä), auto (automaattiohjauksen tavoitenopeus kn),
 * ff (aikakerroin), t (alkuhetki ISO-muodossa), nopeus (tavoitenopeus), naytot (plot, radar tai both), alku=1 (ohita aloitusnäyttö), laatu (kevyt tai täysi), veneet=ei (ei laituriveneitä),
 * venelahde=laituri (ei ilmakuvan veneitä, vain laiturialgoritmi), veneettiedosto (veneet.json-tiedoston osoite, ohittaa paketin), googlesatama (oma tai google, vaihe 3o). */
(function (root) {
  'use strict';
  var P = root.Paikka, L = root.Liike, H = root.Harjoitus, KN = L.KN, RAD = Math.PI / 180;
  var AL = root.Alue, ALUE = AL.nyt(), VENE = AL.vene();   // valittu alue ja käytössä oleva vene (alue.js): Näsijärvellä Pv417 Repa ja Pyhäjärvellä Pv135 Turva
  // Veneestä riippuvat sanamuodot (alue.js, veneen osa tekstit). Oletukset ovat Repan: kaksi vesisuihkua, navigoija vasemmalla ja ruorimies oikealla.
  var TXT = (AL.veneenOsa && AL.veneenOsa('tekstit')) || {}, SUIHKUT = TXT.suihkut || 'Jetit';
  var doc = document;
  function $(id) { return doc.getElementById(id); }
  var qs = new URLSearchParams(location.search);
  var cfgBase = qs.get('aineisto');
  root.Aineisto.setBase(cfgBase || ALUE.aineistoUrl);   // valitun alueen aineistopaketti

  var G = {
    S: null, view: null, pl: null, route: null, auto: null, rec: null, mode: 'start', main: 'plot', origin: { e: 0, n: 0 },
    ex: ALUE.harjoitus ? 'h1' : 'free', dir: 'fwd', stored: [], showRk: { legBrg: true, turnTicks: true }, targetKn: 30, weather: 'puoli', moon: 'auto', windFrom: 225, windSpeed: 3, wxLive: false, liveData: null, liveT: 0, eye: 'nav', clockMode: 'custom', clockStr: '12:00', dateStr: '', running: false, frozen: false, acc: 0, lastT: 0,
    plotterOn: true, lastPlotT: 0, lastTrailT: 0, trail: [], gazeKey: 0, lastMerkitLoad: { x: 1e9, y: 1e9 }, lastVis: -1e9,
    speedSteps: [1, 2, 5, 10], speedIdx: 0, seated: false, ground: null, lastConvT: -1e9, loadedLandmarks: false, ready: false,
    layout: { land: false, wide: false, tri: false, tp: false }, fwKnown: 0, lastPohjaT: 0, endTimer: null, dbPl: null, finishedAt: null,
    // mittarit: disp = aloitusvalinta (plot, radar, both), instr = näytettävä mittari (plot, radar, both = kolme ruutua)
    disp: 'both', instr: 'plot', plotShown: true, radar: null, radarOpt: null, radarOn: true, radarShown: false, radarMain: false, radarReady: true,
    collision: null, collMs: { n: 0, sum: 0, max: 0 }, lastTorE: 1e9, lastTorN: 1e9,
    boats: null, boatsOn: true, boatGen: 0, boatBusy: 0, boatInit: true, boatStats: null, lastBoatLoad: { x: 1e9, y: 1e9 },
    lastRadarT: 0, radarSec: 0, radarMainSec: 0, northUp: false, raster: false, radarTune: 'hyva', vecIdx: 1, fovDeg: 100, evOn: true, lastTapT: 0, gfx: null,
    satama: 'oma', boatFileP: null, boatFile: null,   // vaihe 3o: satamat Google-tilassa (oma tai google), veneet.json-tiedoston lataus ja tiedot
    ext: 'own', g3: null, fogKm: 0, fogOma: 0, fogT: 0    // fogOma = oma valinta (tallennetaan asetuksiin), fogT = oman muutoksen aika (miehistötila) // ulkonäkymä (vaihe 3m): 'own' = oma three.js-näkymä, 'google' = Google 3D (testi), vaihe 3n: oma kerros Googlen päällä, fogKm = sumukerroksen näkyvyys (0 = pois)
  };
  root.__sim = G;

  // ---------- asetukset (selaimen muisti, vain mukavuus) ----------
  function loadPrefs() {
    try {
      var o = JSON.parse(localStorage.getItem('sim.asetukset') || '{}');
      if (o.northUp != null) G.northUp = !!o.northUp; if (o.raster != null) G.raster = !!o.raster;
      if (o.vecIdx != null) G.vecIdx = Math.max(0, Math.min(3, o.vecIdx | 0)); if (o.fovDeg) G.fovDeg = Number(o.fovDeg);
      if (o.evOn != null) G.evOn = !!o.evOn;
      if (o.radarTune === 'hyva' || o.radarTune === 'huono') G.radarTune = o.radarTune;
      if (o.gfx === 'full' || o.gfx === 'light') G.gfx = o.gfx;
      if (o.saa === 'selkea' || o.saa === 'puoli' || o.saa === 'pilvi') G.weather = o.saa; if (o.kuu === 'auto' || o.kuu === 'taysi' || o.kuu === 'ei') G.moon = o.kuu;
      if (o.saaLive != null) G.wxLive = !!o.saaLive;
      if (o.tuuliSuunta != null && isFinite(o.tuuliSuunta)) G.windFrom = Number(o.tuuliSuunta); if (o.tuuliNopeus != null && isFinite(o.tuuliNopeus)) G.windSpeed = Number(o.tuuliNopeus);
      if (o.googleSumu != null && root.Google3D.SETTINGS.fogLevelsKm.indexOf(Number(o.googleSumu)) >= 0) { G.fogKm = Number(o.googleSumu); G.fogOma = G.fogKm; }
      // Satamatila (28.10.2026 oletus 'google'): tallennettu arvo luetaan vain, jos käyttäjä on valinnut sen itse valikosta. Aiemmin arvo tallentui aina, joten vanha 'oma' ohittaisi uuden oletuksen.
      if (o.googleSatamaValittu && (o.googleSatama === 'oma' || o.googleSatama === 'google')) { G.satama = o.googleSatama; G.satamaValittu = true; }
    } catch (e) {}
  }
  function savePrefs() {
    try { localStorage.setItem('sim.asetukset', JSON.stringify({ northUp: G.northUp, raster: G.raster, vecIdx: G.vecIdx, fovDeg: G.fovDeg, evOn: G.evOn, radarTune: G.radarTune, gfx: G.gfx, saa: G.weather, kuu: G.moon, tuuliSuunta: G.windFrom, tuuliNopeus: G.windSpeed, saaLive: G.wxLive, googleSumu: G.fogOma, googleSatama: G.satama, googleSatamaValittu: !!G.satamaValittu })); } catch (e) {}
  }
  G.satama = root.Google3D.SETTINGS.googleSatama === 'google' ? 'google' : 'oma';
  loadPrefs();
  if (qs.get('googlesatama') === 'oma' || qs.get('googlesatama') === 'google') G.satama = qs.get('googlesatama');
  // Grafiikka (vaihe 3j): täysi tai kevyt. Oletus on täysi leveällä näytöllä ja kevyt puhelimessa (lyhyempi sivu alle 700 px). Osoiteparametri laatu=kevyt|täysi ohittaa muistin.
  function gfxNow() {
    var q = qs.get('laatu'); if (q === 'kevyt' || q === 'light') return 'light'; if (q === 'täysi' || q === 'full') return 'full';
    if (G.gfx) return G.gfx;
    return Math.min(root.innerWidth || 1024, root.innerHeight || 768) < 700 ? 'light' : 'full';
  }

  // ---------- apuja ----------
  function two(n) { return (n < 10 ? '0' : '') + n; }
  var fmtClock = (function () {
    try {
      var f = new Intl.DateTimeFormat('fi-FI', { timeZone: 'Europe/Helsinki', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
      return function (ms) { return f.format(new Date(ms)); };
    } catch (e) { return function (ms) { var d = new Date(ms); return two(d.getHours()) + '.' + two(d.getMinutes()) + '.' + two(d.getSeconds()); }; }
  })();
  function fnum(x, d) { return (Math.round(x * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d).replace('.', ','); }
  function pad3(n) { n = Math.round(n); return (n < 10 ? '00' : n < 100 ? '0' : '') + n; }
  function setText(el, t) { if (el.textContent !== t) el.textContent = t; }
  function toast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, ms || 2200);
  }
  function helsinkiOffsetMin(ms) {
    try {
      var s = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Helsinki', timeZoneName: 'shortOffset' }).format(new Date(ms)), m = /GMT([+-]\d+)/.exec(s);
      return m ? Number(m[1]) * 60 : 120;
    } catch (e) { return 120; }
  }

  // ---------- aloitusnäyttö ----------
  function segInit(id, cb) {
    var seg = $(id);
    seg.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      Array.prototype.forEach.call(seg.children, function (c) { c.classList.toggle('on', c === b); });
      cb(b.getAttribute('data-v'));
    });
  }
  // Reittikartan reitit (localStorage reittikartta.v1) luetaan aloitusnäytön avautuessa ja aina, kun toinen välilehti muuttaa niitä.
  // Reitti kuuluu valittuun alueeseen, jos sen ensimmäinen piste on alueen järvellä (alue.js, Alue.kuuluu). Omat reitit ovat yhteisessä muistissa,
  // mutta Näsijärven reittiä ei voi ajaa Pyhäjärven aineistolla eikä päinvastoin, joten lista näyttää vain valitun alueen reitit.
  function routeHere(ex) {
    var p0 = ex && ex.route && ex.route[0]; if (!p0) return true;
    var ll = P.enToLonLat(p0.e, p0.n); return AL.kuuluu(ll.lon, ll.lat);
  }
  function defaultEx() { return ALUE.harjoitus ? 'h1' : 'free'; }   // demoreitti on vain alueella, jolla se sijaitsee
  function refreshStored() {
    // GPX-kopio, joka vastaa Reittikartassa olevaa reittiä (sama nimi ja pisteet), jätetään pois: Reittikartan reitti on ajantasainen ja sisältää
    // sivuutukset ja nuotit, joita vanhoissa GPX-tuonneissa ei ollut (28.10.2026).
    var rk = H.listStored(), sig = function (e) { return e.nimi + '|' + e.route.map(function (q) { return Math.round(q.e) + ',' + Math.round(q.n); }).join(';'); }, have = {};
    rk.forEach(function (e) { have[sig(e)] = true; });
    var all = rk.concat(H.listImported().filter(function (e) { return !have[sig(e)]; }));
    G.stored = all.filter(routeHere); G.storedElsewhere = all.length - G.stored.length; G.showRk = H.storedShow();
    if (G.remoteEx && isNav()) G.stored = G.stored.filter(function (x) { return x.id !== G.remoteEx.id; }).concat([G.remoteEx]);   // miehistötila: ruorimiehen reitti
    if (G.ex === 'h1' && !ALUE.harjoitus) G.ex = 'free';
    if (G.ex !== 'h1' && G.ex !== 'free' && !G.stored.some(function (x) { return x.id === G.ex; })) G.ex = defaultEx();
    renderExList();
  }
  function statusText(ex) { return (ex.status === 'approved' ? 'hyväksytty' : 'luonnos') + (ex.tuotu ? ' · GPX' : ''); }
  function renderExList() {
    var seg = $('segEx'), freeBtn = seg.querySelector('button[data-v="free"]');
    seg.querySelector('button[data-v="h1"]').hidden = !ALUE.harjoitus;   // demoreitti vain alueella, jolla se on
    setText($('freeSmall'), ALUE.lahto.mista + ', ei reittiä');
    Array.prototype.slice.call(seg.querySelectorAll('button[data-rk]')).forEach(function (b) { seg.removeChild(b); });
    G.stored.forEach(function (ex) {
      var b = doc.createElement('button'), sm = doc.createElement('small');
      b.type = 'button'; b.setAttribute('data-v', ex.id); b.setAttribute('data-rk', '1');
      b.appendChild(doc.createTextNode(ex.nimi));
      sm.textContent = statusText(ex) + ' · ' + fnum(ex.lengthM / 1852, 2) + ' mpk · ' + ex.pisteita + ' pistettä';
      b.appendChild(sm); seg.insertBefore(b, freeBtn);
    });
    Array.prototype.forEach.call(seg.children, function (c) { c.classList.toggle('on', c.getAttribute('data-v') === G.ex); });
    var hint = $('routeHint');
    hint.textContent = '';
    var a = doc.createElement('a'); a.id = 'rkLink';
    a.href = 'reittikartta.html'; a.target = '_blank'; a.rel = 'noopener';   // sama osoite: Reittikartan reitit näkyvät simulaattorissa
    hint.appendChild(doc.createTextNode('Oma reitti: '));
    a.textContent = 'suunnittele se Reittikartassa'; hint.appendChild(a);
    hint.appendChild(doc.createTextNode(', vie reitin valikosta GPX-tiedostoksi ja tuo tiedosto tähän.'));
    if (G.storedElsewhere > 0) hint.appendChild(doc.createTextNode(' ' + (G.storedElsewhere === 1 ? 'Yksi oma reitti on toisella alueella, ja se näkyy' : G.storedElsewhere + ' omaa reittiä on toisella alueella, ja ne näkyvät') + ', kun vaihdat alueen.'));
    $('gpxClear').hidden = !G.stored.some(function (x) { return x.tuotu; });
    updateBudgetHint();
  }
  // Valittu reitti (null = vapaa ajo), käänteisenä, jos lähtö on viimeisestä pisteestä
  function currentEx() {
    if (G.ex === 'free') return null;
    var ex = G.ex === 'h1' && ALUE.harjoitus ? H.EXERCISES.h1 : (G.stored.filter(function (x) { return x.id === G.ex; })[0] || (ALUE.harjoitus ? H.EXERCISES.h1 : null));
    if (!ex) return null;   // alueella ei ole demoreittiä eikä valittua reittiä löydy: vapaa ajo
    return G.dir === 'rev' ? H.reversed(ex) : ex;
  }
  function updateBudgetHint() {
    var info = $('exInfo'), ex = currentEx();
    $('fldDir').hidden = !ex;
    if (!ex) { info.textContent = 'Alus lähtee ' + ALUE.lahto.mista + ' levosta, ei reittiä. Purku näyttää ajetun matkan, nopeudet, komennot ja etäisyydet rantaan ja matalikkoon.'; return; }
    var rt = H.buildRoute(ex);
    if (ex.builtin) info.textContent = 'Reitti ' + fnum(rt.total / 1852, 1) + ' mpk. Alkaa levosta.';
    else {
      info.textContent = 'Reitti ' + fnum(rt.total / 1852, 2) + ' mpk, ' + rt.pts.length + ' pistettä, ' + rt.turns.length + ' käännöstä. Alkaa levosta.';
    }
  }
  function updateDispHint() {
    var h = { plot: 'Plotteri ja 3D-näkymä.', radar: 'Tutka ja 3D-näkymä.', both: 'Plotteri, tutka ja 3D-näkymä. Puhelimessa mittari vaihtuu napilla, vähintään 1440 px leveällä näytöllä kaikki kolme ovat rinnakkain.' };
    $('dispHint').textContent = h[G.disp] || '';
  }
  function todayHelsinki() {
    try { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Helsinki', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch (e) { var d = new Date(); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  }
  // Valitun hetken aurinko: kellonaika Helsingin aikaa -> UTC
  function customClockMs() {
    var dm = /^(\d{4})-(\d\d)-(\d\d)/.exec(G.dateStr || todayHelsinki()) || [0, 2026, 10, 25], tm = /^(\d\d):(\d\d)/.exec(G.clockStr) || [0, '12', '00'];
    var wall = Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), Number(tm[1]), Number(tm[2]), 0);
    var off = helsinkiOffsetMin(wall - 2 * 3600000);
    off = helsinkiOffsetMin(wall - off * 60000);
    return wall - off * 60000;
  }
  function updateClockHint() {
    var ms = G.clockMode === 'real' ? Date.now() : customClockMs(), el = $('clockHint');
    var sun = root.Nakyma.sunPosition(ms, 61.5, 23.77), night = sun.elevDeg < -0.8;
    $('clockRow').hidden = G.clockMode === 'real';
    el.classList.toggle('start-night', night);
    if (night) {
      var hr = new Date(ms + helsinkiOffsetMin(ms) * 60000).getUTCHours(), after = hr >= 12;
      el.textContent = (after ? 'Auringonlaskun jälkeen' : 'Ennen auringonnousua') + (sun.elevDeg < -6 ? ', yö. ' : ', hämärä. ') + 'Loistot palavat valotunnustensa mukaan, plotteri on yönäytöllä ja valonheittimet ovat käytettävissä (auringon korkeus ' + Math.round(sun.elevDeg) + '°). Ajo alkaa omalla näkymällä, koska Google 3D on päivänvalokuva.';
    } else {
      var lowSun = sun.elevDeg >= 3 && sun.elevDeg < 15, minG = root.Nakyma.SETTINGS.overlaySunMinDeg;
      el.textContent = (sun.elevDeg < 3 ? 'Hämärä alkaa, loistot syttyvät. ' : 'Päivänäkymä. ') + 'Auringon korkeus ' + Math.round(sun.elevDeg) + '°. Näkymä seuraa kelloa: yö tulee ajon aikana, kun aurinko laskee.' +
        (lowSun ? ' Matala aurinko: oma maisema on harmaa ja hämyinen. Google 3D -tilassa valaistus on kesäpäivän (aurinko vähintään ' + minG + '°), koska Googlen kuva on kesäkuva.' : '');
    }
    updateWxHint(ms);
  }
  // Oletuspäivä (30.12.2026): tänään, paitsi talvella, kun keskipäivän aurinko jää alle 15°:n. Silloin oletus on kesäpäivä 1.7., koska Repan kausi on avovesiaika
  // ja Googlen maisema on kesäkuva. Päivän voi vaihtaa kentästä.
  function defaultDateStr() {
    var today = todayHelsinki();
    try {
      var y = Number(today.slice(0, 4)), noon = Date.UTC(y, Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)), 10, 0, 0);   // klo 12 Suomen aikaa = 10 UTC (talvi), riittää arvioon
      if (root.Nakyma.sunPosition(noon, 61.5, 23.77).elevDeg < 15) return y + '-07-01';
    } catch (e) {}
    return today;
  }
  function updateDateDefaultLabel() {
    var b = $('segClock').querySelector('button[data-v="custom"] small'); if (!b) return;
    b.textContent = G.dateStr === todayHelsinki() ? 'oletus tänään 12.00' : 'oletus kesäpäivä 1.7. klo 12.00';
  }
  // ---- nykyinen sää (live, 29.10.2026) ----
  // Open-Meteo (open-meteo.com, avoin, ei avainta, CC BY 4.0): tämänhetkinen tuuli 10 m:n korkeudella, puuskat, pilvisyys ja sääkoodi valitun alueen järven kohdalta.
  // Päivitetään aloitusnäytössä ja ajon aikana 10 minuutin välein. Jos haku ei onnistu, käytetään itse valittuja arvoja.
  // Hakupaikka on alueen asetuksissa (alue.js, kenttä saa): Näsijärvellä järven eteläosa ja Pyhäjärvellä järven pohjoisosa.
  var LIVE_URL = 'https://api.open-meteo.com/v1/forecast?latitude=' + ALUE.saa.lat + '&longitude=' + ALUE.saa.lon + '&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,weather_code&wind_speed_unit=ms&timezone=Europe%2FHelsinki';
  function fetchLive(cb) {
    var ctl = root.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
    fetch(LIVE_URL, ctl ? { signal: ctl.signal } : {}).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) {
      clearTimeout(to); var c = j && j.current;
      if (!c || c.wind_speed_10m == null || c.wind_direction_10m == null) throw new Error('vastauksessa ei säätietoja');
      var cc = Number(c.cloud_cover) || 0, code = Number(c.weather_code) || 0, wet = (code >= 45 && code <= 48) || code >= 51;
      cb(null, { windFrom: Math.round(Number(c.wind_direction_10m)) % 360, windSpeed: Math.round(Number(c.wind_speed_10m) * 10) / 10, gust: c.wind_gusts_10m != null ? Math.round(Number(c.wind_gusts_10m) * 10) / 10 : null,
        cloud: cc, code: code, weather: wet || cc >= 75 ? 'pilvi' : cc >= 30 ? 'puoli' : 'selkea', time: c.time || '' });
    }).catch(function (e) { clearTimeout(to); cb(e && e.name === 'AbortError' ? 'aikakatkaisu' : String(e && e.message || e)); });
  }
  var COMPASS = ['pohjois', 'koillis', 'itä', 'kaakkois', 'etelä', 'lounais', 'länsi', 'luoteis'];
  function windName(d) { return COMPASS[Math.round(((d % 360) + 360) % 360 / 45) % 8]; }
  function liveText(d) {
    var w = d.windSpeed < 0.5 ? 'tyyntä' : windName(d.windFrom) + 'tuuli ' + fnum(d.windSpeed, 1) + ' m/s (' + pad3(d.windFrom) + '°' + (d.gust ? ', puuskat ' + fnum(d.gust, 0) + ' m/s' : '') + ')';
    return 'Tampere nyt' + (d.time ? ' (klo ' + d.time.slice(11, 16) + ')' : '') + ': ' + w + ', pilvisyys ' + Math.round(d.cloud) + ' %. Lähde Open-Meteo.';
  }
  function applyLive(d) {
    G.liveData = d; G.liveT = Date.now();
    G.windFrom = d.windFrom; G.windSpeed = d.windSpeed; G.weather = d.weather;
    Array.prototype.forEach.call($('segWeather').children, function (c) { c.classList.toggle('on', c.getAttribute('data-v') === G.weather); });
    Array.prototype.forEach.call($('segWindSpd').children, function (c) { c.classList.toggle('on', Math.abs(Number(c.getAttribute('data-v')) - G.windSpeed) < 0.5); });
    $('windDir').value = String(Math.round(G.windFrom / 45) * 45 % 360);
    updateWindHint(); updateClockHint();
  }
  function applyWxMode() {
    $('start').classList.toggle('wx-live', G.wxLive);
    var el = $('liveWx');
    if (!G.wxLive) { el.textContent = 'Sää, kuu ja tuuli valitaan alla.'; return; }
    el.textContent = 'Haetaan Tampereen nykyistä säätä…';
    fetchLive(function (err, d) {
      if (!G.wxLive) return;
      if (err) { el.textContent = 'Säätietoja ei saatu (' + err + '). Ajossa käytetään alla valittuja arvoja.'; return; }
      applyLive(d); el.textContent = liveText(d);
    });
  }
  // ajon aikana: päivitys 10 min välein, tuuli ja sää aluksen tilaan (näkymä ja aallokko seuraavat tilaa)
  function liveRefresh() {
    if (!G.wxLive || isNav() || !G.S || Date.now() - G.liveT < 600000) return;
    G.liveT = Date.now();
    fetchLive(function (err, d) {
      if (err || !G.S) return;
      applyLive(d); L.setWind(G.S, d.windFrom, d.windSpeed); G.S.weather = d.weather;
      if (G.mode === 'run') logCustom('saa', d.windFrom + '° ' + d.windSpeed + ' m/s, ' + d.weather);
    });
  }
  function updateWindHint() {
    var el = $('windHint'), w = G.windSpeed; if (!el) return;
    $('windDir').disabled = !w;
    el.textContent = !w ? 'Tyyntä: ei sortoa, vesi lähes tyyni.' : w <= 3 ? 'Heikko tuuli: sorto näkyy vain paikallaan ja hitaasti ajettaessa.' : w <= 6 ? 'Kohtalainen tuuli: paikallaan alus ajelehtii noin 0,7 kn ja keula kääntyy tuulen alle.' :
      w <= 10 ? 'Navakka tuuli: paikallaan sorto noin 0,9 kn, hitaassa ajossa suunnan pito vaatii ruoria. Kulku (COG) eroaa keulasuunnasta.' : 'Kova tuuli: sorto yli 1 kn paikallaan, vastatuulessa nopeus putoaa.';
  }
  // Sää ja kuu: kuun vaihe ja korkeus valitulla hetkellä sekä yön pimeysaste (Nakyma.nightEnv)
  function nightLabel(nl) { return nl >= 0.7 ? 'valoisa kuutamo' : nl >= 0.4 ? 'hämärä yö' : nl >= 0.18 ? 'pimeä yö' : 'hyvin pimeä yö'; }
  function updateWxHint(ms) {
    var el = $('wxHint'); if (!el) return;
    var N = root.Nakyma, pre = 'Nyt: ';
    // päivällä kerrotaan tulevan yön tilanne: iltapäivällä klo 22, aamupäivällä klo 4 (Suomen aikaa)
    if (N.sunPosition(ms, 61.5, 23.77).elevDeg > -6) {
      var off = helsinkiOffsetMin(ms) * 60000, loc = new Date(ms + off), pm = loc.getUTCHours() >= 12;
      ms = Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth(), loc.getUTCDate(), pm ? 22 : 4) - off; pre = pm ? 'Illalla klo 22: ' : 'Aamuyöllä klo 4: ';
    }
    var ne = N.nightEnv(ms, N.WEATHER[G.weather], G.moon), mo = ne.moon, t;
    if (G.moon === 'ei') t = 'Ei kuuta.';
    else if (G.moon === 'taysi') t = 'Täysikuu korkealla.';
    else {
      var pct = Math.round(mo.illum * 100);
      t = 'Kuu ' + pct + ' %' + (pct >= 97 ? ' (täysikuu)' : pct <= 3 ? ' (uusikuu)' : mo.waxing ? ', kasvava' : ', vähenevä') + (mo.elevDeg > 0 ? ', ' + Math.round(mo.elevDeg) + '° korkeudella.' : ', laskenut tai ei vielä noussut.');
    }
    var nlab = nightLabel(ne.nl);
    el.textContent = pre + nlab.charAt(0).toUpperCase() + nlab.slice(1) + '. ' + t + (G.weather === 'pilvi' ? ' Pilvet peittävät kuun ja tähdet.' : G.weather === 'selkea' ? ' Tähdet näkyvät.' : '');
  }
  // Google Maps -avain: luetaan vain Vercelin ympäristömuuttujasta (GOOGLE_API, reitti /api/google), aloitusnäytössä ei ole avainkenttää (28.10.2026)
  function updateSceneHint() {
    var el = $('sceneHint'); if (!el) return;
    var has = !!(root.Google3D && root.Google3D.getKey());
    el.textContent = G.scene === 'google' ? (has ? 'Googlen fotorealistinen maisema, oma vesi, vene ja merkit sen päällä. Hämärässä ja yöllä ajo alkaa omalla maisemalla, koska Google 3D on päivänvalokuva. Ajon aikana vaihto oikean yläkulman napista (Oma näkymä / Google 3D). ' + 'Rajoitteet: Googlen kuva on kesäpäivän ilmakuva, joten Google 3D -tilassa oma valaistus lukitaan kesäpäivään (aurinko vähintään ' + root.Nakyma.SETTINGS.overlaySunMinDeg + '°) eikä talvinen matala aurinko näy. Rannassa oma vesi ja Googlen rantaviiva eivät osu täsmälleen yhteen, ja Googlen laiturit, veneet ja rantakivet voivat näyttää leijuvan tai leikkautua. Googlen logo ja lähdemerkintä pysyvät näkyvissä vasemmassa alakulmassa (Googlen käyttöehto), eikä niiden kokoa voi muuttaa.' : 'Google 3D -avainta ei saatu palvelimelta, joten ajo alkaa omalla maisemalla.') : 'Oma maisema avoimesta aineistosta. Toimii myös ilman verkkoa.';
  }
  function initGoogleKey() {
    root.Google3D.fetchServerKey(function () { updateSceneHint(); });
    updateSceneHint();
  }
  // ---------- alue (2.1.2027) ----------
  // Aloitusnäytön aluevalinta. Valinta tallennetaan selaimen muistiin (sim.alue) ja sivu ladataan uudelleen, koska maasto, tutka, sillat ja valot lukevat
  // alueen vedenpinnan ja aineistopaketin osoitteen latautuessaan. Näin toisen alueen ruutuja tai tilaa ei voi jäädä muistiin.
  // Miehistötilassa rooli ja istuntokoodi viedään latauksen yli (sessionStorage, avain sim.alueJatko), jolloin laite palaa samaan istuntoon itse:
  // ruorimies pitää koodinsa, ja navigoija tai kouluttaja, jonka alue vaihdettiin ruorimiehen alueeksi, liittyy uudelleen ilman käyttäjän toimia.
  var JATKO = 'sim.alueJatko';
  function switchArea(id) {
    if (!AL.kelpaa(id) || id === ALUE.id) return false;
    try {
      if (G.crew.role !== 'solo' && G.crew.code) sessionStorage.setItem(JATKO, JSON.stringify({ role: G.crew.role, code: G.crew.code, voice: !!$('crewVoice').checked, alue: id, t: Date.now() }));
      else sessionStorage.removeItem(JATKO);
    } catch (e) {}
    if (G.crew.link) { try { G.crew.link.close(); } catch (e) {} G.crew.link = null; }
    return AL.vaihda(id);
  }
  function resumeCrew() {
    var o = null;
    try { o = JSON.parse(sessionStorage.getItem(JATKO) || 'null'); sessionStorage.removeItem(JATKO); } catch (e) {}
    if (!o || !ROLE_NAMES[o.role] || !o.code || !(Date.now() - o.t < 60000)) return;
    G.areaSwitch = { id: o.alue, t: Date.now() };   // jos laite ei tämänkään jälkeen ole tällä alueella, sivua ei ladata samasta syystä uudelleen (crewAreaOk)
    $('crewVoice').checked = o.voice !== false;
    Array.prototype.forEach.call($('segCrew').children, function (c) { c.classList.toggle('on', c.getAttribute('data-v') === o.role); });
    setCrewRole(o.role, o.code);
    if (o.role !== 'helm') { $('crewIn').value = o.code; crewOpen(o.code); }
  }
  function areaTexts() {
    var av = AL.alueenVene(), seg = $('segArea');
    Array.prototype.forEach.call(seg.children, function (c) {
      var a = AL.ALUEET[c.getAttribute('data-v')], sm = c.querySelector('small');
      c.classList.toggle('on', !!a && a.id === ALUE.id); if (a && sm) setText(sm, a.kuvaus);
    });
    setText($('subText'), VENE.nimi + ' ' + ALUE.nimiAdessiivi + '. Navigointiharjoitus päivällä ja yöllä, yksin, kahdestaan tai kouluttajan kanssa.');
    // veneestä riippuvat tekstit: istuimet silmäpisteen valinnassa, vesisuihkun ohje ja ohjetekstin kohdat (Repalla sivun omat tekstit)
    if (TXT.istuinNav) { var sn = doc.querySelector('#segEye button[data-v="nav"] small'); if (sn) setText(sn, TXT.istuinNav); }
    if (TXT.istuinHelm) { var sh = doc.querySelector('#segEye button[data-v="helm"] small'); if (sh) setText(sh, TXT.istuinHelm); }
    if (TXT.vapaaOhje) { $('bFree').setAttribute('title', TXT.vapaaOhje); if ($('helpFree')) setText($('helpFree'), 'N: ' + TXT.vapaaOhje.replace(/ \(näppäin N\)/, '').replace(/^J/, 'j') + ' Nopeus- tai suuntakäsky kytkee sen.'); }
    if (TXT.heittimet && $('helpSpot')) setText($('helpSpot'), TXT.heittimet);
    // valonheittimien napit istumajärjestykseen: jos ruorimies istuu vasemmalla, Ruori-nappi on vasemmalla
    if (TXT.puoliHelm === 'vasen' && $('spot2Btn').previousElementSibling === $('spotBtn')) $('spotBox').insertBefore($('spot2Btn'), $('spotBtn'));
    var t = AL.lista().map(function (a) { return a.kattavuus; }).join(' ja ') + '. Alueen vaihto lataa sivun uudelleen.';
    if (!ALUE.harjoitus) t += ' ' + ALUE.nimiAdessiivi + ' ei ole demoreittiä. Valitse vapaa ajo tai oma reitti.';
    if (av && av.id !== VENE.id) t += ' Alueen vene on ' + av.nimi + '. Kunnes sen malli on simulaattorissa, alueella ajetaan veneellä ' + VENE.nimi + '.';
    setText($('areaHint'), t);
  }
  function initStart() {
    areaTexts();
    segInit('segArea', function (v) { if (v !== ALUE.id) switchArea(v); });
    segInit('segEx', function (v) { G.ex = v; updateBudgetHint(); });
    segInit('segDir', function (v) { G.dir = v; updateBudgetHint(); });
    refreshStored();
    // GPX-tuonti (28.10.2026): Reittikartasta viety reitti toimii myös eri osoitteessa ja eri laitteella
    $('gpxBtn').addEventListener('click', function () { $('gpxIn').value = ''; $('gpxIn').click(); });
    function gpxMsg(t) { $('gpxMsg').textContent = t; }
    $('gpxIn').addEventListener('change', function () {
      var f = $('gpxIn').files && $('gpxIn').files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var ids = [];
        try { ids = H.importGpx(root.GPX.parse(String(rd.result || ''))); } catch (e) { gpxMsg(e.message || 'Tiedostoa ei voitu lukea.'); return; }
        if (!ids.length) { gpxMsg('Tiedostossa ei ollut reittiä (vähintään kaksi pistettä).'); return; }
        G.ex = ids[0]; refreshStored();
        // tuotu reitti voi olla toisella alueella: se tallentuu, mutta näkyy listassa vasta, kun alue vaihdetaan
        var here = ids.filter(function (id) { return G.stored.some(function (x) { return x.id === id; }); });
        if (!here.length) { gpxMsg(ids.length === 1 ? 'Reitti tuotu, mutta se on toisella alueella. Se näkyy, kun vaihdat alueen.' : ids.length + ' reittiä tuotu, mutta ne ovat toisella alueella. Ne näkyvät, kun vaihdat alueen.'); return; }
        if (G.ex !== here[0]) { G.ex = here[0]; renderExList(); }
        gpxMsg(ids.length === 1 ? 'Reitti tuotu ja valittu.' : ids.length + ' reittiä tuotu, ensimmäinen valittu.' + (here.length < ids.length ? ' Osa reiteistä on toisella alueella.' : ''));
      };
      rd.onerror = function () { gpxMsg('Tiedostoa ei voitu lukea.'); };
      rd.readAsText(f);
    });
    $('gpxClear').addEventListener('click', function () { H.clearImported(null, function (ex) { return !routeHere(ex); }); refreshStored(); gpxMsg('Tuodut reitit poistettu.'); });   // toisen alueen tuodut reitit säilyvät
    root.addEventListener('storage', function (e) { if (G.mode === 'start' && (!e.key || e.key === H.STORE_KEY)) refreshStored(); });
    root.addEventListener('focus', function () { if (G.mode === 'start') refreshStored(); }); root.addEventListener('pageshow', function () { if (G.mode === 'start') refreshStored(); });
    segInit('segEye', function (v) { G.eye = v; });
    segInit('segDisp', function (v) { G.disp = v; updateDispHint(); });
    // Maisema (27.10.2026): Google 3D oletuksena, kun avain on saatavilla. Valinta muistetaan (sim.maisema).
    try { var sc = localStorage.getItem('sim.maisema'); if (sc === 'own' || sc === 'google') G.scene = sc; } catch (e) {}
    if (!G.scene) G.scene = 'google';
    Array.prototype.forEach.call($('segScene').children, function (c) { c.classList.toggle('on', c.getAttribute('data-v') === G.scene); });
    segInit('segScene', function (v) { G.scene = v; try { localStorage.setItem('sim.maisema', v); } catch (e) {} updateSceneHint(); });
    G.dateStr = defaultDateStr(); $('dateIn').value = G.dateStr; updateDateDefaultLabel();
    segInit('segClock', function (v) { G.clockMode = v; updateClockHint(); });
    // sää ja kuu (vaihe 4): yön pimeysaste
    ['segWeather', 'segMoon'].forEach(function (id) { Array.prototype.forEach.call($(id).children, function (c) { c.classList.toggle('on', c.getAttribute('data-v') === (id === 'segWeather' ? G.weather : G.moon)); }); });
    segInit('segWeather', function (v) { G.weather = v; savePrefs(); updateClockHint(); });
    segInit('segMoon', function (v) { G.moon = v; savePrefs(); updateClockHint(); });
    // tuuli (vaihe 4): nopeus ja suunta, josta tuulee
    Array.prototype.forEach.call($('segWindSpd').children, function (c) { c.classList.toggle('on', Number(c.getAttribute('data-v')) === G.windSpeed); });
    $('windDir').value = String(G.windFrom);
    segInit('segWindSpd', function (v) { G.windSpeed = Number(v); savePrefs(); updateWindHint(); });
    $('windDir').addEventListener('change', function () { G.windFrom = Number($('windDir').value); savePrefs(); updateWindHint(); });
    updateWindHint();
    // nykyinen sää (live): tuuli, puuskat ja pilvisyys Open-Meteosta
    Array.prototype.forEach.call($('segWxMode').children, function (c) { c.classList.toggle('on', c.getAttribute('data-v') === (G.wxLive ? 'live' : 'oma')); });
    segInit('segWxMode', function (v) { G.wxLive = v === 'live'; savePrefs(); applyWxMode(); });
    applyWxMode();
    $('clockIn').addEventListener('input', function () { G.clockStr = $('clockIn').value || '12:00'; updateClockHint(); });
    $('dateIn').addEventListener('input', function () { G.dateStr = $('dateIn').value || defaultDateStr(); updateClockHint(); });
    updateClockHint();
    initGoogleKey();
    $('startBtn').addEventListener('click', startRun);
    segInit('segCrew', function (v) { setCrewRole(v); });
    $('crewJoin').addEventListener('click', crewJoin);
    $('crewIn').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); crewJoin(); } });
    var dq = qs.get('naytot');
    if (dq === 'plot' || dq === 'radar' || dq === 'both') {
      G.disp = dq;
      Array.prototype.forEach.call($('segDisp').children, function (c) { c.classList.toggle('on', c.getAttribute('data-v') === dq); });
    }
    updateDispHint();
    resumeCrew();   // alueen vaihdon jälkeen: paluu samaan miehistöistuntoon
    root.Aineisto.meta().then(function (m) { if (m && m.lahdemerkinta_yhteensa) $('srcText').textContent = m.lahdemerkinta_yhteensa; }, function () {}).then(loadBoatFile).then(addBoatSource);   // vaihe 3o: ilmakuvan veneiden lähdemerkintä
  }

  // ---------- peli: rakennus ----------
  function ensureViews() {
    if (G.view) return;
    G.pl = root.Plotteri.create($('plot'), { headUp: !G.northUp, onEV: onEV, onToggle: function (k, v) { G.evOn = v; savePrefs(); if (G.S) logCustom(k, v ? 1 : 0); } });
    G.pl.setRasterVisible(G.raster); G.pl.setVectorIdx(G.vecIdx); G.pl.setEV(G.evOn, true);
    G.view = root.Nakyma.create($('v3'), { preserve: !!qs.get('preserve'), settings: { hfovDeg: G.fovDeg } });
    G.g3 = root.Google3D.create($('v3'), { onFail: g3Fail, onStatus: g3Status, initial: g3Params });
    if (qs.get('kalibrointi') === '1' && root.Kalibrointi && ALUE.kalibrointi) root.Kalibrointi.attach({ G: G, P: P, L: L, doc: doc, setExtView: setExtView, toast: toast });
    root.__view = G.view; root.__pl = G.pl;
    G.bridges = root.Sillat3D ? root.Sillat3D.attach(G.view) : null;   // sillat (vaihe 3i): piirto joka kuvalla view.render-kutsun yhteydessä, rebase addExtra-kautta
    G.view.setQuality(gfxNow()); G.view.setFogKm(G.fogKm);   // näkyvyys myös omassa näkymässä (31.12.2026)
    if (qs.get('vesi') !== 'iso') splitWater(G.view);   // vesitason syvyystarkkuus (vaihe 3l)
    G.boats = root.Veneet3D && qs.get('veneet') !== 'ei' ? attachBoats(G.view) : null;   // laituriveneet (vaihe 3l)
    G.valot = root.Valot3D ? G.view.addExtra(root.Valot3D.create(G.view)) : null;
    G.kvalot = root.Kaupunginvalot3D ? G.view.addExtra(root.Kaupunginvalot3D.create(G.view)) : null;   // kaupungin ja rannan valot yöllä (30.12.2026)
    G.aallot = root.Aallot ? G.view.addExtra(root.Aallot.create(G.view)) : null;          // aallokko tuulen ja pyyhkäisymatkan mukaan (vaihe 4)          // yön valot ja valonheitin (vaihe 4)
    applyBoatsQuality();
    new ResizeObserver(function () { layout(); }).observe($('stage'));
    new ResizeObserver(function () { sizeViews(); }).observe($('pane3d'));
    root.addEventListener('resize', layout);
    root.addEventListener('orientationchange', function () { setTimeout(layout, 200); });
  }
  // ---------- laituriveneet (vaihe 3l) ----------
  // Veneet (veneet3d.js) ovat laitureissa. Lataus: vesieste- ja maastokuvio-ruudut aluksen ympäriltä (1 500 m ja yksi ruutu reunaa), uusi lataus 400 m:n askelin ja veneiden sijoitus
  // asetaLaiturit-kutsulla (noin 0,2 ... 0,4 s, omassa tehtävässään eikä kuvassa). Piirto ja keinunta (paivita) joka kuvalla view.render-kutsun yhteydessä, rebase view.addExtra-kautta.
  // Laatu: täysi 1 500 m säteellä, lähimallit alle 300 m ja kaukomallit kauempana. Kevyt 600 m säteellä, vain kaukomallit. Täyttöaste 70 %, kausi kesä (talvi myöhemmin).
  var BOAT = { radius: 1500, margin: 300, stepM: 400, z: 16, full: { vis: 1500, far: 300, buoy: 300 }, light: { vis: 600, far: 0, buoy: 150 } };   // poijut ja köydet (0,4 m) ovat yli 300 m:n päässä alle kuvapisteen kokoisia, joten niitä ei piirretä kauempaa (kolmioita 9 000 vähemmän)
  // Vesitason syvyystarkkuus: nakyma.js:n 60 000 m:n vesitaso on kaksi kolmiota, ja ohjelmistopiirrossa (SwiftShader) sen syvyysarvo on epätarkka, joten veneiden vedenalaiset osat näkyivät veden läpi
  // (mitattu magenta-kokeella, testit/veneet3l_pohja_pw.py). Taso pilkotaan ruudukoksi, jonka ruudut ovat kameran kohdalla 10 m ja kasvavat 1,35-kertaisesti reunaa kohti (6 272 kolmiota).
  // Geometria vaihdetaan sim.js:ssä, koska nakyma.js on pysyvä. Osoiteparametri vesi=iso jättää alkuperäisen kahden kolmion tason (vertailua varten).
  function splitWater(view) {
    var w = null;
    view.scene.children.forEach(function (o) { if (!w && o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters && o.geometry.parameters.width > 50000) w = o; });
    if (!w) return false;
    var half = w.geometry.parameters.width / 2, br = [0], r = 10, u = [], i, j;
    while (r < half) { br.push(r); r *= 1.35; }
    br.push(half);
    for (i = br.length - 1; i > 0; i--) u.push(-br[i]);
    for (i = 0; i < br.length; i++) u.push(br[i]);
    var n = u.length, pos = [], idx = [];
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) pos.push(u[i], u[j], 0);   // PlaneGeometry: x ja y, normaali +z (vesitaso kierretään -90 astetta x-akselin ympäri)
    for (j = 0; j + 1 < n; j++) for (i = 0; i + 1 < n; i++) { var a = j * n + i; idx.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
    var g = new root.THREE.BufferGeometry();
    g.setAttribute('position', new root.THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    w.geometry.dispose(); w.geometry = g;
    return true;
  }
  function attachBoats(view) {
    var b = root.Veneet3D.luoVeneet(view.scene, {}), r0 = view.render, tb = 0;
    view.render = function (st, dt) {
      tb += Math.min(0.2, dt || 0.016);
      if (G.boatsOn && !portGoogle()) b.paivita(tb, { x: st.x, y: st.y });   // Googlen satamatilassa omia veneitä ei piirretä (vaihe 3o)
      return r0.apply(view, arguments);
    };
    if (view.addExtra) view.addExtra(b);
    view.boats = b;
    return b;
  }
  function applyBoatsQuality() {
    if (!G.boats) return;
    var q = BOAT[gfxNow() === 'light' ? 'light' : 'full'], a = G.boats.asetukset;
    a.nakyvyysRaja = q.vis; a.kaukoRaja = q.far; a.poijuRaja = q.buoy;
  }
  function boatsAt(e, n, r) {   // veneet pisteen (e, n) TM35FIN ympäriltä: törmäystarkistus ja tutka
    var b = G.boats; if (!b || !G.boatsOn) return null;
    var o = b.origin(); return b.lahella(e - o.e, n - o.n, r);
  }
  // ---------- ilmakuvan veneet (vaihe 3o) ----------
  // veneet.json (tietoputken vaihe 1d, veneet Maanmittauslaitoksen ortokuvasta) ladataan kerran: paketin aineisto.json mainitsee tiedoston (ei turhaa 404-pyyntöä, kun tiedostoa ei ole),
  // osoiteparametri veneettiedosto ohittaa osoitteen ja venelahde=laituri ohittaa koko tiedoston. Lista annetaan veneet3d.js:lle valmiina paikkoina (asetaPaikat), ja laiturialgoritmi jää
  // varaksi alueille, joita tiedosto ei kata. Palauttaa lupauksen, joka täyttyy tiedoston sisällöllä tai arvolla null.
  function loadBoatFile() {
    if (G.boatFileP) return G.boatFileP;
    var url = qs.get('veneettiedosto');
    if (qs.get('venelahde') === 'laituri') return (G.boatFileP = Promise.resolve(null));
    var addr = url ? Promise.resolve(url) : root.Aineisto.meta().then(function (m) {
      var f = m && m.tiedostot && m.tiedostot.filter(function (t) { return t && t.nimi === 'veneet.json'; })[0];
      return f ? root.Aineisto.getBase() + 'veneet.json' : null;
    }, function () { return null; });
    G.boatFileP = addr.then(function (u) {
      if (!u) return null;
      return fetch(u).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (d) {
        // Tyhjä lista (uuden alueen paketissa ei vielä ole ilmakuvan veneitä) ei ole virhe: veneet sijoittaa laiturialgoritmi
        if ((Array.isArray(d) && !d.length) || (d && Array.isArray(d.veneet) && !d.veneet.length)) { G.boatFile = { url: u, veneita: 0 }; return null; }
        if (!d || !Array.isArray(d.veneet) || !d.veneet.length || (d.koordinaatisto && d.koordinaatisto !== 'EPSG:3067')) { G.boatFile = { virhe: 'tiedoston rakenne ei kelpaa' }; return null; }
        G.boatFile = { url: u, lahde: d.lahde || '', lahdemerkinta: d.lahdemerkinta || '', lisenssi: d.lisenssi || '', veneita: d.veneet.length };
        return d;
      });
    }).catch(function (e) { G.boatFile = { virhe: String(e && e.message || e) }; return null; });
    return G.boatFileP;
  }
  function boatFileAreas(d) {   // tiedoston ilmoittamat tunnistusalueet (satamat[].tunnistusalue_bbox = [e0, n0, e1, n1]): laiturialgoritmi ei sijoita niillä veneitä
    return (d.satamat || []).filter(function (s) { return s && s.tunnistusalue_bbox && s.tunnistusalue_bbox.length === 4; }).map(function (s) { var q = s.tunnistusalue_bbox; return { nimi: s.nimi, e0: q[0], n0: q[1], e1: q[2], n1: q[3] }; });
  }
  function addBoatSource(d) {
    var el = $('srcText'); if (!d || !d.lahdemerkinta || !el) return;
    if (el.textContent.indexOf(d.lahdemerkinta) < 0) el.textContent = (el.textContent ? el.textContent + ' ' : '') + d.lahdemerkinta;
  }
  // Veneiden ja laitureiden piirto Google-kerroksessa (vaihe 3o): veneet 8 % suurempina (googleVeneSkaala), ja asetuksella googleSatama = 'google' satama-alueet ovat omassa vedessä läpinäkyviä
  // (reikäverkko vesimaskissa), omat laiturit ja veneet jätetään piirtämättä, jolloin Googlen oma satama näkyy sellaisenaan. Tutka ja törmäys käyttävät omia veneitä (boatsAt) kummassakin tilassa.
  function googleLayer() { return !!(G.view && G.view.isOverlay && G.view.isOverlay()); }
  function portGoogle() { return G.satama === 'google' && googleLayer(); }
  function applyBoatMode() {
    var v = G.view, b = G.boats, pg = portGoogle();
    if (b) { b.asetaSkaala(googleLayer() ? root.Google3D.SETTINGS.googleVeneSkaala : 1); b.nayta(G.boatsOn && !pg); }
    if (v && v.overlaySettings) v.overlaySettings.hide.laiturit = pg ? 1 : 0;
    if (v && v.wmask && v.wmask.setHoleActive) v.wmask.setHoleActive(pg);
  }
  function applyPortHoles() {
    var b = G.boats, v = G.view; if (!b || !v || !v.wmask || !v.wmask.setHoles) return;
    v.wmask.setHoles(b.satamaAlueet());
  }
  function loadBoats() {
    var b = G.boats; if (!b || G.boatBusy || !G.S) return;
    var token = ++G.boatGen, o = P.getOrigin(), e0 = G.S.x + o.e, n0 = G.S.y + o.n;
    G.boatBusy = token; G.lastBoatLoad = { x: G.S.x, y: G.S.y };
    var ll = P.enToLonLat(e0, n0), tp = P.lonlatToTile(ll.lon, ll.lat, BOAT.z), size = 40075016.686 * Math.cos(ll.lat * RAD) / Math.pow(2, BOAT.z);
    var reach = BOAT.radius + BOAT.margin, k = Math.ceil(reach / size) + 1, jobs = [], ves = [], kuv = [];
    for (var dy = -k; dy <= k; dy++) for (var dx = -k; dx <= k; dx++) {
      var tx = Math.floor(tp.x) + dx, ty = Math.floor(tp.y) + dy;
      if (Math.hypot(Math.max(0, Math.abs(tx + 0.5 - tp.x) - 0.5) * size, Math.max(0, Math.abs(ty + 0.5 - tp.y) - 0.5) * size) > reach) continue;
      (function (x, y) {
        jobs.push(root.Aineisto.layers(BOAT.z, x, y, ['vesieste', 'maastokuvio']).then(function (r) {
          if (!r) return;
          if (r.vesieste) ves.push({ z: BOAT.z, x: x, y: y, layer: r.vesieste });
          if (r.maastokuvio) kuv.push({ z: BOAT.z, x: x, y: y, layer: r.maastokuvio });
        }, function () {}));
      })(tx, ty);
    }
    Promise.all(jobs).then(function () {
      setTimeout(function () {
        if (G.boatBusy === token) G.boatBusy = 0;
        if (token !== G.boatGen || !G.boats) return;
        try {
          var t0 = performance.now(), onVesi = root.Veneet3D.luoVesiTesti(kuv);
          var st = b.asetaLaiturit(ves, P.getOrigin(), { onVesi: onVesi, rajaus: { e: e0, n: n0, sade: BOAT.radius }, kuvio: kuv });
          G.boatStats = { ms: performance.now() - t0, ruutuja: ves.length, ketjuja: st.ketjuja, keskenJaaneita: st.keskenJaaneita, paikkoja: st.paikkoja, veneita: st.veneita, luokittain: st.luokittain, hylatty: st.hylatty, esto: st.esto, ilmakuva: st.ilmakuva };
          applyPortHoles(); applyBoatMode();
        } catch (err) { G.boatStats = { virhe: String(err && err.message || err) }; }
        G.boatInit = true;
      }, 0);
    });
  }
  function startBoats() {
    var b = G.boats; if (!b) return;
    G.boatInit = false; G.boatBusy = 0; G.lastBoatLoad = { x: 1e9, y: 1e9 };
    try { b.asetaLaiturit([], P.getOrigin(), {}); } catch (e) {}
    var token = ++G.boatGen;
    loadBoatFile().then(function (d) {   // ilmakuvan veneet ensin, jotta laiturialgoritmi ohittaa niiden kattamat satamat
      if (token !== G.boatGen || !G.boats) return;
      try { if (d) b.asetaPaikat(d.veneet, P.getOrigin(), { suuntaTosi: d.suunta_viite === 'tosi', alueet: boatFileAreas(d) }); } catch (e) { G.boatFile = { virhe: String(e && e.message || e) }; }
      loadBoats();
    });
  }
  function maybeLoadBoats() {
    if (!G.boats || !G.boatInit) return;
    if (Math.hypot(G.S.x - G.lastBoatLoad.x, G.S.y - G.lastBoatLoad.y) > BOAT.stepM) loadBoats();
  }

  // Asettelut: puhelin (yksi päänäkymä ja pieni ikkuna), puhelimen vaaka-asento (komennot oikealla) ja leveä asettelu (deck):
  // vähintään 1024 px leveä vaaka-asento tai tabletti pystyasennossa (leveys vähintään 700 px). Deckissä ulkonäkymä on ylhäällä
  // koko leveydeltä noin 60 % korkeudesta ja alla rivissä plotteri, tutka ja komentopalsta (tabletilla pystyssä komennot rivin alla).
  function layout() {
    var g = $('game'), vw = root.innerWidth, vh = root.innerHeight;
    var land = vw > vh * 1.1 && vw >= 640;
    var deck = land ? vw >= 1024 : vw >= 700;
    var tp = deck && !land;
    g.classList.toggle('land', land && !deck); g.classList.toggle('deck', deck); g.classList.toggle('tp', tp);
    G.layout.land = land; G.layout.wide = deck; G.layout.tp = tp; G.layout.tri = false;
    fitCmd();
    if (isKoul()) g.style.setProperty('--koulcmd', ($('cmd').offsetHeight || 64) + 'px');   // kouluttajan palsta päättyy Käsky/Nyt-rivin yläpuolelle
    applyPanes();
    sizeViews();
  }
  // Komentopalstan sovitus (27.10.2026, iPad Safari välilehtipalkin kanssa: alin rivi leikkautui): jos napit eivät mahdu palstaan,
  // ensin nopeusrivi yhdeksi riviksi ja palsta 20 px leveämmäksi (cfit1), sitten matalammat napit (cfit2). Vieritys jää viimeiseksi varaksi.
  function fitCmd() {
    var g = $('game'), cm = $('cmd');
    g.classList.remove('cfit1', 'cfit2');
    if (!(G.layout.wide && !G.layout.tp) && !G.layout.land) return;
    var over = function () { return cm.scrollHeight > cm.clientHeight + 1; };
    if (!over()) return;
    g.classList.add('cfit1');
    if (over()) g.classList.add('cfit2');
  }
  // Mittarin tila: aloitusvalinta rajaa vaihtoehdot. Kolme ruutua (both) kelpaa vain, kun leveys riittää.
  function resolveInstr() {
    if (G.disp === 'plot') G.instr = 'plot';
    else if (G.disp === 'radar') G.instr = 'radar';
    else if (G.layout.wide) G.instr = 'both';
    else if (G.instr === 'both') G.instr = 'plot';
    return G.instr;
  }
  function nextInstr() {
    if (G.disp !== 'both') return G.instr;
    if (G.instr === 'plot') return 'radar';
    return 'plot';
  }
  // Plotterin ja tutkan yhteiset näppäimet (, . [ ] + - O): tutka saa ne, kun vain tutka on näkyvissä tai viimeksi käytetty ruutu oli tutka. O on vain tutkan.
  G.keyTarget = 'plot';
  function radarKeyTarget() { return !!G.radar && G.radarShown && (!G.plotShown || G.keyTarget === 'radar'); }
  function updateInstrButtons() {
    var n = nextInstr(), label = n === 'radar' ? 'Tutka' : n === 'both' ? 'Molemmat' : 'Plotteri', show = G.disp === 'both';
    var ib = $('instrBtn'); ib.hidden = !show || G.layout.wide; if (ib.textContent !== label) ib.textContent = label; ib.setAttribute('aria-label', 'Näytä ' + label.toLowerCase());
  }
  function applyPanes() {
    var st = resolveInstr(), wide = G.layout.wide;
    var pp = $('paneP'), pr = $('paneR'), p3 = $('pane3d'), sw = $('swapBtn');
    var showP = st !== 'radar', showR = st !== 'plot';
    $('game').classList.toggle('r2', wide && st === 'both');
    pp.hidden = !showP; pr.hidden = !showR;
    var ip = showR && !showP ? pr : pp;               // yhden mittarin tilassa mittarin ruutu
    var instrMain = G.main === 'plot';                // mittari (plotteri tai tutka) päänäkymänä
    [pp, pr].forEach(function (pane) {
      var mine = wide || pane === ip;
      pane.classList.toggle('main', !wide && mine && instrMain); pane.classList.toggle('small', !wide && mine && !instrMain);
      pane.style.zIndex = wide || (mine && instrMain) ? 1 : 30;
    });
    p3.classList.toggle('main', !wide && !instrMain); p3.classList.toggle('small', !wide && instrMain);
    p3.style.zIndex = wide || !instrMain ? 1 : 30;
    // vaaka-asennon puhelimessa tutkan napit ovat oikeassa reunassa, joten pieni 3D-ikkuna siirretään vasempaan alakulmaan
    p3.classList.toggle('bl', !wide && instrMain && ip === pr && G.layout.land);
    // vaihtopainike peittää pienen ikkunan
    sw.hidden = wide;
    if (!wide) {
      var small = instrMain ? p3 : ip, r = small.getBoundingClientRect(), s = $('stage').getBoundingClientRect();
      sw.style.left = (r.left - s.left) + 'px'; sw.style.top = (r.top - s.top) + 'px'; sw.style.width = r.width + 'px'; sw.style.height = r.height + 'px';
    }
    // tutkan kuva täyttää ruudun, napit ovat sen päällä
    var radarSmall = showR && !wide && !instrMain;
    G.plotShown = showP; G.radarShown = showR; G.radarMain = showR && !radarSmall;
    updateInstrButtons();
    updateRadarReserve();
    $('gazeBtn').hidden = !(wide || !instrMain) || Math.abs(G.view ? G.view.getGaze() : 0) < 1;
    syncG3Small();
    if (G.view && G.view.isBino() && !(wide || !instrMain)) setBino(false);   // kiikari vain, kun 3D on päänäkymä
    // Päällekkäisyydet (28.10.2026): 3D:n oikean reunan katsenappi pikkukuvan alle, jos pikkukuva peittäisi sen (puhelin vaaka-asennossa)
    var gr = $('gazeR'); gr.style.top = ''; gr.style.transform = '';
    if (!wide && !instrMain) {
      var sr = ip.getBoundingClientRect(), pr3 = p3.getBoundingClientRect(), gb = gr.getBoundingClientRect();
      if (gb.width && gb.top < sr.bottom && gb.bottom > sr.top && gb.right > sr.left) { gr.style.top = Math.round(sr.bottom - pr3.top + 8) + 'px'; gr.style.transform = 'none'; }
    }
    fitG3Badge();
  }
  // pieni 3D-ikkuna peittää osan tutkan kuvasta: tutka siirtää peittyvät lukemat ikkunan viereen
  function updateRadarReserve() {
    if (!G.radar) return;
    var p3 = $('pane3d'), cv = $('radar'), v = null;
    if (!G.layout.wide && p3.classList.contains('small') && G.radarShown) {
      var a = p3.getBoundingClientRect(), c = cv.getBoundingClientRect();
      v = { l: a.left - c.left, t: a.top - c.top, r: a.right - c.left, b: a.bottom - c.top };
    }
    G.radar.asetaVaraus(v);
  }
  function sizeViews() {
    if (!G.view) return;
    setTimeout(updateRadarReserve, 0);
    var p3 = $('pane3d'), r = p3.getBoundingClientRect();
    if (r.width > 4 && r.height > 4) G.view.setSize(Math.round(r.width), Math.round(r.height), !G.layout.wide && $('pane3d').classList.contains('small'));
    if (G.plotShown) { G.pl.resize(); if (G.trail) G.pl.setTrail(G.trail); }
    if (G.view.isBino()) drawBinoMask();
    G.lastPlotT = 0;
  }
  function swapViews() {
    if (G.layout.wide) return;
    G.main = G.main === 'plot' ? '3d' : 'plot';
    applyPanes(); sizeViews();
  }
  // Mittarin vaihto: plotteri, tutka ja (leveällä näytöllä) molemmat
  function cycleInstr() {
    if (G.disp !== 'both') return;
    G.instr = nextInstr();
    applyPanes(); sizeViews();
  }

  // ---------- peli: aloitus ----------
  function startClockMs() {
    if (isFollower() && G.crewClock) return G.crewClock;   // miehistötila: ruorimiehen kellonaika
    if (qs.get('t')) return Date.parse(qs.get('t'));
    if (G.clockMode === 'real') return Date.now();
    return customClockMs();
  }
  function setLoad(p, text) { $('loadBar').style.width = Math.round(p * 100) + '%'; if (text) $('loadText').textContent = text; }

  // Reitin lyhyt tunniste URL-parametrista: h1, free, rk1 (Reittikartan ensimmäinen reitti) tai reitin oma tunniste
  function exFromParam(v) {
    if (!v) return null;
    if (v === 'h1') return ALUE.harjoitus ? 'h1' : null;
    if (v === 'free') return v;
    var m = /^rk(\d+)$/.exec(v);
    if (m && G.stored[Number(m[1]) - 1]) return G.stored[Number(m[1]) - 1].id;
    var id = v.indexOf('rk:') === 0 ? v : 'rk:' + v;
    return G.stored.some(function (x) { return x.id === id; }) ? id : null;
  }
  // Lähtönopeus: kaikki ajot alkavat levosta lähtöpisteessä (28.10.2026, myös Reittikartan reitit). Vain testien auto-parametri antaa lähtönopeuden.
  function startSpeedKn(ex) {
    var auto = Number(qs.get('auto')) > 0 ? Number(qs.get('auto')) : 0;
    if (!ex || ex.builtin) return ex ? 0 : auto;
    return auto;
  }
  function startRun() {
    refreshStored();
    G.ex = exFromParam(qs.get('harjoitus')) || G.ex;
    // miehistötila: ruorimies näkee ruorimiehen silmäpisteestä ja molemmat mittarit (navigoijan valinnan mukaan), navigoija navigoijan paikalta
    if (isHelm()) { G.eye = 'helm'; G.disp = 'both'; G.crew.runId = Math.random().toString(36).slice(2, 8); }
    if (isFollower()) { G.eye = 'nav'; G.crew.recT = -1e9; G.crew.snap = G.crew.prev = null; }
    if (isKoul()) G.disp = 'both';   // kouluttaja näkee navigoijan plotterin ja tutkan sekä 3D-näkymän navigoijan paikalta
    crewGameClass();
    if (qs.get('suunta')) G.dir = qs.get('suunta') === 'kaanteinen' ? 'rev' : 'fwd';
    if (qs.get('nopeus')) G.targetKn = Number(qs.get('nopeus'));
    $('start').hidden = true; $('debrief').hidden = true; $('game').hidden = false; $('loading').hidden = false;
    G.mode = 'loading'; G.ready = false; G.frozen = false; G.ground = null; G.finishedAt = null;
    if (G.paused) { G.paused = false; $('pauseIco').innerHTML = '<path d="M7 5v14M17 5v14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'; }
    $('groundBanner').hidden = true;
    ensureViews();
    if (G.ext === 'google') setExtView(false);
    var ex = currentEx();
    G.route = ex ? H.buildRoute(ex) : null;
    // maailmakoordinaatiston origo: harjoituksessa reitin keskipiste, vapaassa ajossa alueen lähtöpaikka (alue.js: Näsijärvellä Mustalahti, Pyhäjärvellä Laukontori)
    var lahto = AL.lahto(P);
    if (G.route) {
      var es = G.route.pts.map(function (p) { return p.e; }), ns = G.route.pts.map(function (p) { return p.n; });
      G.origin.e = Math.round((Math.min.apply(null, es) + Math.max.apply(null, es)) / 2); G.origin.n = Math.round((Math.min.apply(null, ns) + Math.max.apply(null, ns)) / 2);
    } else { G.origin.e = lahto.e; G.origin.n = lahto.n; }
    P.setOrigin(G.origin.e, G.origin.n);
    root.Merkit.clear(); root.Pohja.clear(); root.Tormays.clear();
    root.Tormays.setBridgeSource(function () { return G.bridges ? G.bridges.spans() : null; });
    root.Tormays.setBoatSource(boatsAt);   // veneet esteinä (vaihe 3l)
    G.collision = null; G.lastTouch = null; G.collMs = { n: 0, sum: 0, max: 0 }; G.lastTorE = G.lastTorN = 1e9; $('groundGo').hidden = true; $('groundTitle').textContent = 'Pohjakosketus';
    var st = G.route ? { e: G.route.pts[0].e, n: G.route.pts[0].n, brg: G.route.legs[0].brg } : { e: lahto.e, n: lahto.n, brg: lahto.suunta };
    var w0 = P.enToWorld(st.e, st.n), ll = P.worldToLonLat(w0.x, w0.y), conv = P.convergenceDeg(ll.lon, ll.lat);
    G.S = L.create({ x: w0.x, y: w0.y, hdg: st.brg, conv: conv, clockMs: startClockMs() });
    G.S.speedFactor = 1; G.speedIdx = 0; $('speedBtn').textContent = '1×';
    if (qs.get('ff')) { var ff = Number(qs.get('ff')); G.S.speedFactor = ff; G.speedIdx = Math.max(0, G.speedSteps.indexOf(ff)); $('speedBtn').textContent = ff + '×'; }
    var sk = startSpeedKn(ex);
    if (sk > 0) H.settleSpeed(G.S, sk);
    G.rec = H.createRecorder(G.route, G.origin);       // reitti on valinnainen: vapaassa ajossa tallenne ja purku toimivat ilman reittiä
    G.rec.t0 = 0;
    G.auto = qs.get('auto') ? H.createAuto(G.route, Number(qs.get('auto')), G.origin) : null;
    G.plotterOn = true; $('plotOff').hidden = true; G.trail = []; G.acc = 0; G.lastVis = -1e9; G.lastConvT = -1e9; G.lastPohjaT = 0;
    G.view.setWeather(G.weather, G.moon); G.view.setSimTime(G.S.clockMs);
    L.setWind(G.S, G.windFrom, G.windSpeed); G.view.setWind(G.windFrom, G.windSpeed); G.S.weather = G.weather;
    G.meri = root.Aallot ? root.Aallot.createMeri() : null;
    G.nightG3 = false; G.nightOff = false;
    G.night.lastT = -1e9; G.night.dusk = null; G.night.plotNight = null; G.spotSel = null; if (G.valot) { ['helm', 'nav'].forEach(function (id) { G.valot.asetaHeitin(id, false); G.valot.asetaSuunta(id, 0); }); spotUi(); }
    G.view.setEyeRole(G.eye);   // silmäpiste roolin mukaan käytössä olevan veneen istuimelta (nakyma.js)
    G.view.setGaze(0); if (G.view.isBino()) { G.view.setBinoculars(false); binoUi(false); }
    $('exName').textContent = G.route ? G.route.nimi + (G.route.kuvaus ? ': ' + G.route.kuvaus : '') + (G.route.reverse ? ' (käänteinen)' : '') : 'Vapaa ajo, ' + lahto.nimi;
    setPlotterRoute(G.pl, G.route);
    G.pl.setTrail([]); G.pl.clearExtra();
    G.pl.setRangeNm(1); G.pl.recenter();      // ajo alkaa aina seurannassa ja 1 mpk korkeudella, zoomia ja seurantaa ei tallenneta
    G.main = 'plot'; G.instr = G.disp === 'radar' ? 'radar' : 'plot'; layout();
    G.pl.setHeadUp(!G.northUp); G.pl.setRasterVisible(G.raster); G.view.setHfov(G.fovDeg);
    updateMenuLabels();
    setupRadar();
    G.hairio = { ilm: {} }; G.hairioT = 0; applyFaults(); koulPanelUi();   // kouluttajan häiriöt alkavat jokaisessa ajossa pois päältä
    // kokonaiskuormitus: maamerkit, turvalaitteet, maasto
    // maasto rakennetaan vasta, kun maamerkit ja turvalaitteet on luettu (latvuskerros jätetään majakoiden ja maamerkkien ympäriltä pois)
    G.view.terrain.setGate(true);
    var gateN = 2; function gateDone() { if (--gateN === 0) G.view.terrain.setGate(false); }
    root.Aineisto.maamerkit().then(function (d) { G.view.landmarks.build(d); G.view.terrain.setFlatten(G.view.landmarks.flatten()); G.loadedLandmarks = true; gateDone(); }, gateDone);
    root.Merkit.load(G.S.x, G.S.y, 2200).then(function () { G.view.aids.sync(G.S.x, G.S.y, true); G.pl.syncAids(G.S.x, G.S.y, true); G.lastMerkitLoad = { x: G.S.x, y: G.S.y }; gateDone(); }, gateDone);
    root.Pohja.preload(G.S.x, G.S.y, 900);
    root.Tormays.preload(G.S.x, G.S.y, root.Tormays.RADIUS);
    G.view.rebase(); G.pl.rebase();
    startBoats();
    G.t0load = performance.now(); G.lastT = performance.now();
    if (isHelm()) crewSendStart();
    requestAnimationFrame(loop);
  }

  // Reitti plotterille Reittikartan tapaan: reittiviiva ja -pisteet, legin tosisuunta ja matka sekä käännösmerkit (Reittikartan asetusten mukaan)
  function setPlotterRoute(pl, rt) {
    if (!rt) { pl.setRoute([], [], {}); return; }
    var wp = rt.pts.map(function (p) { return P.enToWorld(p.e, p.n); }), legs = [];
    for (var i = 0; i < rt.pts.length - 1; i++) {
      var a = rt.pts[i], b = rt.pts[i + 1], brg, dist;
      if (root.Geo) {
        var la = P.enToLonLat(a.e, a.n), lb = P.enToLonLat(b.e, b.n), rh = root.Geo.rhumb({ lat: la.lat, lng: la.lon }, { lat: lb.lat, lng: lb.lon });
        brg = rh.brg; dist = rh.dist;
      } else { brg = P.gridToTrue(rt.legs[i].brg, wp[i].x, wp[i].y); dist = rt.legs[i].len; }
      legs.push({ a: wp[i], b: wp[i + 1], brg: brg, dist: dist });
    }
    // Sivuutusetäisyys: kohteen kohtisuora etäisyys legin linjasta (sama kuin Reittikartassa), käännösetäisyys: reittipisteen etäisyys kohteesta
    var passes = G.showRk.passes === false ? [] : (rt.passes || []).filter(function (p) { return rt.pts[p.leg + 1]; }).map(function (p) {
      var a = rt.pts[p.leg], b = rt.pts[p.leg + 1], dx = b.e - a.e, dy = b.n - a.n, L2 = dx * dx + dy * dy || 1;
      var t = ((p.tgt.e - a.e) * dx + (p.tgt.n - a.n) * dy) / L2, fe = a.e + t * dx, fn = a.n + t * dy;
      return { foot: P.enToWorld(fe, fn), tgt: P.enToWorld(p.tgt.e, p.tgt.n), lab: P.enToWorld(p.lab.e, p.lab.n), dist: Math.hypot(p.tgt.e - fe, p.tgt.n - fn) };
    });
    var rkTurns = G.showRk.passes === false ? [] : (rt.rkTurns || []).filter(function (t) { return rt.pts[t.wp]; }).map(function (t) {
      var w = rt.pts[t.wp]; return { wp: P.enToWorld(w.e, w.n), tgt: P.enToWorld(t.tgt.e, t.tgt.n), dist: Math.hypot(t.tgt.e - w.e, t.tgt.n - w.n) };
    });
    pl.setRoute(wp, rt.turns.map(function (t) { return P.enToWorld(t.e, t.n); }), { legs: legs, legBrg: G.showRk.legBrg, turnTicks: G.showRk.turnTicks, approved: rt.status !== 'draft', passes: passes, rkTurns: rkTurns,
      notes: (rt.notes || []).filter(function (q) { return rt.pts[q.leg + 1]; }).map(function (q) { return { leg: q.leg, at: P.enToWorld(q.e, q.n) }; }) });
  }

  // ---------- tutka ----------
  // Tutka saa oman sijaintinsa, tosisuuntansa, nopeutensa ja aikansa samasta tilasta (G.S) kuin plotteri ja käyttää jaettua Aineisto-moduulia.
  // Aika on simulaatioaika ja kuluva 0,1 s:n askel mukana, jolloin pyyhkäisy etenee tasaisesti, pysähtyy tauolla ja kulkee nopeutetussa ajossa mukana.
  function feedRadar() {
    var S = G.S, w = P.worldToEN(S.x, S.y);
    G.radar.paivita({ e: w.e, n: w.n, suunta: L.trueHdg(S), nopeusMs: L.sog(S), aika: S.clockMs + G.acc * 1000 });
  }
  function setupRadar() {
    if (G.radar) { try { G.radar.tuhoa(); } catch (e) {} G.radar = null; }
    G.radarOn = true; $('radarOff').hidden = true; G.radarSec = 0; G.radarMainSec = 0; G.lastRadarT = 0; G.radarReady = true;
    if (G.rec) G.rec.radar = [{ t: 0, on: true }];
    if (G.disp === 'plot') { G.radarOpt = null; return; }
    G.radarOpt = { aineisto: root.Aineisto, alue: 1.5, suuntaYlos: true, ui: true, eblVrm: true, kuvavali: 50, viritys: G.radarTune,
      ulkoisetNapit: [$('rOffBtn')], onViritys: setRadarTune, veneet: boatsAt, onKirjaus: function (kind, value) { onEV('tutka' + kind, value); } };
    G.radar = root.Tutka.luoTutka($('radar'), G.radarOpt);
    root.__radar = G.radar;
    applyPanes();
    G.radarReady = false;
    feedRadar();
    G.radar.valmis().then(function () { G.radarReady = true; });
  }
  // Tutkan viritys (hyvä tai huono): valikon valinta, vaihto kirjataan komentolokiin kuten muut tutkan muutokset (1 = hyvä, 0 = huono)
  function setRadarTune(v) {
    if (G.radarTune === v) return;
    G.radarTune = v; savePrefs();
    if (G.radar) G.radar.asetaViritys(v);
    if (G.S && G.mode === 'run') logCustom('tutkaviritys', v === 'hyva' ? 1 : 0);
    updateMenuLabels();
  }
  function setRadar(on) {
    if (G.radarOn === on) return;
    G.radarOn = on; $('radarOff').hidden = on;
    if (G.radar) { applyFaults(); if (on && G.S) feedRadar(); }
    if (G.S) { logCustom('tutka', on ? 1 : 0); if (G.rec) G.rec.radar.push({ t: G.S.t, on: on }); }
  }

  // COG: simulaattorissa ei ole sortoa, joten COG = HDG. Piirretään silti erikseen (vaiheen 4 tuuli erottaa ne).
  function cogOf(S) { return L.cogGrid(S); }   // kulku (COG): perä edellä liikuttaessa 180° keulasuunnasta
  function onEV(kind, value) {
    if (!(G.S && G.mode === 'run')) return;
    var last = null, lg = G.S.cmdLog; for (var i = lg.length - 1; i >= 0; i--) if (lg[i].kind === kind) { last = lg[i]; break; }
    if (kind === 'evpiste') { if (last && lg[lg.length - 1] === last && last.value.ebl === value.ebl && last.value.vrm === value.vrm) return; }   // veto tai napautus: EBL ja VRM yhtenä rivinä
    else if (last && Math.abs(last.value - value) < 0.005) return;   // sama arvo kuin edellinen kirjaus (esim. EBL palautuu nipistyksen alussa)
    logCustom(kind, value);
  }

  // ---------- komennot ----------
  function logCustom(kind, value) {
    var S = G.S; S.cmdLog.push({ t: S.t, clockMs: S.clockMs, kind: kind, value: value, x: S.x, y: S.y, hdg: S.hdg, hdgTrue: L.trueHdg(S), v: S.v });
  }
  function canCmd() { return G.mode === 'run' && !G.frozen && !isFollower(); }   // miehistötilassa komennot ovat ruorimiehellä
  function cmdHeading(dir, long) {
    if (!canCmd()) return;
    if (G.S.orderSpeedKn < 0) L.stepSternOrder(G.S, dir);   // peruutuksessa käsky annetaan perän suuntana: Perä vasen (dir -1) tai Perä oikea (dir +1)
    else L.stepHeadingOrder(G.S, dir, long);
    updateUi();   // käskymerkki ja käskyteksti päivittyvät heti
  }   // käskymerkki ja käskyteksti päivittyvät heti
  function cmdSpeed(kn) { if (!canCmd()) return; L.orderSpeed(G.S, kn); }
  function bindHold(btn, dir) {
    var timer = null, longDone = false, repeat = null;
    function down(ev) {
      ev.preventDefault(); if (btn.setPointerCapture && ev.pointerId != null) { try { btn.setPointerCapture(ev.pointerId); } catch (e) {} }
      btn.classList.add('press'); longDone = false;
      timer = setTimeout(function () {
        longDone = true; cmdHeading(dir, true);
        repeat = setInterval(function () { cmdHeading(dir, true); }, 450);
      }, 450);
    }
    function up(ev) {
      if (timer === null && repeat === null && !btn.classList.contains('press')) return;
      clearTimeout(timer); timer = null; clearInterval(repeat); repeat = null;
      var wasPress = btn.classList.contains('press'); btn.classList.remove('press');
      if (wasPress && !longDone && ev.type !== 'pointercancel') cmdHeading(dir, false);
    }
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    // pelkkä klikki (näppäimistö, apuväline) toimii myös, jos pointer-tapahtumia ei tullut
    btn.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); } });
  }
  function toggleGentle() {
    if (!canCmd()) return;
    if (G.S.orderSpeedKn < 0) { L.orderStraight(G.S); updateUi(); return; }   // peruutuksessa sama nappi on Suoraan
    L.toggleGentle(G.S);
  }
  function crash() { if (!canCmd()) return; L.crashStop(G.S); }
  // Jetit vapaalle tai kytketyksi (30.10.2026): vapaalla alus ajelehtii, kytkettynä nopeudella 0 ruorimies pitää sen paikallaan
  // (yhden vesisuihkun veneessä vain pituussuunnassa ja keulan suunnassa: sivuttaisvoimaa ei ole, ks. liike.js holdMaxFyN)
  function freeOrdered(S) { for (var i = S.cmdLog.length - 1; i >= 0; i--) { var k = S.cmdLog[i].kind; if (k === 'vapaa') return true; if (k === 'kytke' || k === 'speed' || k === 'heading' || k === 'stern' || k === 'straight' || k === 'crash') return false; } return false; }
  function toggleFree() { if (!canCmd()) return; L.setFree(G.S, !freeOrdered(G.S)); }
  function setPlotter(on) {
    if (G.plotterOn === on) return; G.plotterOn = on; $('plotOff').hidden = on;
    if (G.S) { logCustom('plotter', on ? 1 : 0); if (G.rec) G.rec.plotter.push({ t: G.S.t, on: on }); }
    if (on) G.lastPlotT = 0;
  }
  function setSpeedFactor(idx) {
    G.speedIdx = idx; var f = G.speedSteps[idx]; $('speedBtn').textContent = f + '×';
    if (G.S && !G.paused) G.S.speedFactor = f;
  }
  function togglePause() {
    G.paused = !G.paused;
    if (G.S) G.S.speedFactor = G.paused ? 0 : G.speedSteps[G.speedIdx];
    $('pauseIco').innerHTML = G.paused ? '<path d="M7 4l12 8-12 8z" fill="currentColor"/>' : '<path d="M7 5v14M17 5v14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>';
    $('pauseBtn').setAttribute('aria-pressed', G.paused ? 'true' : 'false');
    toast(G.paused ? 'Tauko' : 'Jatkuu', 900);
    if (G.S && G.mode === 'run' && !isFollower()) logCustom('tauko', G.paused ? 1 : 0);   // purun lokiin (testiraportti 2.11.2026)
  }
  function bindControls() {
    bindHold($('bLeft'), -1); bindHold($('bRight'), 1);
    $('bGentle').addEventListener('click', toggleGentle);
    $('bSlower').addEventListener('click', function () { if (canCmd()) L.stepSpeedOrder(G.S, -1); });
    $('bFaster').addEventListener('click', function () { if (canCmd()) L.stepSpeedOrder(G.S, 1); });
    Array.prototype.forEach.call(doc.querySelectorAll('.cb.sp'), function (b) { b.addEventListener('click', function () { cmdSpeed(Number(b.getAttribute('data-kn'))); }); });
    $('bReverse').addEventListener('click', function () { if (canCmd()) L.orderReverse(G.S, 2); });
    $('bReverse4').addEventListener('click', function () { if (canCmd()) L.orderReverse(G.S, 4); });
    $('groundGo').addEventListener('click', resumeAfterCollision);
    $('bStop').addEventListener('click', function () { cmdSpeed(0); });
    $('bFree').addEventListener('click', toggleFree);
    $('bCrash').addEventListener('click', crash);
    $('speedBtn').addEventListener('click', function () { setSpeedFactor((G.speedIdx + 1) % G.speedSteps.length); });
    $('pauseBtn').addEventListener('click', togglePause);
    $('swapBtn').addEventListener('click', swapViews);
    $('mPlotOff').addEventListener('click', function () { $('menu').hidden = true; setPlotter(false); });
    $('plotOnBtn').addEventListener('click', function () { setPlotter(true); });
    $('rOffBtn').addEventListener('click', function () { setRadar(false); });
    $('radarOnBtn').addEventListener('click', function () { setRadar(true); });
    $('instrBtn').addEventListener('click', cycleInstr);
    $('gazeBtn').addEventListener('click', function () { G.view.setGaze(0); G.view.setBinoPitch(0); });
    $('binoBtn').addEventListener('click', function () { setBino(!G.view.isBino()); });
    $('spotBtn').addEventListener('click', function () { toggleSpot(G.crew.role === 'solo' ? 'nav' : spotOwn()); });
    $('spot2Btn').addEventListener('click', function () { toggleSpot('helm'); });
    $('spotAim').addEventListener('input', function () { aimSpot(Number($('spotAim').value)); });
    $('menuBtn').addEventListener('click', function () { $('menu').hidden = false; });
    $('mClose').addEventListener('click', function () { $('menu').hidden = true; });
    $('mAbort').addEventListener('click', function () { $('menu').hidden = true; endRun('aborted'); });
    $('mSeat').addEventListener('click', function () { G.seated = !G.seated; G.view.setSeat(G.seated); toast(G.seated ? 'Istuen' : 'Seisten', 1000); });
    $('mEye').addEventListener('click', function () {
      G.eye = G.eye === 'nav' ? 'helm' : 'nav'; G.view.setEyeRole(G.eye);
      $('mEye').textContent = 'Silmäpiste: ' + (G.eye === 'nav' ? 'navigoija' : 'ruorimies'); spotUi();
    });
    $('mHelp').addEventListener('click', function () { $('helpText').hidden = !$('helpText').hidden; });
    $('groundBtn').addEventListener('click', function () { endRun(G.collision ? 'collision' : 'ground'); });
    $('dbAgain').addEventListener('click', function () {
      if (isFollower()) { $('debrief').hidden = true; $('game').hidden = true; $('start').hidden = false; G.mode = 'start'; crewStatus('Odotetaan, että ruorimies aloittaa uuden ajon.'); crewHello(); return; }
      $('debrief').hidden = true; startRun();
    });
    $('dbStart').addEventListener('click', function () { $('debrief').hidden = true; $('game').hidden = true; $('start').hidden = false; G.mode = 'start'; if (isFollower()) crewHello(); });
    // katseen kääntö vetämällä 3D-näkymässä (hiiri ja yksi sormi). Kosketuksen lyhyt napautus palauttaa katseen eteen, hiirellä tuplaklikkaus.
    var v3 = $('v3'), drag = null;
    function gazeActive() { return G.layout.wide || G.main === '3d'; }
    v3.addEventListener('pointerdown', function (e) {
      if (!gazeActive()) return;
      drag = { x: e.clientX, y: e.clientY, g: G.view.getGaze(), p: G.view.getBinoPitch(), id: e.pointerId, t: performance.now(), moved: false, type: e.pointerType };
      try { v3.setPointerCapture(e.pointerId); } catch (x) {}
    });
    v3.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x; if (Math.abs(dx) > 8 || Math.abs(e.clientY - drag.y) > 8) drag.moved = true;
      if (drag.moved) {
        var sens = G.view.gazeSens();   // kiikarissa herkkyys on jaettu suurennuksella, ja pystyveto nostaa ja laskee katsetta
        G.view.setGaze(drag.g - dx * 0.25 * sens);
        if (G.view.isBino()) G.view.setBinoPitch(drag.p + (e.clientY - drag.y) * 0.25 * sens);
      }
    });
    function dragEnd(e) {
      var d = drag; drag = null; if (!d || e.type === 'pointercancel') return;
      var now = performance.now();
      if (!d.moved && now - d.t < 450 && G.view.isBino()) {   // kiikarissa napautus keskelle poistaa kiikarin
        var rc = v3.getBoundingClientRect();
        if (Math.abs(e.clientX - (rc.left + rc.width / 2)) < rc.width * 0.25 && Math.abs(e.clientY - (rc.top + rc.height / 2)) < rc.height * 0.35) setBino(false);
      } else if (!d.moved && now - d.t < 450) {
        if (d.type !== 'mouse') G.view.setGaze(0);
        else { if (now - G.lastTapT < 400) G.view.setGaze(0); G.lastTapT = now; }
      }
    }
    v3.addEventListener('pointerup', dragEnd); v3.addEventListener('pointercancel', dragEnd);
    $('vecBtn').addEventListener('click', function () { setTimeout(function () { G.vecIdx = G.pl.getVecIdx(); savePrefs(); }, 0); });
    $('gazeL').addEventListener('click', function () { G.view.setGaze(-60); });
    $('gazeR').addEventListener('click', function () { G.view.setGaze(60); });
    $('mOrient').addEventListener('click', function () { G.northUp = !G.northUp; G.pl.setHeadUp(!G.northUp); updateMenuLabels(); savePrefs(); });
    $('mTune').addEventListener('click', function () { setRadarTune(G.radarTune === 'huono' ? 'hyva' : 'huono'); });
    $('mView').addEventListener('click', function () { $('menu').hidden = true; var ok = setExtView(G.ext !== 'google'); if (ok && G.ext === 'google' && G.night.dusk) G.nightG3 = true; if (ok) { G.scene = G.ext === 'google' ? 'google' : 'own'; try { localStorage.setItem('sim.maisema', G.scene); } catch (e) {} } });
    $('mVis').addEventListener('click', function () {
      var lv = root.Google3D.SETTINGS.fogLevelsKm, i = lv.indexOf(G.fogKm);
      userFog(lv[(i + 1) % lv.length]);
    });
    $('mPort').addEventListener('click', function () {
      G.satama = G.satama === 'google' ? 'oma' : 'google'; G.satamaValittu = true; applyBoatMode(); updateMenuLabels(); savePrefs();
      if (G.S && G.mode === 'run') logCustom('googlesatama', G.satama === 'google' ? 1 : 0);
    });
    $('g3dBack').addEventListener('click', function () { setExtView(false); G.scene = 'own'; try { localStorage.setItem('sim.maisema', 'own'); } catch (e) {} });
    $('g3dInfoClose').addEventListener('click', function () { $('g3dInfo').hidden = true; });
    $('g3dNoteX').addEventListener('click', function () { $('g3dNote').hidden = true; });
    $('g3dGo').addEventListener('click', function () {
      if (setExtView(true)) { if (G.night.dusk) G.nightG3 = true; G.scene = 'google'; try { localStorage.setItem('sim.maisema', 'google'); } catch (e) {} }
    });
    // Koko näyttö (27.10.2026): Fullscreen API, kun selain tukee sitä (tietokone, Android, iPad). iPhonessa ohje kotivalikkoon lisäämisestä.
    (function () {
      var de = document.documentElement, req = de.requestFullscreen || de.webkitRequestFullscreen, can = !!req;
      var standalone = (root.matchMedia && root.matchMedia('(display-mode: standalone)').matches) || root.navigator.standalone;
      if (!can || standalone) { $('mFull').hidden = !!standalone; if (!can && !standalone) { $('mFull').hidden = true; $('fullHint').hidden = false; } }
      function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
      function label() { $('mFull').textContent = isFull() ? 'Poistu koko näytöstä' : 'Koko näyttö'; }
      $('mFull').addEventListener('click', function () {
        $('menu').hidden = true;
        try {
          if (isFull()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
          else { var r = req.call(de); if (r && r.catch) r.catch(function () { toast('Koko näyttö ei onnistunut tässä selaimessa', 2000); }); }
        } catch (e) { toast('Koko näyttö ei onnistunut tässä selaimessa', 2000); }
      });
      document.addEventListener('fullscreenchange', function () { label(); setTimeout(function () { applyPanes(); sizeViews(); }, 120); });
      document.addEventListener('webkitfullscreenchange', function () { label(); setTimeout(function () { applyPanes(); sizeViews(); }, 120); });
    })();
    $('mGfx').addEventListener('click', function () { G.gfx = gfxNow() === 'full' ? 'light' : 'full'; G.view.setQuality(G.gfx); applyBoatsQuality(); updateMenuLabels(); savePrefs(); });
    $('mRaster').addEventListener('click', function () { G.raster = !G.raster; G.pl.setRasterVisible(G.raster); updateMenuLabels(); savePrefs(); });
    $('mFov').addEventListener('click', function () {
      var opts = [70, 80, 90, 100, 110], i = opts.indexOf(G.fovDeg); G.fovDeg = opts[(i + 1) % opts.length]; G.view.setHfov(G.fovDeg); updateMenuLabels(); savePrefs();
    });
    // viimeksi käytetty mittari (plotteri tai tutka) saa yhteiset näppäimet
    doc.addEventListener('pointerdown', function (e) { var t = e.target; if (t && t.closest) { if (t.closest('#paneR')) G.keyTarget = 'radar'; else if (t.closest('#paneP')) G.keyTarget = 'plot'; } }, true);
    // näppäimistö
    doc.addEventListener('keydown', function (e) {
      if (G.mode !== 'run' || e.target.tagName === 'INPUT') return;
      var k = e.key, handled = true;
      if ((k === 't' || k === 'T') && G.crew.role !== 'solo') { e.preventDefault(); if (!e.repeat) vhf(true); return; }   // radiolähetys (VHF), pidä pohjassa
      // miehistötila: ruorimiehen mittarit peilaavat navigoijaa (ei säätöjä), navigoijalla ei ole komentoja, taukoa eikä aikakerrointa
      if (isHelm() && (k.length === 1 && ',.[]+=-_mMcCvVrRoO'.indexOf(k) >= 0 || k === 'Escape' || k === 'Delete' || k === 'Backspace')) return;
      if (isFollower() && (/^Arrow/.test(k) || k.length === 1 && ' lLpP1250'.indexOf(k) >= 0)) return;
      if (isKoul() && (k.length === 1 && ',.[]+=-_mMcCvVoOsShHjJkK'.indexOf(k) >= 0 || k === 'Escape' || k === 'Delete' || k === 'Backspace')) return;   // kouluttajan mittarit peilaavat navigoijaa
      var radarKeys = ',.[]+=-_oO'.indexOf(k) >= 0 && k.length === 1;
      if (radarKeys && G.radar && (e.target.id === 'radar' || radarKeyTarget() || ((k === 'o' || k === 'O') && G.radarShown))) { if (e.target.id !== 'radar') { if (G.radar.nappain(k, e.shiftKey)) e.preventDefault(); } return; }   // tutkan ruutu on aktiivinen: tutka käsittelee näppäimen (kohdistettuna tutkalla se on jo käsitellyt sen itse)
      if (k === 'ArrowLeft') cmdHeading(-1, e.shiftKey);
      else if (k === 'ArrowRight') cmdHeading(1, e.shiftKey);
      else if (k === 'ArrowUp') { if (canCmd()) L.stepSpeedOrder(G.S, 1); }
      else if (k === 'ArrowDown') { if (canCmd()) L.stepSpeedOrder(G.S, -1); }
      else if (k === ' ') crash();
      else if (k === 'l' || k === 'L') toggleGentle();
      else if (k === 'n' || k === 'N') toggleFree();
      else if (k === 'b' || k === 'B') setBino(!G.view.isBino());
      else if (k === 'h' || k === 'H') toggleSpot(e.shiftKey && G.crew.role === 'solo' ? (spotSel() === 'helm' ? 'nav' : 'helm') : spotSel());
      else if ((k === 'j' || k === 'J' || k === 'k' || k === 'K') && G.valot && G.valot.heitin(spotSel()).on) aimSpot(G.valot.heitin(spotSel()).kulma + ((k === 'j' || k === 'J') ? -1 : 1) * (e.shiftKey ? 30 : 10));
      else if (k === 'q' || k === 'Q') { if (!e.repeat) G.gazeT = performance.now(); G.gazeKey = -1; }
      else if (k === 'e' || k === 'E') { if (!e.repeat) G.gazeT = performance.now(); G.gazeKey = 1; }
      else if (k === ',') G.pl.stepEBL(e.shiftKey ? -10 : -1);
      else if (k === '.') G.pl.stepEBL(e.shiftKey ? 10 : 1);
      else if (k === '[') G.pl.scaleVRM(1 / 1.05);
      else if (k === ']') G.pl.scaleVRM(1.05);
      else if (k === '+' || k === '=') G.pl.zoomBy(1 / G.pl.limits.step);   // SARNav: + loitontaa (alue suuremmaksi, kuten tutkan RANGE +), − lähentää
      else if (k === '-' || k === '_') G.pl.zoomBy(G.pl.limits.step);
      else if ((k === 'm' || k === 'M') && G.pl.setHarp) G.pl.setHarp(!G.pl.isHarp());   // harppi (SARNav: M)
      else if (k === 'Escape' && G.pl.isHarp && G.pl.isHarp()) G.pl.setHarp(false);
      else if (k === 'Escape' && G.pl.isEVLocked && G.pl.isEVLocked()) G.pl.unlockEV();   // suuntima seuraa taas hiirtä
      else if ((k === 'Delete' || k === 'Backspace') && G.pl.isHarp && G.pl.isHarp()) G.pl.harpUndo();
      else if (k === 'c' || k === 'C') G.pl.recenter();
      else if (k === 'v' || k === 'V') { G.pl.cycleVector(); G.vecIdx = G.pl.getVecIdx(); savePrefs(); }
      else if (k === 'Tab') swapViews();
      else if (k === 'r' || k === 'R') cycleInstr();
      else if (k === 'p' || k === 'P') togglePause();
      else if (k === '1') setSpeedFactor(0); else if (k === '2') setSpeedFactor(1); else if (k === '5') setSpeedFactor(2); else if (k === '0') setSpeedFactor(3);
      else handled = false;
      if (handled) e.preventDefault();
    });
    doc.addEventListener('keyup', function (e) {
      if (e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E') {
        // lyhyt painallus (alle 200 ms) palauttaa katseen eteen, pitkä jättää katseen sivulle
        if (G.gazeKey && performance.now() - (G.gazeT || 0) < 200 && G.view) G.view.setGaze(0);
        G.gazeKey = 0;
      }
    });
  }

  // ---------- simulaation askel ----------
  function groundHeight(x, y) { return G.view.terrain.heightAt(x, y, true, 16); }   // vain z16-ruudut: karkeampi ruutu liioittelisi rantaviivaa

  function aidVisible(a, S) {
    // viitan huippu näkyy kuljettajan näkymässä: alle 700 m, kuvakentässä, ei maaston takana, ei rungon eikä ohjaamon peitossa
    var v = G.view, THREE = root.THREE;
    var h = Math.max(1.0, Math.min(a.valoKorkeus || 1.5, 8) * 0.9);
    var tgt = new THREE.Vector3(a.x, h, -a.y);
    var cam = v.camera.getWorldPosition(new THREE.Vector3());
    var d = cam.distanceTo(tgt); if (d > H.SETTINGS.visRangeM) return false;
    var fr = G._frustum || (G._frustum = new THREE.Frustum()), m = G._pm || (G._pm = new THREE.Matrix4());
    v.camera.updateMatrixWorld(); m.multiplyMatrices(v.camera.projectionMatrix, v.camera.matrixWorldInverse); fr.setFromProjectionMatrix(m);
    if (!fr.containsPoint(tgt)) return false;
    if (v.terrain.blocked(cam.x, -cam.z, cam.y, a.x, a.y, h)) return false;
    var rc = G._ray || (G._ray = new THREE.Raycaster()), dir = tgt.clone().sub(cam).normalize();
    rc.set(cam, dir); rc.far = d - 0.5; rc.near = 0.05;
    var hits = rc.intersectObject(v.boat.boat, true);
    return hits.length === 0;
  }

  // Väyläalue: Väyläviraston väyläaluepolygoni tai, kun polygonia ei ole, käytävä navigointilinjan molemmin puolin
  function inFairwayNow(S) {
    var poly = root.Pohja.inFairway(S.x, S.y);
    if (poly === true) return true;
    if (!G.route) return poly;
    var d = H.project(G.route, S.x + G.origin.e, S.y + G.origin.n, null).dist;
    return d <= H.SETTINGS.fairwayHalfM;
  }
  function tick(dt, prev) {
    var S = G.S;
    // meridiaanikonvergenssi
    if (S.t - G.lastConvT > 2) { G.lastConvT = S.t; var l = P.worldToLonLat(S.x, S.y); S.conv = P.convergenceDeg(l.lon, l.lat); }
    if (G.auto && !G.auto.done) G.auto.step(S);
    var e = S.x + G.origin.e, n = S.y + G.origin.n;
    // törmäys laituriin, aallonmurtajaan, vesikiveen tai sillan pilariin (vaihe 3k): ruudut ladataan 300 m:n säteellä aluksesta, osuessa alus palautetaan edelliseen asentoon
    if (Math.hypot(e - G.lastTorE, n - G.lastTorN) > 25) { G.lastTorE = e; G.lastTorN = n; root.Tormays.preloadEN(e, n, root.Tormays.RADIUS); }
    var tc0 = performance.now(), chit = root.Tormays.resolve(S, prev, G.origin), tcd = performance.now() - tc0;
    G.collMs.n++; G.collMs.sum += tcd; if (tcd > G.collMs.max) G.collMs.max = tcd;
    if (chit) { e = S.x + G.origin.e; n = S.y + G.origin.n; if (onCollision(chit)) return; }
    if (G.radar && G.radarShown && G.radarOn) { G.radarSec += dt; if (G.radarMain) G.radarMainSec += dt; }
    // tallenne
    if (G.rec) {
      G.rec._acc += dt;
      if (G.rec._acc >= H.SETTINGS.sampleSec) { G.rec._acc = 0; G.rec.sample(S, inFairwayNow(S), root.Pohja.near(S.x, S.y)); }
      G.rec._visAcc += dt;
      if (G.rec._visAcc >= H.SETTINGS.visSampleSec && G.view) {
        var vdt = G.rec._visAcc; G.rec._visAcc = 0;
        root.Merkit.near(S.x, S.y, H.SETTINGS.visRangeM + 150).forEach(function (a) {
          if (a.tyyppi !== 'Viitta' && G.route) return;      // reittiajossa seurataan viittoja kuten ennen, vapaassa ajossa kaikkia turvalaitteita
          G.rec.sampleAid(S, { numero: a.numero, nimi: a.nimi, tyyppi: a.tyyppi, nl: a.nl, e: a.e, n: a.n }, aidVisible(a, S), vdt);
        });
      }
    }
    // pohjakosketus
    if (S.v > 0.3 || true) {
      root.Pohja.preload(S.x + Math.sin(S.hdg * RAD) * 150, S.y + Math.cos(S.hdg * RAD) * 150, 700);
      if (S.t > 3) {
        var hit = root.Pohja.check(S, groundHeight);
        if (hit) { onGround(hit); return; }
      }
    }
    // perillä
    if (G.route) {
      var last = G.route.pts[G.route.pts.length - 1];
      if (Math.hypot(e - last.e, n - last.n) < H.SETTINGS.finishM) { onFinish(); return; }
    }
  }
  // Esteeseen osuminen. Kosketus (alle 1,0 kn) pysäyttää aluksen ja ajo jatkuu, törmäys (1,0 kn tai yli) pysäyttää ajon ja näyttää bannerin (Jatka tai Purku).
  // Palauttaa true, kun ajo pysähtyi.
  function onCollision(hit) {
    var S = G.S, kind = hit.kind, text = H.collisionText(hit.type, { kind: kind, kn: hit.kn });
    if (kind === 'silta' && hit.clear != null) {   // liian matala silta: kerrotaan sillan alikulkukorkeus ja aluksen korkeus, ja kirjataan ne konsoliin tarkistusta varten
      var bh = root.Tormays.boatHeight();
      text += '. Sillan' + (hit.name ? ' (' + hit.name + ')' : '') + ' alikulkukorkeus on ' + (hit.src === 'arvio' ? 'arviolta ' : '') + fnum(hit.clear, 1) + ' m ja aluksen korkeus vesiviivasta ' + fnum(bh, 2) + ' m';
      if (root.console && console.info) console.info('Osuma sillan kanteen: ' + (hit.name || 'nimetön silta') + ', E ' + Math.round(hit.e) + ' N ' + Math.round(hit.n) + ', alikulkukorkeus ' + hit.clear + ' m (' + hit.src + '), veneen korkeus ' + bh + ' m');
    }
    L.halt(S);
    // tuuli painaa paikallaan olevaa alusta samaa estettä vasten: toistuva hiljainen kosketus (alle 0,3 kn, sama este 30 m:n sisällä, alle 20 s edellisestä) ei kirjaudu uudelleen
    var lt = G.lastTouch;
    if (hit.type === 'kosketus' && hit.kn < 0.3 && lt && lt.kind === kind && S.t - lt.t < 20 && Math.hypot(hit.x - lt.x, hit.y - lt.y) < 30) { lt.t = S.t; return false; }
    G.lastTouch = { t: S.t, kind: kind, x: hit.x, y: hit.y };
    var ev = { t: S.t, x: hit.x, y: hit.y, e: hit.x + G.origin.e, n: hit.y + G.origin.n, kind: kind, type: hit.type, kn: hit.kn };
    if (kind === 'silta') { ev.clear = hit.clear; ev.name = hit.name || ''; }
    if (G.rec) G.rec.collisions.push(ev);
    S.cmdLog.push({ t: S.t, clockMs: S.clockMs, kind: hit.type, value: { kind: kind, kn: hit.kn }, x: S.x, y: S.y, hdg: S.hdg, hdgTrue: L.trueHdg(S), v: hit.kn * KN });
    if (hit.type === 'kosketus') { toast(text, 2200); return false; }
    G.frozen = true; G.collision = ev; G.ground = null;
    $('groundTitle').textContent = 'Törmäys'; $('groundText').textContent = text + '. Alus on pysäytetty.';
    $('groundGo').hidden = false; $('groundBanner').hidden = false;
    G.pl.addExtraPoint({ x: hit.x, y: hit.y }, '<div class="grd">✕</div>', 'plot-pin');
    G.pl.update(S.x, S.y, S.hdg, cogOf(S), L.sog(S));
    return true;
  }
  function resumeAfterCollision() {
    if (G.mode !== 'run' || !G.frozen || !G.collision) return;
    G.frozen = false; G.collision = null; G.lastT = performance.now();
    $('groundBanner').hidden = true; $('groundGo').hidden = true; G.pl.clearExtra();
  }
  function onGround(hit) {
    var S = G.S; if (G.frozen) return;
    G.frozen = true; G.ground = hit; G.collision = null; S.v = 0; S.crashCmd = false;
    $('groundTitle').textContent = 'Pohjakosketus'; $('groundGo').hidden = true;
    if (G.rec) { G.rec.groundings.push({ t: S.t, x: hit.x, y: hit.y, e: hit.x + G.origin.e, n: hit.y + G.origin.n, reason: hit.reason, depth: hit.depth }); }
    $('groundText').textContent = hit.reason === 'maa' ? 'Alus ajoi maalle.' : 'Syvyys alle ' + fnum(root.Liike.SETTINGS.draftM, 1) + ' m, syväys ' + fnum(root.Liike.SETTINGS.draftM, 1) + ' m.';
    $('groundBanner').hidden = false;
    // näytä paikka kartalla
    if (G.disp !== 'radar' && G.instr === 'radar') G.instr = 'plot';
    G.main = 'plot'; applyPanes(); sizeViews();
    G.pl.addExtraPoint({ x: hit.x, y: hit.y }, '<div class="grd">✕</div>', 'plot-pin');
    G.pl.update(S.x, S.y, S.hdg, cogOf(S), L.sog(S));
  }
  function onFinish() {
    if (G.frozen) return; G.frozen = true; G.finishedAt = G.S.t; if (G.rec) G.rec.finished = true;
    toast('Perillä', 2500);
    clearTimeout(G.endTimer); G.endTimer = setTimeout(function () { endRun('finish'); }, 1500);
  }

  function stepSim(realDt) {
    var S = G.S;
    if (S.speedFactor > 0 && !G.frozen) {
      G.acc += Math.min(realDt, 0.25) * S.speedFactor;
      var guard = 0;
      while (G.acc >= 0.1 && !G.frozen && guard++ < 400) { var pp = { x: S.x, y: S.y, hdg: S.hdg }; L.advance(S, 0.1); G.acc -= 0.1; seaStep(0.1); tick(0.1, pp); }
    }
  }

  // Merenkäynti (aallot.js): aluksen vaste aallokkoon ja voimat liikemallille. Iskut lasketaan purkua varten.
  function seaStep(dt) {
    var S = G.S; if (!G.meri || !S) return;
    var w = G.meri.step(S, G.aallot ? G.aallot.sea() : null, dt);
    if (G.rec && w) {
      var st = G.rec.sea || (G.rec.sea = { hsMax: 0, slams: 0, slamMax: 0, inSlam: false });
      st.hsMax = Math.max(st.hsMax, w.hs);
      if (w.slam > 1.5 && !st.inSlam) { st.slams++; st.inSlam = true; } else if (w.slam === 0) st.inSlam = false;
      st.slamMax = Math.max(st.slamMax, w.slam);
    }
  }

  // ---------- kuvan päivitys ----------
  // ---------- Google 3D -testinäkymä (vaihe 3m) ----------
  // Aluksen tila Googlen kameralaskentaan: sijainti (WGS84), tosisuunta, katseen kääntö, pystykuvakulma samasta kamerasta kuin oma näkymä ja silmän korkeus (istuen tai seisten).
  function g3Params() {
    var S = G.S, v = G.view, ll = P.worldToLonLat(S.x, S.y), st = v.settings;
    return { lat: ll.lat, lon: ll.lon, hdgTrue: L.trueHdg(S), lookDeg: v.getGazeNow(), vfovDeg: g3Vfov(), seated: v.isSeated(), eyeFwdM: st.eyeX - st.pivotX, eyeStbdM: st.eyeY, eyeAboveWaterM: g3Motion() && v.camTilt().eyeY ? v.camTilt().eyeY : v.eyeAboveWaterM() };   // silmän korkeus keinunnan mukaan
  }
  // Keinunta Google-kuvaan vasta, kun ensimmäinen maisema on valmis: liikkuva kamera estää Googlen latauksen vakiintumisen (30.10.2026).
  // Testiä varten keinunnan voi kytkeä pois osoitteella ?g3keinunta=0.
  function g3Motion() { return !!(G.view && G.view.camTilt && G.g3 && G.g3.isReady && G.g3.isReady() && qs.get('g3keinunta') !== '0');
  }
  // Vaihtonappi 3D-näkymän oikeassa yläkulmassa (28.10.2026): Google-tilassa tila ja "Oma näkymä", omassa tilassa "Google 3D", jotta paluu Googleen on yhtä helppo
  function g3Status(t) {
    if (G.ext === 'google') { if (t) G.g3Text = t === 'Google 3D (testi)' ? '' : t; } else G.g3Text = '';   // valmiina vain pieni vaihtonappi, teksti vain latauksen ja virheen aikana
    updateG3Badge();
  }
  // Google-merkin leveys rajataan Kiikari-napin oikeaan reunaan asti, ettei pitkä tilateksti tai suuri tekstikoko peitä nappia (tila lyhenee "…")
  function fitG3Badge() {
    var b = $('g3dBadge'); if (!b || b.hidden) return;
    var pr = $('pane3d').getBoundingClientRect(), kr = $('binoBtn').getBoundingClientRect();
    var lim = kr.width ? pr.right - kr.right - 18 : pr.width - 12;
    b.style.maxWidth = Math.max(100, Math.round(lim)) + 'px';
  }
  function updateG3Badge() {
    var g = G.ext === 'google', on = G.mode === 'run' && (g || !!(root.Google3D && root.Google3D.getKey()));
    $('g3dBadge').hidden = !on; if (!on) return;
    var st = $('g3dStatus'); st.hidden = !g || !G.g3Text; if (!st.hidden) setText(st, G.g3Text);
    $('g3dBack').hidden = !g; $('g3dGo').hidden = g;
    fitG3Badge();
  }
  function g3Info(title, text) {
    $('g3dInfoTitle').textContent = title; $('g3dInfoText').textContent = text;
    $('g3dInfo').hidden = false;
  }
  // Ilmoitusbanneri (28.10.2026): Google 3D:n vika ei pysäytä ajoa. Simulaattori vaihtaa omaan näkymään ja kertoo syyn ruudun yläreunassa.
  // Banneri sulkeutuu itsestään 15 sekunnissa tai ×-napista. Syyt: 'kiintio', 'avain', 'laskutus', 'verkko', 'eiavainta' ja 'muu'.
  var G3_NOTE = {
    kiintio: 'Google 3D:n käyttöraja täyttyi, käytössä oma maisema. Päiväraja nollautuu noin klo 10 Suomen aikaa.',
    avain: 'Google hylkäsi avaimen, käytössä oma maisema. Tarkista GOOGLE_API-avain ja sen rajaukset.',
    laskutus: 'Google 3D:n laskutus ei ole käytössä, käytössä oma maisema. Tarkista laskutustili Google Cloudissa.',
    verkko: 'Google 3D ei latautunut (verkkoyhteys), käytössä oma maisema.',
    eiavainta: 'Google 3D -avainta ei saatu palvelimelta, käytössä oma maisema.',
    eivalmistu: 'Google 3D -maisema latautui liian hitaasti, käytössä oma maisema. Voit yrittää uudelleen Google 3D -napista. Jos näin käy aina, tarkista avaimen osoiterajaus.',
    muu: 'Google 3D:ssä oli vika, käytössä oma maisema.'
  };
  function g3Note(syy, detail) {
    var el = $('g3dNote'); if (!el) return;
    setText($('g3dNoteText'), (G3_NOTE[syy] || G3_NOTE.muu) + ((syy === 'verkko' || syy === 'muu') && G.ext !== 'google' ? ' Voit yrittää uudelleen Google 3D -napista.' : ''));
    el.title = detail || ''; el.hidden = false;
    clearTimeout(g3Note._t); g3Note._t = setTimeout(function () { el.hidden = true; }, 15000);
  }
  // Epäonnistuminen: palataan omaan näkymään ja kerrotaan syy bannerissa (ei estä ajoa)
  function g3Fail(msg, syy) {
    setExtView(false);
    g3Note(syy || 'muu', msg);
    if (G.S && G.mode === 'run') logCustom('google3d', 0);
  }
  // Googlen kerros näkyviin tai pois (vain kuvan kerrostus, G.ext ei muutu)
  function g3Layer(on) {
    var canvas = G.view ? G.view.canvas : null; if (!canvas) return;
    if (on) {
      // vaihe 3n: oma kangas pysyy näkyvissä Googlen kartan päällä (läpinäkyvä tausta), ja Googlen lisenssimerkinnän kohta alareunassa jää vapaaksi
      G.view.setCalib(root.Google3D.getCalib()); G.view.setFogKm(G.fogKm); G.view.setOverlay(true); applyBoatMode();
      $('v3').classList.add('g3d-over'); G.g3NotchY = null; canvas.style.clipPath = ''; $('pane3d').classList.add('g3d');
    } else {
      canvas.style.visibility = ''; canvas.style.clipPath = ''; G.view.veil.style.visibility = ''; G.g3NotchY = null; if (G.view.setNotch) G.view.setNotch(0, 0, 0, 0);
      G.view.setOverlay(false); applyBoatMode();
      $('v3').classList.remove('g3d-over'); $('pane3d').classList.remove('g3d');
    }
  }
  // Puhelimen pikkukuvassa (3D pienenä ikkunana) näytetään oma näkymä, jottei Googlen lähdemerkintä peitä pientä kuvaa (28.10.2026).
  // Kartta pysyy elossa piilotettuna, joten paluu isoon kuvaan ei tee uutta karttalatausta.
  function g3Small() { return !G.layout.wide && $('pane3d').classList.contains('small'); }
  function syncG3Small() {
    if (G.ext !== 'google' || !G.g3 || !G.view) return;
    var sm = g3Small();
    if (sm && G.g3.isActive()) { G.g3.disable(); g3Layer(false); }
    else if (!sm && !G.g3.isActive()) { if (G.g3.enable().ok) g3Layer(true); else setExtView(false); }
  }
  function setExtView(google) {
    if (google) {
      if (G.mode !== 'run') return false;
      if (!root.Google3D.getKey() && !G.g3.hasMap()) { updateG3Badge(); g3Note('eiavainta'); return false; }
      G.ext = 'google';
      if (!g3Small() && G.g3.enable().ok) g3Layer(true);
      if (G.S) logCustom('google3d', 1);
    } else {
      if (G.g3) G.g3.disable();
      G.ext = 'own'; if (G.view) g3Layer(false);
    }
    updateG3Badge();
    updateMenuLabels();
    return true;
  }
  // Googlen lähdemerkintä (2.11.2026, testiraportti): logo on karttaelementin vasemmassa alakulmassa ja liikkuu keinunnan mukana. Kun keula nousee liu'ussa,
  // kuva siirtyy alas ja logo putosi ruudun alle. Siksi karttaelementti on ruutua matalampi (reunus G.g3M ylhäällä ja alhaalla, katto ja oma vesi peittävät
  // kaistat) ja Googlen kuvakulma pienennetään samassa suhteessa, jolloin kuvan mittakaava ja keskipiste pysyvät. Logon kulma pidetään ruudun sisällä,
  // ja oman kankaan lovi seuraa logoa. Kiikarissa reunusta ei käytetä (katto ei peitä kaistoja).
  function g3MarginFor(h) { return G.view && G.view.isBino() ? 0 : Math.round(Math.min(64, Math.max(20, h * 0.09))); }
  function g3Vfov() {
    var v = G.view, vf = v.vfovRequested(), h = $('v3').clientHeight || 1, m = G.g3M || 0;
    return m > 0 ? 2 * Math.atan(Math.tan(vf * RAD / 2) * Math.max(0.2, (h - 2 * m) / h)) / RAD : vf;
  }
  // Googlen logon lovi (30.12.2026): vettä ei piirretä logon kohdalle (nakyma.js setNotch), kankaaseen ei leikata reikää. Logo on elementin vasemmassa
  // alakulmassa: teksti noin 9-30 px alareunasta ja noin 150 px leveä, joten lovi kattaa alueen attribClipBottom...attribClipBottom + attribClipPx.
  function g3Notch(bottomY) {
    if (!G.view || !G.view.setNotch) return;
    var gS = root.Google3D.SETTINGS, y = Math.round(bottomY - gS.attribClipBottom - gS.attribClipPx);
    if (y === G.g3NotchY) return; G.g3NotchY = y;
    G.view.setNotch(0, y, gS.attribClipW, gS.attribClipPx);
  }
  function updateGoogle() {
    if (G.ext !== 'google' || !G.g3 || !G.g3.isActive()) return;
    var el = G.g3.element(), box = el && el.parentNode, hv = $('v3').clientHeight || 1, m = g3MarginFor(hv);
    if (box && G.g3M !== m) { G.g3M = m; box.style.top = box.style.bottom = m + 'px'; $('pane3d').style.setProperty('--g3m', m + 'px'); }
    // keinunta (pään vakautuksen jälkeen): kallistus viedään Googlen kameran roll-kulmaan ja nyökkäys siirtona kuvatasossa, koska Googlen kamera ei käänny
    // horisontin yläpuolelle. Kuvaa ei kierretä eikä suurenneta CSS:llä (30.12.2026): logo pysyy suorassa ja samankokoisena.
    var ct = g3Motion() ? G.view.camTilt() : null, ty = 0, eh = hv - 2 * m, pr = g3Params();
    if (el && ct) { var ppd = hv / Math.max(10, G.view.vfovRequested()); ty = ct.pitchDeg * ppd; pr.rollDeg = ct.rollDeg; }
    G.g3.update(pr);
    // elementin alareuna (logo) ei saa mennä ruudun alle: siirtoa rajoitetaan
    var over = hv / 2 + ty + eh / 2 - (hv - 3); if (over > 0) ty -= over;
    if (el) {
      var tf = Math.abs(ty) < 0.3 ? '' : 'translateY(' + ty.toFixed(1) + 'px)';
      if (el.style.transform !== tf) el.style.transform = tf;
    }
    g3Notch(hv / 2 + ty + eh / 2);
  }

  // ---------- kiikari (vaihe 3g) ----------
  function lookTrue() { return P_norm(L.trueHdg(G.S) + G.view.getGazeNow()); }
  function loadAids(r) { root.Merkit.load(G.S.x, G.S.y, r).then(function () { if (G.view && G.mode === 'run') G.view.aids.sync(G.S.x, G.S.y, true); }, function () {}); }
  function drawBinoMask() { var r = $('pane3d').getBoundingClientRect(); root.Nakyma.drawBinoMask($('v3bino'), Math.round(r.width), Math.round(r.height), r.width < 700); }
  function binoUi(on) {
    $('binoBtn').setAttribute('aria-pressed', on ? 'true' : 'false'); $('pane3d').classList.toggle('binoon', on); $('game').classList.toggle('binoon', on); $('v3bino').hidden = !on;
    if (on) drawBinoMask();
  }
  // Kiikari päälle tai pois. Päälle: 3D tulee päänäkymäksi, kiikarin kuvakulma 7° ja kauempana olevat merkit ladataan. Pois: entinen katse ja kuvakulma palaavat. Molemmat kirjataan komentolokiin suuntineen.
  function setBino(on) {
    on = !!on; if (!G.view || G.view.isBino() === on || (on && G.mode !== 'run')) return;
    if (on && !(G.layout.wide || G.main === '3d')) { G.main = '3d'; applyPanes(); sizeViews(); }
    var look = lookTrue();
    G.view.setBinoculars(on); binoUi(on);
    if (on) loadAids(G.view.aids.settings.binoRadius + 500);
    if (G.S && G.mode === 'run') logCustom('kiikari', { on: on, suunta: Math.round(look * 10) / 10 });
    updateUi();
  }
  // Kompassinauha 3D-näkymän yläreunassa: tosisuunta, johon katsotaan (aluksen tosisuunta + katseen kulma). Asteikko seuraa kameran vaakakuvakulmaa.
  function drawCompass() {
    var cv = $('v3compass'), pane = $('pane3d');
    if (pane.classList.contains('small')) return;
    var w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    var bino = G.view.isBino(), look = P_norm(L.trueHdg(G.S) + G.view.getGazeNow()), hf = (bino ? G.view.baseHfov() : G.view.hfov()) * RAD, k = (w / 2) / Math.tan(hf / 2);   // kiikarin aikana asteikko pysyy tavallisena ja kiikarin sektori piirretään siihen
    g.fillStyle = 'rgba(14,28,40,0.74)'; g.fillRect(0, 0, w, h);
    if (bino) {
      var bh = G.view.settings.kiikariHfovDeg * RAD / 2, bx0 = w / 2 - Math.tan(bh) * k, bx1 = w / 2 + Math.tan(bh) * k;
      g.fillStyle = 'rgba(255,212,0,0.22)'; g.fillRect(bx0, 0, bx1 - bx0, h); g.strokeStyle = 'rgba(255,212,0,0.85)'; g.lineWidth = 1; g.strokeRect(bx0 + 0.5, 0.5, bx1 - bx0 - 1, h - 1);
    }
    g.font = '600 12px ui-monospace,Menlo,Consolas,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var span = hf / RAD / 2 + 6, a0 = Math.floor((look - span) / 5) * 5;
    for (var b = a0; b <= look + span; b += 5) {
      var off = (b - look) * RAD; if (Math.abs(off) >= 1.5) continue;
      var x = w / 2 + Math.tan(off) * k; if (x < -20 || x > w + 20) continue;
      var bb = P_norm(b), major = bb % 30 === 0, mid = bb % 10 === 0;
      g.strokeStyle = major ? '#fff' : 'rgba(255,255,255,0.7)'; g.lineWidth = major ? 1.6 : 1;
      g.beginPath(); g.moveTo(x, h); g.lineTo(x, h - (major ? 9 : mid ? 6 : 3.5)); g.stroke();
      if (major && Math.abs(x - w / 2) > 30) { g.fillStyle = '#d7e6f2'; g.fillText(pad3(bb), x, 10); }
    }
    // keskimerkki ja lukema
    g.fillStyle = '#ffd400'; g.beginPath(); g.moveTo(w / 2 - 5, 0); g.lineTo(w / 2 + 5, 0); g.lineTo(w / 2, 7); g.closePath(); g.fill();
    var txt = bino ? 'Kiikari ' + (look < 100 ? '0' : '') + (look < 10 ? '0' : '') + fnum(look, 1) + '°' : pad3(look) + '°'; g.font = '700 13px ui-monospace,Menlo,Consolas,monospace'; var tw = g.measureText(txt).width + 12;
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(w / 2 - tw / 2, 8, tw, 18); g.fillStyle = '#ffd400'; g.fillText(txt, w / 2, 17.5);
    G.compass = root.Nakyma.drawCommandMarker(g, w, h, look, hf / RAD, G.S.orderHdg);   // käskymerkki (komennettu tosisuunta)
  }
  function P_norm(b) { b = b % 360; return b < 0 ? b + 360 : b; }
  function updateUi() {
    var S = G.S;
    setText($('clock'), fmtClock(S.clockMs)); if (G.pl && G.pl.setClock) G.pl.setClock(S.clockMs);
    var freeOrd = freeOrdered(S);
    setText($('ordHdg'), L.orderHeadingText(S)); setText($('ordSpd'), freeOrd ? SUIHKUT + ' vapaalla' : L.speedText(S.orderSpeedKn));
    var bf = $('bFree'); if (bf.getAttribute('aria-pressed') !== String(freeOrd)) { bf.setAttribute('aria-pressed', String(freeOrd)); setText(bf, freeOrd ? 'Kytke' : 'Vapaa'); }
    // peruutuksessa (käsketty nopeus alle 0) suuntanapit ovat Perä vasen ja Perä oikea ja Loiva-nappi on Suoraan
    var rev = S.orderSpeedKn < 0;
    setText($('bLeft').querySelector('.lbl'), rev ? 'Perä vasen' : 'Vasen'); setText($('bRight').querySelector('.lbl'), rev ? 'Perä oikea' : 'Oikea'); setText($('bGentle').querySelector('.lbl'), rev ? 'Suoraan' : 'Loiva');
    $('bLeft').setAttribute('aria-label', rev ? 'Perä vasen' : 'Vasen'); $('bRight').setAttribute('aria-label', rev ? 'Perä oikea' : 'Oikea');
    $('ordGentle').hidden = rev || !S.gentleNext; $('bGentle').setAttribute('aria-pressed', !rev && S.gentleNext ? 'true' : 'false');
    $('bReverse').classList.toggle('cur', S.orderSpeedKn === -2); $('bReverse4').classList.toggle('cur', S.orderSpeedKn === -4);
    var hdgT = L.trueHdg(S);
    setText($('nowHdg'), pad3(hdgT) + '°'); setText($('nowSpd'), fnum(S.v / KN, 1) + ' kn');   // negatiivinen = perä edellä
    setText($('v3hud'), pad3(hdgT) + '° · ' + fnum(S.v / KN, 1) + ' kn');
    var nw = $('nowWind');
    if (S.windSpeed > 0) { nw.hidden = false; setText(nw, 'Tuuli ' + pad3(S.windFrom) + '° ' + fnum(S.windSpeed, S.windSpeed < 10 && S.windSpeed % 1 ? 1 : 0) + ' m/s'); }   // vain mistä ja kuinka lujaa, kulku näkyy plotterista
    else if (!nw.hidden) nw.hidden = true;
    Array.prototype.forEach.call(doc.querySelectorAll('.cb.sp'), function (b) { b.classList.toggle('cur', Number(b.getAttribute('data-kn')) === S.orderSpeedKn); });
    $('gazeBtn').hidden = !(G.layout.wide || G.main === '3d') || Math.abs(G.view.getGaze()) < 1;
    drawCompass();
    if (G.crew.role !== 'solo') updateCrewBadge();
  }
  function maybeLoadAids() {
    var S = G.S;
    if (Math.hypot(S.x - G.lastMerkitLoad.x, S.y - G.lastMerkitLoad.y) > 400) {
      G.lastMerkitLoad = { x: S.x, y: S.y };
      loadAids(G.view.aids.radius() + 500);
    }
    // Kaukaiset loistot tulevat Väyläviraston taulukosta (loistot.js, 31.12.2026), joten turvalaiteruutuja ei enää lueta yöllä 11 km:n säteeltä.
  }
  function maybeRebase() {
    var S = G.S;
    if (G.route || Math.hypot(S.x, S.y) < 6000) return;
    var dx = S.x, dy = S.y;
    G.origin.e += dx; G.origin.n += dy; P.setOrigin(G.origin.e, G.origin.n);
    S.x = 0; S.y = 0; G.trail = []; G.acc = G.acc;
    root.Merkit.rebase(); G.view.rebase(); G.pl.rebase(); root.Pohja.clear(); G.lastMerkitLoad = { x: 0, y: 0 }; G.lastBoatLoad = { x: 0, y: 0 };
  }

  // Vedenpinnan tarkistus (2.1.2027): alueen vedenpinta (alue.js) verrataan paketin korkeusmalliin aluksen lähtöpaikassa, joka on vedessä.
  // Korkeusmallin pisteet, jotka ovat yli 0,25 m asetuksen yläpuolella, piirtyvät maana, joten liian matala asetus näkyisi järven päällä maana ja
  // liian korkea asetus upottaisi rantaa. Tulos jää muuttujaan __sim.vedenpintaTarkistus, ja selvä ero kirjataan konsoliin (testiversiossa myös ruutuun).
  function checkLakeLevel() {
    G.vedenpintaTarkistus = null;
    if (!G.view || !G.view.terrain || !G.view.terrain.demAt || !G.S) return;
    G.view.terrain.demAt(G.S.x, G.S.y).then(function (h) {
      var ok = h != null && h === h, ero = ok ? Math.round((h - ALUE.vedenpinta) * 100) / 100 : null;
      G.vedenpintaTarkistus = { alue: ALUE.id, asetus: ALUE.vedenpinta, korkeusmalli: ok ? Math.round(h * 100) / 100 : null, ero: ero };
      if (ero == null || (ero <= 0.15 && ero >= -0.5)) return;
      var msg = 'Alueen ' + ALUE.nimi + ' vedenpinta asetuksissa on ' + ALUE.vedenpinta + ' m, mutta korkeusmallissa lähtöpaikan korkeus on ' + (Math.round(h * 100) / 100) + ' m (ero ' + ero + ' m). Korjaa arvo tiedostoon alue.js, jos lähtöpaikka on vedessä.';
      if (root.console && console.warn) console.warn(msg);
      if (!$('testBadge').hidden) toast(msg, 9000);
    }, function () {});
  }

  var frameN = 0;
  function loop(now) {
    if (G.mode === 'start' || G.mode === 'debrief' && $('game').hidden) { return; }
    requestAnimationFrame(loop);
    var dtReal = Math.max(0, Math.min(0.25, (now - G.lastT) / 1000)); G.lastT = now; frameN++; G.frames = frameN;   // ei negatiivista askelta (kuvan aikaleima voi olla hieman aiempi kuin kuittauksessa asetettu lastT)
    var S = G.S, v = G.view;
    if (G.mode === 'loading') {
      v.terrain.tick(14);
      var j = v.terrain.info(), t = (performance.now() - G.t0load) / 1000;
      var prog = Math.min(0.95, 0.15 + 0.8 * Math.min(1, t / 12));
      if (G.radar && performance.now() - G.lastRadarT >= 100) { G.lastRadarT = performance.now(); feedRadar(); }
      if (G.plotShown && G.plotterOn) G.pl.update(S.x, S.y, S.hdg, cogOf(S), L.sog(S));
      var idle = v.terrain.idle() && (!v.piers || v.piers.idle()) && (!G.bridges || G.bridges.idle()) && (!G.boats || G.boatInit) && G.loadedLandmarks && root.Pohja.ready(S.x, S.y) && root.Tormays.idle() && t > 1.2 && G.radarReady && (!G.plotShown || G.pl.ready());
      setLoad(idle ? 1 : prog, 'Ladataan maastoa ' + (j.jobs + j.queued) + ' ruutua');
      v.render(S, dtReal);
      if (idle || t > 60) {
        $('loading').hidden = true; G.mode = 'run'; G.ready = true; G.lastT = performance.now();
        if (G.auto == null || G.route) toast('Anna nopeus ja suunta', 1800);
        if (G.rec) G.rec.sample(S, inFairwayNow(S), root.Pohja.near(S.x, S.y));
        applyPanes(); sizeViews();
        if (G.scene === 'google' && root.Google3D && root.Google3D.getKey() && qs.get('maisema') !== 'oma' && v.sun().elevDeg < 1) { G.nightOff = true; updateG3Badge(); toast(NIGHT_G3, 4000); }
        else if (G.scene === 'google' && root.Google3D && root.Google3D.getKey() && qs.get('maisema') !== 'oma') setExtView(true);
        else { updateG3Badge(); if (G.scene === 'google' && qs.get('maisema') !== 'oma' && root.Google3D && !root.Google3D.getKey()) g3Note('eiavainta'); }
        loadAids(v.aids.settings.loadRadius);   // loistojen ja linjataulujen näkyvyysrajat ovat kilometrejä, joten kauempana olevat laitteet luetaan taustalla
        checkLakeLevel();
      }
      return;
    }
    if (G.mode === 'run') {
      if (G.gazeKey) v.setGaze(v.getGaze() + G.gazeKey * 90 * dtReal * v.gazeSens());
      if (isFollower()) { crewApply(dtReal); if (!G.frozen && !G.paused) seaStep(Math.min(0.25, dtReal) * (G.S.speedFactor || 1)); } else stepSim(dtReal);
      maybeLoadAids(); maybeLoadBoats(); if (!isFollower()) maybeRebase();
      if (isHelm()) crewSendState(now); else if (isNav()) crewSendInstr(now); else if (isKoul()) koulTick(now);
    }
    v.terrain.tick(G.mode === 'run' ? 4 : 8);
    updateNight(now);
    // 3D piirretään joka kuvalla, kun se on päänäkymä, ja joka toisella pienenä ikkunana
    var big3d = G.layout.wide || G.main === '3d';
    var drawOwn = big3d || frameN % 2 === 0;   // vaihe 3n: oma kerros piirtyy Googlen päällä kuten oma näkymä (joka kuvalla pääruutuna, muuten joka toisella)
    if (G.ext === 'google' && !drawOwn) v.stepGaze(dtReal);   // katseen tasoitus kulkee silti joka kuvalla
    if (drawOwn) {
      v.render(S, dtReal);
      adaptPixels(dtReal * 1000, big3d);
    }
    updateGoogle();
    // plotteri ja käyttöliittymä
    var nowMs = performance.now();
    if (G.plotterOn && G.plotShown && nowMs - G.lastPlotT > ((G.layout.wide || G.main === 'plot') ? 70 : 250)) {
      G.lastPlotT = nowMs; G.pl.update(S.x, S.y, S.hdg, cogOf(S), L.sog(S)); G.pl.syncAids(S.x, S.y, false);
    }
    if (nowMs - G.lastTrailT > 1000 && S.v > 0.3) {
      G.lastTrailT = nowMs; G.trail.push({ x: S.x, y: S.y }); if (G.trail.length > 3000) G.trail.shift(); if (G.plotterOn && G.plotShown) G.pl.setTrail(G.trail);
    }
    // tutka: tila 50 ms:n välein, kuva 50 ms:n välein kun tutka on puhelimen päänäkymä ja muuten 100 ms:n välein, ettei 3D-piirto kärsi
    if (G.radar && G.radarShown && G.radarOn && nowMs - G.lastRadarT >= 50) {
      G.lastRadarT = nowMs; G.radarOpt.kuvavali = (G.radarMain && !G.layout.wide) ? 50 : 100; feedRadar();
    }
    if (frameN % 3 === 0) updateUi();
  }
  // Kuvakoko sovitetaan todelliseen kuvaväliin (render-kutsun oma kesto ei kerro GPU:n aikaa): yli 45 ms pienennetään, alle 22 ms suurennetaan
  var adaptSum = 0, adaptN = 0;
  function adaptPixels(dtMs, big) {
    if (root.__adaptOff || !big) return;
    adaptSum += dtMs; adaptN++;
    if (adaptN < 30) return;
    var avg = adaptSum / adaptN; adaptSum = 0; adaptN = 0;
    var v = G.view, pb = v.getPixelBudget();
    if (avg > 45) v.setPixelBudget(pb * 0.8); else if (avg < 22) v.setPixelBudget(pb * 1.12);
  }



  // ---------- yömoodi (vaihe 4, 28.10.2026) ----------
  // Kello ohjaa: näkymän aurinko, taivas ja valaistus päivitetään simulaation kellosta sekunnin välein (aiemmin vain ajon alussa). Pimeys 0 ... 1
  // auringon korkeudesta (0 yli 3°, 1 alle -6°). Hämärässä (alle 1°) loistot syttyvät, valonheitin tulee käyttöön ja plotteri vaihtuu yönäytölle
  // auringon ollessa alle -2°. Google 3D -kuva on päivänvalossa otettu, joten sitä himmennetään pimeyden mukaan.
  G.night = { dark: 0, elev: 45, lastT: -1e9, dusk: false, plotNight: false };
  // Google 3D on päivänvalossa kuvattu, joten hämärässä ja yöllä oletus on oma näkymä (28.10.2026). Google 3D:n saa silti päälle napista;
  // käyttäjän oma valinta pysyy, kunnes ajo päättyy. Jos näkymä vaihdettiin yön takia, aamun valjetessa palataan Google 3D:hen.
  var NIGHT_G3 = 'Hämärässä ja yöllä käytössä oma näkymä, koska Google 3D on päivänvalokuva. Google 3D:n saa päälle oikean yläkulman napista.';
  function nightGoogle(dusk) {
    if (dusk && G.ext === 'google' && !G.nightG3) { setExtView(false); G.nightOff = true; toast(NIGHT_G3, 4000); }
    else if (!dusk && G.nightOff && G.ext !== 'google' && G.scene === 'google' && root.Google3D && root.Google3D.getKey()) { G.nightOff = false; setExtView(true); }
  }
  function smooth01(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function updateNight(now) {
    var S = G.S, v = G.view; if (!S || !v) return;
    if (now - G.night.lastT > 1000) {
      G.night.lastT = now; v.setSimTime(S.clockMs);
      var e = v.sun().elevDeg, n = G.night;
      n.elev = e; n.dark = smooth01((3 - e) / 9);
      var dusk = e < 1;
      if (dusk !== n.dusk && n.dusk !== null && G.mode === 'run') nightGoogle(dusk);
      if (dusk !== n.dusk) { n.dusk = dusk; $('spotBox').hidden = !dusk; if (!dusk && G.valot) { setSpot(false, spotOwn()); if (G.crew.role === 'solo') setSpot(false, spotOwn() === 'helm' ? 'nav' : 'helm'); } }
      var pn = e < -2; if (pn !== n.plotNight) { n.plotNight = pn; $('paneP').classList.toggle('yo', pn); }
      if (G.valot) G.valot.asetaNakyvyys(G.fogKm * 1000);   // sumu vaikuttaa valoihin ja heijastimiin molemmissa näkymissä (31.12.2026)
      if (G.kvalot && G.kvalot.asetaNakyvyys) G.kvalot.asetaNakyvyys(G.fogKm * 1000);
      $('v3').style.setProperty('--g3dim', String(Math.round((1 - 0.88 * smooth01((1 - e) / 13)) * 100) / 100));   // Google-kuvan himmennys hämärän mukaan: täysi +1°:ssa, pimein -12°:ssa (31.12.2026, ennen pimein jo -6°:ssa)
      // tuuli ja sää aluksen tilasta näkymään (nykyinen sää päivittyy ajon aikana, miehistötilassa navigoija saa ne ruorimiehen tilasta)
      var vw = v.getWind(); if (vw.fromDeg !== S.windFrom || vw.speed !== S.windSpeed) v.setWind(S.windFrom, S.windSpeed);
      if (S.weather && v.weather().weather !== S.weather) v.setWeather(S.weather);
      // tutkan merivälke kelin mukaan: aallonkorkeus aluksen kohdalla ja tuuli
      if (G.radar && G.radar.asetaMeri) { var ls = G.aallot ? G.aallot.sea() : null; G.radar.asetaMeri({ hs: ls ? ls.hs : 0, tuuliMista: S.windFrom || 0, tuuliMs: S.windSpeed || 0 }); }
      liveRefresh();
    }
    if (G.valot && G.mode === 'run') G.valot.paivita(S, (S.clockMs / 1000) % 86400, G.night.dark);
    if (G.kvalot && G.mode === 'run') G.kvalot.paivita(S, G.night.dark, Math.min(0.25, (now - (G.night.kvT || now)) / 1000)); G.night.kvT = now;
    if (G.aallot && G.mode === 'run') { G.aallot.paivita(S, Math.min(0.25, (now - (G.night.waveT || now)) / 1000)); G.night.waveT = now; }
  }
  // Valonheittimet: kaksi valoa katolla, ruorimiehen ('helm') ja navigoijan ('nav') yläpuolella. Miehistötilassa kumpikin ohjaa omaansa ja toisen
  // valo tulee yhteyden kautta. Yksin ajaessa molemmat ovat käytössä: säädin ohjaa valittua valoa (oletus oma silmäpiste).
  function spotOwn() { return isHelm() ? 'helm' : isNav() ? 'nav' : (G.eye === 'helm' ? 'helm' : 'nav'); }
  function spotSel() { return G.crew.role !== 'solo' ? spotOwn() : (G.spotSel || spotOwn()); }
  function spotUi() {
    if (!G.valot) return;
    var solo = G.crew.role === 'solo', sel = spotSel(), hs = G.valot.heitin(sel);
    var b1 = $('spotBtn'), b2 = $('spot2Btn');
    if (solo) {
      setText(b1, 'Navi'); setText(b2, 'Ruori'); b2.hidden = false;   // istumajärjestyksessä: Repalla navigoija vasemmalla ja ruorimies oikealla, Turvalla toisin päin (areaTexts vaihtaa nappien järjestyksen)
      b1.setAttribute('aria-pressed', G.valot.heitin('nav').on ? 'true' : 'false'); b2.setAttribute('aria-pressed', G.valot.heitin('helm').on ? 'true' : 'false');
      b1.classList.toggle('sel', sel === 'nav'); b2.classList.toggle('sel', sel === 'helm');
      b1.setAttribute('aria-label', 'Navigoijan valonheitin (' + (TXT.puoliNav || 'vasen') + ') päälle tai pois'); b2.setAttribute('aria-label', 'Ruorimiehen valonheitin (' + (TXT.puoliHelm || 'oikea') + ') päälle tai pois');
    } else {
      setText(b1, 'Valonheitin'); b2.hidden = true; b1.classList.remove('sel');
      b1.setAttribute('aria-pressed', hs.on ? 'true' : 'false'); b1.setAttribute('aria-label', 'Oma valonheitin päälle tai pois (näppäin H)');
    }
    $('spotAim').hidden = !hs.on; $('spotLbl').hidden = !hs.on; $('spotAim').value = String(hs.kulma);
    setText($('spotLbl'), (hs.kulma === 0 ? '' : hs.kulma > 0 ? 'O ' : 'V ') + Math.abs(hs.kulma) + '°');
  }
  function setSpot(on, id) {
    if (!G.valot) return; on = !!on && G.night.dusk; id = id || spotSel();
    var was = G.valot.heitin(id).on;
    G.valot.asetaHeitin(id, on);
    if (on && G.crew.role === 'solo') G.spotSel = id;
    spotUi();
    if (G.S && G.mode === 'run' && was !== on) logCustom('valonheitin', on ? 1 : 0);   // vain muutos (ajon alun sammutukset kirjautuivat turhaan lokiin)
  }
  function toggleSpot(id) { id = id || spotSel(); if (G.valot && !isKoul()) setSpot(!G.valot.heitin(id).on, id); }
  function aimSpot(deg) {
    if (!G.valot) return; deg = Math.max(-150, Math.min(150, Math.round(deg)));
    G.valot.asetaSuunta(spotSel(), deg); spotUi();
  }
  // toisen miehistön jäsenen valonheitin viestistä: [päällä, suunta]. Kouluttaja saa kummankin valon (id viestin lähettäjän mukaan).
  function applyPeerSpot(sp, id) {
    if (!G.valot || !Array.isArray(sp)) return;
    id = id || (spotOwn() === 'helm' ? 'nav' : 'helm');
    G.valot.asetaHeitin(id, !!sp[0]); G.valot.asetaSuunta(id, Number(sp[1]) || 0);
  }
  function ownSpotMsg() { if (!G.valot || isKoul()) return null; var h = G.valot.heitin(spotOwn()); return [h.on ? 1 : 0, h.kulma]; }

  // ---------- miehistötila (kaksinpeli, 28.10.2026; kouluttaja ja puhe testiversiossa 30.10.2026) ----------
  // Yksi alus, kaksi tai kolme laitetta. Ruorimies (isäntä) laskee aluksen liikkeen, hänellä ovat komennot, tauko ja aikakerroin, ja hänen plotterinsa ja tutkansa
  // näyttävät navigoijan näkymän ilman säätöjä. Navigoija saa aluksen tilan noin 5 kertaa sekunnissa (liike tasoitetaan viestien välillä), hänellä ovat
  // plotteri ja tutka säätöineen, ja komennot annetaan puheella. Reitti, kellonaika ja ajon alku ja loppu tulevat ruorimieheltä. Yhteys: miehisto.js.
  // Kouluttaja liittyy samalla koodilla: hän seuraa ajoa kuten navigoija ja näkee navigoijan mittarit kuten ruorimies, eikä hänellä ole säätöjä.
  // Kouluttajan paneelista käynnistetään laitehäiriöt (ruorimies kirjaa ne ja välittää tilan kaikille), merkinnät purkuun ja tauko kaikille.
  // Puheyhteys (puhe.js) avataan miehistötilaan liityttäessä, jos aloitusnäytön Puheyhteys on valittuna.
  G.crew = { role: 'solo', code: '', link: null, conn: '', peer: false, lastRx: 0, snap: null, snapT: 0, prev: null, prevT: 0, recT: -1e9, logSent: 0,
    lastStateT: 0, lastInstrT: 0, lastInstrFull: 0, sentInstr: '', started: false, runId: '', helloT: null, koulRx: 0, navRx: 0, aliveT: 0, logT: 0 };
  G.hairio = { ilm: {} }; G.hairioT = 0; G.puhe = null;
  var ROLE_NAMES = { helm: 'Ruorimies', nav: 'Navigoija', koul: 'Kouluttaja' };
  // Kouluttajan häiriöt: tutka (tutka.js asetaHairio) ja plotterin kuva
  var FAULTS = { kohina: 'Tutkan kohina', heikko: 'Tutkan lähetin heikko', suunta: 'Tutkan suuntavirhe', tutka: 'Tutka pimeänä', plotteri: 'Plotteri pimeänä' };
  var MARKS = { hyva: 'hyvä', huomio: 'huomio', virhe: 'virhe' };
  function isNav() { return G.crew.role === 'nav'; }
  function isHelm() { return G.crew.role === 'helm'; }
  function isKoul() { return G.crew.role === 'koul'; }
  function isFollower() { return isNav() || isKoul(); }   // seuraa ruorimiehen laskemaa aluksen tilaa
  function crewStatus(t) { var el = $(isHelm() ? 'crewHelmSt' : 'crewNavSt'); if (el) setText(el, t); updateCrewBadge(); }
  function crewOpen(code) {
    if (G.crew.link) G.crew.link.close();
    G.crew.code = code; G.crew.peer = false; G.crew.lastRx = 0; G.crew.koulRx = 0; G.crew.navRx = 0;
    voiceOpen();   // mikrofonilupa pyydetään tässä, käyttäjän painalluksen aikana
    G.crew.link = root.Miehisto.open(code, G.crew.role, onCrewMsg, function (st, x) {
      G.crew.conn = st;
      if (st === 'yhdistetty') {
        if (isFollower()) { crewStatus('Yhdistetty istuntoon ' + code + '. Odotetaan, että ruorimies aloittaa ajon.'); crewHello(); }
        else crewStatus('Odotetaan navigoijaa. Kerro koodi navigoijalle (ja kouluttajalle). Voit aloittaa ajon jo nyt.');
        if (G.puhe) G.puhe.hello();
      } else if (st === 'virhe') crewStatus('Yhteysvirhe' + (x ? ': ' + String(x).replace(/\.$/, '') : '') + '.');
      else if (st === 'yhdistetaan') crewStatus('Yhdistetään…');
    });
  }
  function crewHello() {
    clearTimeout(G.crew.helloT);
    if (!isFollower() || !G.crew.link) return;
    G.crew.link.send('hei', {});
    if (!G.crew.started) G.crew.helloT = setTimeout(crewHello, 2000);
  }
  function setCrewRole(v, keepCode) {   // keepCode: ruorimiehen entinen istuntokoodi alueen vaihdon jälkeen (resumeCrew)
    if (G.crew.link) { if (isFollower()) G.crew.link.send('pois', {}); G.crew.link.close(); G.crew.link = null; }
    voiceClose();
    clearTimeout(G.crew.helloT);
    G.crew.role = v; G.crew.started = false; G.crew.peer = false; G.crew.conn = '';
    $('crewHelm').hidden = v !== 'helm'; $('crewNav').hidden = v !== 'nav' && v !== 'koul'; $('crewVoiceRow').hidden = v === 'solo';
    setText($('crewNavHint'), v === 'koul' ? 'Kouluttaja seuraa ajoa navigoijan plotterilla, tutkalla ja 3D-näkymällä ilman säätöjä. Paneelista käynnistetään häiriöt, merkinnät purkuun ja tauko. Alue, reitti, aika ja ajo tulevat ruorimiehen laitteelta.' :
      'Navigoijalla ovat plotteri ja tutka säätöineen, komennot annetaan ruorimiehelle puheella. Alue, reitti, aika ja ajo tulevat ruorimiehen laitteelta.');
    $('start').classList.toggle('crew-nav', v === 'nav' || v === 'koul'); $('start').classList.toggle('crew-helm', v === 'helm');
    if (v === 'helm') { var code = keepCode ? root.Miehisto.cleanCode(keepCode) : root.Miehisto.newCode(); setText($('crewCode'), code); crewOpen(code); }
    if (v === 'nav' || v === 'koul') { crewStatus(''); try { $('crewIn').focus(); } catch (e) {} }
    updateCrewBadge(); voiceUi();
  }
  function crewJoin() {
    var code = root.Miehisto.cleanCode($('crewIn').value);
    $('crewIn').value = code;
    if (code.length < 4) { crewStatus('Syötä ruorimiehen laitteella näkyvä istuntokoodi.'); return; }
    crewOpen(code);
  }
  function crewGameClass() { $('game').classList.toggle('crew-nav', isNav()); $('game').classList.toggle('crew-helm', isHelm()); $('game').classList.toggle('crew-koul', isKoul()); $('koulPanel').hidden = !isKoul();
    if (isKoul() && root.innerWidth < 700 && !G.koulPanelInit) { G.koulPanelInit = true; $('koulPanel').classList.add('min'); $('koulHead').setAttribute('aria-expanded', 'false'); }   // puhelimessa paneeli alkaa pienennettynä
  }
  function updateCrewBadge() {
    var b = $('crewBadge'); if (!b) return;
    if (G.crew.role === 'solo' || G.mode === 'start') { b.hidden = true; return; }
    var now = performance.now(), c = G.crew, ok = c.conn === 'yhdistetty', t, live;
    if (isKoul()) {
      var h = ok && c.lastRx && now - c.lastRx < 4000, n = ok && c.navRx && now - c.navRx < 7000;
      live = h; t = 'Koul. ' + c.code + (h ? '' : ' · ei ruorimiestä') + (n ? '' : ' · ei navigoijaa');
    } else {
      live = ok && c.lastRx && now - c.lastRx < (isNav() ? 4000 : 7000);
      t = (isHelm() ? 'Ruorimies ' : 'Navigoija ') + c.code + (live ? (isHelm() ? ' · navigoija mukana' : ' · yhteys') : (isHelm() ? ' · ei navigoijaa' : ' · ei yhteyttä'));
      if (ok && c.koulRx && now - c.koulRx < 8000) t += ' · kouluttaja';
    }
    setText(b, t); b.classList.toggle('warn', !live); b.hidden = false;
  }
  // Alue miehistötilassa (2.1.2027): ruorimiehen alue kulkee tervetuloviestissä ('tervetuloa') ja ajon alkutiedoissa ('aloita'). Jos navigoijan tai
  // kouluttajan laitteessa on toinen alue, laite vaihtaa alueen (sivu latautuu uudelleen) ja liittyy samaan istuntoon itse. Viesti ilman aluetta tulee
  // vanhemmasta versiosta, jossa alue on aina Näsijärvi. Palauttaa true, kun alue on sama ja ajon voi aloittaa.
  function crewAreaOk(d) {
    var id = d && d.alue ? String(d.alue) : AL.OLETUS;
    if (id === ALUE.id) return true;
    if (!AL.kelpaa(id)) { crewStatus('Ruorimiehen alue (' + id + ') puuttuu tästä versiosta. Lataa sivu uudelleen ja liity uudelleen.'); return false; }
    if (G.areaSwitch && G.areaSwitch.id === id && Date.now() - G.areaSwitch.t < 20000) { crewStatus('Alueen vaihto ruorimiehen alueeksi (' + AL.ALUEET[id].nimi + ') ei onnistunut. Valitse alue aloitusnäytöltä yksin-tilassa ja liity sitten uudelleen.'); return false; }
    crewStatus('Ruorimiehen alue on ' + AL.ALUEET[id].nimi + '. Vaihdetaan alue ja liitytään uudelleen…');
    switchArea(id);
    return false;
  }
  // Ruorimies: ajon tiedot navigoijalle ja kouluttajalle (ajon alussa ja liityttäessä kesken ajon)
  function crewSendStart() {
    if (!isHelm() || !G.crew.link || !G.S) return;
    var rex = G.ex !== 'h1' && G.ex !== 'free' ? G.stored.filter(function (x) { return x.id === G.ex; })[0] || null : null;
    G.crew.logSent = 0;
    G.crew.link.send('aloita', { id: G.crew.runId, alue: ALUE.id, ex: G.ex, rex: rex, dir: G.dir, targetKn: G.targetKn, clockMs: G.S.clockMs, wx: G.weather, moon: G.moon, wf: G.windFrom, ws: G.windSpeed, fog: G.fogKm });
  }
  function crewSnap() { var S = G.S, o = {}; for (var k in S) { var v = S[k]; if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') o[k] = v; } return o; }
  function crewSendState(now) {
    var c = G.crew; if (!c.link || !c.link.isReady() || now - c.lastStateT < 200) return; c.lastStateT = now;
    var S = G.S, log = S.cmdLog.length > c.logSent ? S.cmdLog.slice(c.logSent) : null; c.logSent = S.cmdLog.length;
    var gb = $('groundBanner').hidden ? null : [$('groundTitle').textContent, $('groundText').textContent];
    c.link.send('tila', { id: c.runId, s: crewSnap(), o: [G.origin.e, G.origin.n], fr: !!G.frozen, p: !!G.paused, gb: gb, log: log, sp: ownSpotMsg(), hz: G.hairio, fg: G.fogKm });
  }
  // Navigoija: mittarien säädöt ruorimiehelle muuttuessaan (ja vähintään 3 s välein, josta ruorimies näkee yhteyden olevan auki)
  function crewSendInstr(now) {
    var c = G.crew; if (!c.link || !c.link.isReady() || now - c.lastInstrT < 300) return; c.lastInstrT = now;
    var r = G.radar ? G.radar.lue() : null;
    var m = { pl: G.pl.mirrorState(), ra: r ? { a: r.alue, e: r.ebl, v: r.vrm, o: r.offset, u: r.suuntaYlos, ev: r.ev, sea: r.sea, vi: r.viritys } : null, i: G.instr, sp: ownSpotMsg() };
    var js = JSON.stringify(m); if (js === c.sentInstr && now - c.lastInstrFull < 3000) return;
    c.sentInstr = js; c.lastInstrFull = now; c.link.send('mittarit', m);
  }
  function onCrewMsg(m) {
    var c = G.crew, now = performance.now();
    if (m.t === 'rtc') { if (G.puhe) G.puhe.onSignal(m.r, m.d); return; }
    if (isHelm()) {
      if (m.r === 'koul') {
        if (m.t === 'hei') { if (!c.koulRx) crewStatus('Kouluttaja liittyi.'); c.koulRx = now; c.link.send('tervetuloa', { alue: ALUE.id }); if (G.mode === 'run' || G.mode === 'loading') crewSendStart(); }
        else if (m.t === 'pois') { c.koulRx = 0; crewStatus('Kouluttaja poistui istunnosta.'); }
        else { c.koulRx = now; onKoulMsg(m); }
        return;
      }
      c.lastRx = now;
      if (m.t === 'hei') { if (!c.peer) crewStatus('Navigoija liittyi.'); c.peer = true; c.link.send('tervetuloa', { alue: ALUE.id }); if (G.mode === 'run' || G.mode === 'loading') crewSendStart(); }
      else if (m.t === 'pois') { c.peer = false; c.lastRx = 0; crewStatus('Navigoija poistui istunnosta.'); }
      else if (m.t === 'mittarit') { c.peer = true; onCrewInstr(m.d); }
      else if (m.t === 'tutkapurku') mergeDebrief(m.d, null, m.d.r);
      else if (m.t === 'nakyvyys') onFogMsg(m.d);
    } else if (isFollower()) {
      if (m.r === 'nav') { if (isKoul() && m.t === 'mittarit') { c.navRx = now; onCrewInstr(m.d, 'nav'); } else if (isKoul() && m.t === 'tutkapurku') mergeDebrief(m.d, null, m.d.r); return; }   // kouluttaja peilaa navigoijan mittarit
      if (m.r === 'koul') { if (isNav() && m.t === 'hairio') onFaultMsg(m.d); return; }
      c.lastRx = now;
      if (m.t === 'tervetuloa') { if (!crewAreaOk(m.d)) return; if (!c.started) crewStatus('Liitytty istuntoon ' + c.code + '. Odotetaan, että ruorimies aloittaa ajon.'); }
      else if (m.t === 'aloita') crewStartFrom(m.d);
      else if (m.t === 'purku') mergeDebrief(m.d, m.d.an, null);
      else if (m.t === 'tila' && m.d.id === c.runId && (G.mode === 'run' || G.mode === 'loading')) onCrewState(m.d);
      else if (m.t === 'loppu' && m.d.id === c.runId && G.mode !== 'debrief' && G.mode !== 'start') {
        if (G.rec) { G.rec.collisions = m.d.col || []; G.rec.groundings = m.d.gr || []; if (m.d.fin) G.rec.finished = true; }
        endRun(m.d.why);
      }
    }
  }
  function onCrewInstr(m, spotId) {
    if (!m || !G.pl || (G.mode !== 'run' && G.mode !== 'loading')) return;
    if (m.pl) G.pl.applyMirror(m.pl);
    if (m.sp) applyPeerSpot(m.sp, spotId);
    if (m.ra && G.radar) {
      var r = G.radar.lue();
      if (r.alue !== m.ra.a) G.radar.asetaAlue(m.ra.a);
      if (r.suuntaYlos !== m.ra.u) G.radar.asetaSuuntaYlos(m.ra.u);
      if (r.offset !== m.ra.o) G.radar.asetaOffset(m.ra.o);
      if (r.ev !== m.ra.ev) G.radar.asetaEV(m.ra.ev);
      if (m.ra.sea != null && r.sea !== m.ra.sea && G.radar.asetaSea) G.radar.asetaSea(m.ra.sea);
      if (m.ra.vi && r.viritys !== m.ra.vi) G.radar.asetaViritys(m.ra.vi);   // viritys peilataan navigoijalta (ei tallenneta omiin asetuksiin)
      if (Math.abs(r.ebl - m.ra.e) > 0.05) G.radar.asetaEBL(m.ra.e);
      if (Math.abs(r.vrm - m.ra.v) > 1e-4) G.radar.asetaVRM(m.ra.v);
    }
    if ((m.i === 'plot' || m.i === 'radar') && G.instr !== m.i && G.disp === 'both') { G.instr = m.i; applyPanes(); sizeViews(); }
  }
  // Navigoija ja kouluttaja: ajo alkaa ruorimiehen tiedoilla (sama reitti, suunta ja kellonaika)
  function crewStartFrom(d) {
    var c = G.crew;
    if (!d || (d.id === c.runId && (G.mode === 'run' || G.mode === 'loading'))) return;
    if (!crewAreaOk(d)) return;   // eri alue: laite vaihtaa alueen ja liittyy uudelleen, ja ajo alkaa seuraavasta aloitusviestistä
    c.started = true; clearTimeout(c.helloT); c.runId = d.id;
    G.remoteEx = d.rex || null; G.ex = d.ex || defaultEx(); G.dir = d.dir === 'rev' ? 'rev' : 'fwd'; if (d.targetKn) G.targetKn = Number(d.targetKn); G.crewClock = d.clockMs; if (d.wx) G.weather = d.wx; if (d.moon) G.moon = d.moon; if (d.ws != null) { G.windFrom = Number(d.wf) || 0; G.windSpeed = Number(d.ws) || 0; }
    if (fogOk(d.fog)) applyFog(Number(d.fog));   // sama näkyvyys kuin ruorimiehellä (1.1.2027)
    startRun();
  }
  function onCrewState(d) {
    var c = G.crew, now = performance.now();
    if (G.S && d.o && (d.o[0] !== G.origin.e || d.o[1] !== G.origin.n)) { crewRebase(d.o); c.snap = null; }
    c.prev = c.snap; c.prevT = c.snapT; c.snap = d; c.snapT = now;
    if (d.log && G.S) d.log.forEach(function (e) { G.S.cmdLog.push(e); });
    var wasP = G.paused; G.frozen = !!d.fr; G.paused = !!d.p; if (wasP !== G.paused && G.mode === 'run') toast(G.paused ? 'Tauko' : 'Jatkuu', 1200);   // navigoijalle ja kouluttajalle näkyvä merkki tauosta
    if (d.sp) applyPeerSpot(d.sp, isKoul() ? 'helm' : null);
    if (fogOk(d.fg) && Number(d.fg) !== G.fogKm && now - G.fogT > 1500) applyFog(Number(d.fg));   // ruorimiehen näkyvyys on yhteinen; oma tuore muutos saa ensin ehtiä ruorimiehelle
    if (d.hz && now - G.hairioT > 1500 && JSON.stringify(d.hz) !== JSON.stringify(G.hairio)) { G.hairio = d.hz; applyFaults(); koulPanelUi(); }   // ruorimiehen tila on ratkaiseva (myös kesken ajon liityttäessä)
    if (d.gb) { setText($('groundTitle'), d.gb[0]); setText($('groundText'), d.gb[1]); $('groundBanner').hidden = false; }
    else if (!$('groundBanner').hidden) $('groundBanner').hidden = true;
  }
  // Näkyvyys (sumu) miehistötilassa, 1.1.2027: aiemmin jokaisella laitteella oli oma arvonsa, joten ruorimies saattoi ajaa sumussa ja navigoija
  // nähdä selkeän sään. Nyt ruorimiehen arvo on yhteinen: se kulkee ajon alkutiedoissa ('aloita') ja tilaviestissä ('tila'). Navigoijan tai kouluttajan
  // valikosta tekemä muutos lähetetään ruorimiehelle ('nakyvyys'), joka ottaa sen käyttöön, kirjaa sen lokiin ja välittää kaikille.
  function fogOk(v) { return v != null && root.Google3D.SETTINGS.fogLevelsKm.indexOf(Number(v)) >= 0; }
  function applyFog(km) { G.fogKm = km; if (G.view) G.view.setFogKm(km); updateMenuLabels(); }
  function userFog(km) {
    applyFog(km); G.fogOma = km; G.fogT = performance.now(); savePrefs();
    if (isFollower()) { if (G.crew.link) G.crew.link.send('nakyvyys', { km: km }); return; }   // loki kirjataan ruorimiehen laitteella
    if (G.S && G.mode === 'run') logCustom('nakyvyys', km);
  }
  function onFogMsg(d) {   // ruorimies: navigoija tai kouluttaja muutti näkyvyyttä
    if (!d || !fogOk(d.km) || Number(d.km) === G.fogKm) return;
    applyFog(Number(d.km));
    if (G.S && G.mode === 'run') logCustom('nakyvyys', G.fogKm);
  }
  function crewRebase(o) {   // ruorimiehen vapaassa ajossa siirtämä maailman origo (maybeRebase)
    var dx = o[0] - G.origin.e, dy = o[1] - G.origin.n;
    G.origin.e = o[0]; G.origin.n = o[1]; P.setOrigin(G.origin.e, G.origin.n);
    G.S.x -= dx; G.S.y -= dy; G.trail = [];
    root.Merkit.rebase(); G.view.rebase(); G.pl.rebase(); root.Pohja.clear(); G.lastMerkitLoad = { x: 1e9, y: 1e9 }; G.lastBoatLoad = { x: 1e9, y: 1e9 };
  }

  // ---------- kouluttaja: häiriöt, merkinnät ja tauko (testiversio) ----------
  // Häiriöiden tila G.hairio = { kohina, heikko, tutka, plotteri: true/false, suunta: asteet (0 = ei virhettä), ilm: { häiriö: true } }.
  // Kouluttaja lähettää muutoksen kaikille ('hairio'), ruorimies kirjaa sen komentolokiin ja lähettää tilan 'tila'-viestissä, jolloin myöhemmin
  // liittyvä navigoija saa saman tilan. Häiriö vaikuttaa ruorimiehen ja navigoijan laitteisiin. Kouluttajan oma näkymä pysyy ehjänä, ja hänen
  // mittareissaan näkyy, mikä miehistön laitteissa on vialla. Ilmoitettu vika (ilm) näkyy miehistön laitteessa vikailmoituksena, muuten vika on hiljainen.
  function faultOn(v) { return v === true || (typeof v === 'number' && v !== 0); }
  function faultText(k, v) { return k === 'suunta' ? 'Tutkan suuntavirhe ' + (v > 0 ? '+' : '') + v + '°' : FAULTS[k]; }
  function faultList(h, keys, onlyIlm) {
    return keys.filter(function (k) { return faultOn(h[k]) && (!onlyIlm || (h.ilm && h.ilm[k])); }).map(function (k) { return faultText(k, h[k]); });
  }
  function applyFaults() {
    var h = G.hairio || {}, own = isKoul() ? {} : h;
    if (G.radar) G.radar.asetaHairio({ kohina: own.kohina ? 0.7 : 0, heikko: own.heikko ? 0.85 : 0, suuntavirhe: Number(own.suunta) || 0, pois: !G.radarOn || !!own.tutka });
    $('plotFault').hidden = !own.plotteri;
    // vikailmoitukset mittareissa: kouluttajalle kaikki miehistön viat, miehistölle ilmoitetut
    var rk = ['kohina', 'heikko', 'suunta', 'tutka'], tr = faultList(h, rk, !isKoul()), tp = faultList(h, ['plotteri'], !isKoul()), pre = isKoul() ? 'Miehistöllä: ' : 'VIKA: ';
    setText($('faultTagR'), tr.length ? pre + tr.join(', ').toLowerCase() : ''); $('faultTagR').hidden = !tr.length;
    setText($('faultTagP'), tp.length ? pre + tp.join(', ').toLowerCase() : ''); $('faultTagP').hidden = !tp.length;
  }
  function onFaultMsg(d) {
    if (!d || !FAULTS[d.k]) return;
    var v = d.k === 'suunta' ? Math.max(-45, Math.min(45, Math.round(Number(d.v) || 0))) : !!d.v, was = G.hairio[d.k], wasIlm = !!(G.hairio.ilm && G.hairio.ilm[d.k]);
    G.hairio = Object.assign({}, G.hairio); G.hairio.ilm = Object.assign({}, G.hairio.ilm); G.hairio[d.k] = v; G.hairio.ilm[d.k] = !!d.ilm && faultOn(v); G.hairioT = performance.now();
    applyFaults(); koulPanelUi();
    if (isHelm() && G.S && G.mode === 'run' && d.log !== false) logCustom('hairio', { k: d.k, v: v, ilm: !!d.ilm });
    // vikailmoitus miehistölle; korjauksesta ilmoitetaan vain, jos vika oli ilmoitettu (hiljaisesta viasta miehistö ei tiennyt)
    if (!isKoul() && d.log !== false) { if (faultOn(v) && d.ilm) toast('Vika: ' + faultText(d.k, v).toLowerCase(), 3500); else if (!faultOn(v) && wasIlm) toast('Korjattu: ' + FAULTS[d.k].toLowerCase(), 3500); }
    return was;
  }
  function onKoulMsg(m) {   // ruorimies
    if (m.t === 'hairio') onFaultMsg(m.d);
    else if (m.t === 'merkinta' && G.S && G.mode === 'run' && MARKS[m.d.v]) logCustom('merkinta', m.d.v);
    else if (m.t === 'tauko' && G.mode === 'run' && !!m.d.p !== !!G.paused) togglePause();
    else if (m.t === 'nakyvyys') onFogMsg(m.d);
  }
  function koulSend(t, d) { if (G.crew.link) G.crew.link.send(t, d); }
  function koulSetFault(k, v, quiet) {
    if (G.mode !== 'run') return;
    var d = { k: k, v: v, ilm: $('koulIlm').checked, log: !quiet };
    onFaultMsg(d); koulSend('hairio', d);
    if (!quiet) toast(faultText(k, v) + (faultOn(v) ? ' päälle' : ' pois') + (d.ilm && faultOn(v) ? ', näkyy miehistölle' : faultOn(v) ? ', hiljainen vika' : ''), 1800);
  }
  function koulFault(k) { koulSetFault(k, !faultOn(G.hairio && G.hairio[k])); }
  // Suuntavirheen säätö: muutos näkyy heti, kirjaus purkuun vasta, kun säätö on pysähtynyt 1,5 s
  function koulSuunta(delta) {
    var v = delta === 0 ? 0 : Math.max(-45, Math.min(45, (Number(G.hairio.suunta) || 0) + delta));
    koulSetFault('suunta', v, true);
    clearTimeout(koulSuunta._t); koulSuunta._t = setTimeout(function () { koulSetFault('suunta', Number(G.hairio.suunta) || 0, false); }, 1500);
  }
  function koulMark(v) { if (G.mode !== 'run') return; koulSend('merkinta', { v: v }); toast('Merkintä: ' + MARKS[v], 1200); }
  function koulTick(now) {   // kouluttajan paneeli: käskyloki ja yhteyden ylläpito
    var c = G.crew;
    if (c.link && now - c.aliveT > 3000) { c.aliveT = now; c.link.send('elossa', {}); }
    if (now - c.logT < 500) return; c.logT = now;
    koulPanelUi(); updateCrewBadge();
    var lg = G.S ? G.S.cmdLog : [], rows = [], t0 = G.rec ? G.rec.t0 || 0 : 0;
    for (var i = lg.length - 1; i >= 0 && rows.length < 8; i--) {
      var e = lg[i]; if (e.kind === 'lever0' || e.kind === 'valonheitin' || e.kind === 'evpiste' || e.kind === 'tutkaevpiste') continue;
      rows.push('<li><span>' + H.mmss(e.t - t0) + '</span> ' + esc(cmdLabel(e)) + '</li>');
    }
    var html = rows.join('') || '<li class="dim">Ei vielä käskyjä.</li>';
    if (c.logHtml !== html) { c.logHtml = html; $('koulLog').innerHTML = html; }
  }
  function koulPanelUi() {
    var h = G.hairio || {}, sv = Number(h.suunta) || 0;
    Array.prototype.forEach.call(doc.querySelectorAll('#koulFaults button'), function (b) { b.setAttribute('aria-pressed', h[b.getAttribute('data-k')] ? 'true' : 'false'); });
    setText($('koulSuuntaV'), (sv > 0 ? '+' : '') + sv + '°'); $('koulSuuntaV').classList.toggle('on', sv !== 0);
    setText($('koulPause'), G.paused ? 'Jatka (kaikille)' : 'Tauko kaikille');
  }
  // Radiolähetys (VHF): pidä pohjassa (nappi tai T-näppäin)
  function bindPtt(btn) {
    function down(e) { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (x) {} vhf(true); }
    function up() { vhf(false); }
    btn.addEventListener('pointerdown', down); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  function vhf(on) {
    if (G.crew.role === 'solo' || !G.puhe) return;
    if (on && !G.puhe.status().started) { voiceOpen(true); return; }
    G.puhe.setPtt(on);
  }
  function bindKoul() {
    Array.prototype.forEach.call(doc.querySelectorAll('#koulFaults button'), function (b) { b.addEventListener('click', function () { koulFault(b.getAttribute('data-k')); }); });
    Array.prototype.forEach.call(doc.querySelectorAll('#koulSuunta button'), function (b) { b.addEventListener('click', function () { koulSuunta(Number(b.getAttribute('data-d'))); }); });
    Array.prototype.forEach.call(doc.querySelectorAll('#koulMarks button'), function (b) { b.addEventListener('click', function () { koulMark(b.getAttribute('data-v')); }); });
    $('koulPause').addEventListener('click', function () { if (G.mode === 'run') koulSend('tauko', { p: !G.paused }); });
    $('koulHead').addEventListener('click', function () { var p = $('koulPanel'); p.classList.toggle('min'); $('koulHead').setAttribute('aria-expanded', p.classList.contains('min') ? 'false' : 'true'); });
    Array.prototype.forEach.call(doc.querySelectorAll('#koulVoice button'), function (b) { b.addEventListener('click', function () { if (G.puhe) G.puhe.setMode(b.getAttribute('data-v')); else voiceOpen(true); voiceUi(); }); });
    $('koulNavOnly').addEventListener('change', function () { if (G.puhe) G.puhe.setMode(G.puhe.status().mode, $('koulNavOnly').checked); voiceUi(); });
    $('voiceBtn').addEventListener('click', function () {
      if (!G.puhe || !G.puhe.status().started) { voiceOpen(true); return; }
      G.puhe.setMuted(!G.puhe.status().muted);
    });
    bindPtt($('vhfBtn')); bindPtt($('koulVhf'));
    doc.addEventListener('keyup', function (e) { if (e.key === 't' || e.key === 'T') vhf(false); });
    root.addEventListener('blur', function () { vhf(false); });
  }

  // ---------- puheyhteys (testiversio, puhe.js) ----------
  function voiceOpen(force) {
    if (G.crew.role === 'solo' || !root.Puhe || (!force && !$('crewVoice').checked)) return;
    if (!G.puhe) G.puhe = root.Puhe.create({ role: G.crew.role, send: function (t, d) { return G.crew.link ? G.crew.link.send(t, d) : false; }, ice: root.Miehisto.iceServers(), onChange: voiceUi });
    G.puhe.start().then(function (ok) { if (ok && G.crew.link && G.crew.link.isReady()) G.puhe.hello(); });
  }
  function voiceClose() { if (G.puhe) { G.puhe.stop(); G.puhe = null; } voiceUi(); }
  function voiceUi() {
    var st = G.puhe ? G.puhe.status() : null, others = ['helm', 'nav', 'koul'].filter(function (r) { return r !== G.crew.role; });
    var parts = others.map(function (r) { var s = st && st.peers[r]; return ROLE_NAMES[r].toLowerCase() + (s === 'yhdistetty' ? ' ✓' : s ? ' …' : ' –'); });
    var txt = !st ? 'Puhe ei käytössä.' : st.err ? st.err : !st.started ? 'Odotetaan mikrofonilupaa…' : 'Puhe: ' + parts.join(', ');
    setText($('crewVoiceSt'), G.crew.role === 'solo' ? '' : txt);
    var vb = $('voiceBtn'), on = !!(st && st.started), any = on && others.some(function (r) { return st.peers[r] === 'yhdistetty'; });
    vb.hidden = G.crew.role === 'solo' || isKoul();
    setText(vb, !on ? 'Puhe ✕' : st.muted ? 'Mikki ✕' : 'Mikki ✓');
    vb.setAttribute('aria-label', !on ? 'Puhe ei käytössä, avaa puheyhteys' : st.muted ? 'Mikrofoni mykistetty, avaa' : 'Mikrofoni päällä, mykistä');
    vb.setAttribute('aria-pressed', on && !st.muted ? 'true' : 'false'); vb.classList.toggle('warn', !any); vb.title = txt;
    // radiolähetys: oma lähetys napissa, muiden lähetys yläpalkin ilmoituksena
    var vh = $('vhfBtn'), tx = !!(st && st.ptt), rx = st ? st.vhf : [];
    vh.hidden = G.crew.role === 'solo' || isKoul();
    vh.classList.toggle('tx', tx); $('koulVhf').classList.toggle('tx', tx);
    setText($('koulVhf'), tx ? 'Lähetetään radiolla…' : 'Radio (VHF): pidä pohjassa');
    var ind = $('vhfInd'); ind.hidden = !rx.length; if (rx.length) setText(ind, 'VHF: ' + rx.map(function (r) { return ROLE_NAMES[r].toLowerCase(); }).join(', '));
    if (isKoul()) {
      setText($('koulVoiceSt'), txt);
      Array.prototype.forEach.call(doc.querySelectorAll('#koulVoice button'), function (b) { b.setAttribute('aria-pressed', st && st.started && st.mode === b.getAttribute('data-v') ? 'true' : 'false'); });
      $('koulNavOnly').checked = !!(st && st.navOnly);
    }
  }
  function wrapDeg(d) { return ((d + 180) % 360 + 360) % 360 - 180; }
  // Navigoija: aluksen tila viimeisimmästä viestistä, liike jatketaan viestien välillä edellisen ja viimeisimmän viestin nopeudella ja pehmennetään
  function crewApply(dt) {
    var c = G.crew, S = G.S, sn = c.snap; if (!sn) return;
    var s = sn.s, age = Math.min(1.5, (performance.now() - c.snapT) / 1000), vx = 0, vy = 0, vh = 0;
    if (c.prev && c.snapT > c.prevT) { var pd = (c.snapT - c.prevT) / 1000, ps = c.prev.s; if (pd > 0.05 && pd < 3) { vx = (s.x - ps.x) / pd; vy = (s.y - ps.y) / pd; vh = wrapDeg(s.hdg - ps.hdg) / pd; } }
    if (G.frozen || G.paused) { vx = vy = vh = 0; }
    var tx = s.x + vx * age, ty = s.y + vy * age, th = s.hdg + vh * age, k = Math.min(1, dt * 6), sf = s.speedFactor || 0;
    for (var key in s) if (key !== 'x' && key !== 'y' && key !== 'hdg' && key !== 't' && key !== 'clockMs') S[key] = s[key];
    if (Math.hypot(tx - S.x, ty - S.y) > 60) { S.x = tx; S.y = ty; S.hdg = ((th % 360) + 360) % 360; }
    else { S.x += (tx - S.x) * k; S.y += (ty - S.y) * k; S.hdg = ((S.hdg + wrapDeg(th - S.hdg) * k) % 360 + 360) % 360; }
    S.t = s.t + age * sf; S.clockMs = s.clockMs + age * sf * 1000;
    if (G.rec && S.t - c.recT >= H.SETTINGS.sampleSec) { c.recT = S.t; G.rec.sample(S, inFairwayNow(S), root.Pohja.near(S.x, S.y)); }
  }

  // ---------- keskeytys ja purku ----------
  function endRun(why) {
    if (G.mode === 'debrief') return;
    clearTimeout(G.endTimer);
    G.mode = 'debrief'; G.frozen = true;
    if (G.ext === 'google') setExtView(false);
    if (G.view && G.view.isBino()) { G.view.setBinoculars(false); binoUi(false); }
    if (G.radar) G.radar.vapautaRuudut();     // tutkan ruudukko (enintään noin 39 Mt) vapautetaan, uusi ajo rakentaa sen uudelleen
    if (G.rec) { G.rec.aborted = why === 'aborted'; G.rec.endMs = G.S.clockMs; }
    if (isHelm() && G.crew.link) G.crew.link.send('loppu', { id: G.crew.runId, why: why, col: G.rec ? G.rec.collisions : [], gr: G.rec ? G.rec.groundings : [], fin: !!(G.rec && G.rec.finished) });
    if (isFollower()) { G.crew.started = false; G.crew.snap = G.crew.prev = null; }
    $('groundBanner').hidden = true; $('toast').hidden = true; $('menu').hidden = true;
    $('game').hidden = true; $('debrief').hidden = false;
    var an = H.analyze(G.rec, G.S); root.__analysis = an;
    radarStats(an);
    G.dbAn = an; G.dbWhy = why;
    // Miehistötila (testiraportti 2.11.2026: luvut erosivat laitteittain): purun luvut lasketaan ruorimiehen tallenteesta, ja tutkan käyttö navigoijan laitteesta
    if (isHelm() && G.crew.link) G.crew.link.send('purku', { id: G.crew.runId, an: debriefShare(an) });
    if (isNav() && G.crew.link) G.crew.link.send('tutkapurku', { id: G.crew.runId, r: radarPart(an) });
    renderDebrief(an, why);
    requestAnimationFrame(function () { renderDebriefMap(an); });
  }

  var RADAR_KEYS = ['radarUsed', 'radarVisSec', 'radarVisPct', 'radarMainSec', 'radarMainPct', 'radarOffSec'];
  function radarPart(an) { var o = {}; RADAR_KEYS.forEach(function (k) { o[k] = an[k]; }); return o; }
  function debriefShare(an) { var o = {}; for (var k in an) if (k !== 'cmdLog' && RADAR_KEYS.indexOf(k) < 0) o[k] = an[k]; return o; }
  // Toisen laitteen purkutiedot omaan purkuun: an2 = ruorimiehen analyysi (komentoloki pysyy omana, sama kaikilla), r = navigoijan tutkan käyttö
  function mergeDebrief(d, an2, r) {
    if (G.mode !== 'debrief' || !G.dbAn || !d || d.id !== G.crew.runId) return;
    var an = G.dbAn, k;
    if (an2) for (k in an2) an[k] = an2[k];
    if (r) for (k in r) an[k] = r[k];
    renderDebrief(an, G.dbWhy); renderDebriefMap(an);
  }
  // Tutkan käyttö purkua varten: kuinka suuren osan ajasta tutka oli näkyvissä (päällä ja ruudulla) ja kuinka paljon sitä katsottiin suurena ruutuna
  function radarStats(an) {
    an.radarUsed = G.disp !== 'plot'; an.radarVisSec = 0; an.radarVisPct = null; an.radarMainSec = 0; an.radarMainPct = null; an.radarOffSec = 0;
    if (!an.radarUsed || !an.ok || !(an.timeSec > 0)) return;
    an.radarVisSec = Math.min(an.timeSec, G.radarSec); an.radarMainSec = Math.min(an.radarVisSec, G.radarMainSec);
    an.radarVisPct = an.radarVisSec / an.timeSec * 100; an.radarMainPct = an.radarMainSec / an.timeSec * 100;
    var ev = G.rec.radar || [], t0 = G.rec.t[0], tEnd = G.rec.t[G.rec.t.length - 1], off = 0;
    for (var i = 0; i < ev.length; i++) {
      if (!ev[i].on) { var tn = i + 1 < ev.length ? ev[i + 1].t : tEnd; off += Math.max(0, Math.min(tn, tEnd) - Math.max(ev[i].t, t0)); }
    }
    an.radarOffSec = off;
  }
  function cmdLabel(c) {
    if (c.kind === 'hairio') { var hv = c.value.v != null ? c.value.v : c.value.on; return 'Kouluttaja: ' + (faultOn(hv) ? faultText(c.value.k, hv).toLowerCase() + (c.value.ilm ? ' (näkyi miehistölle)' : ' (hiljainen)') : (FAULTS[c.value.k] || c.value.k).toLowerCase() + ' pois'); }
    if (c.kind === 'tauko') return c.value ? 'Tauko' : 'Jatkuu';
    if (c.kind === 'merkinta') return 'Kouluttajan merkintä: ' + (MARKS[c.value] || c.value);
    if (c.kind === 'tutka') return c.value ? 'Tutka päälle' : 'Tutka pois';
    if (c.kind === 'tutkaviritys') return c.value ? 'Tutkan viritys: hyvä' : 'Tutkan viritys: huono';
    if (c.kind === 'ebl') return 'Plotterin EBL ' + pad3(c.value) + '° T';
    if (c.kind === 'vrm') return 'Plotterin VRM ' + fnum(c.value, 2) + ' mpk';
    if (c.kind === 'evpiste') return 'Plotterin EBL ' + pad3(c.value.ebl) + '° T ja VRM ' + fnum(c.value.vrm, 2) + ' mpk';
    if (c.kind === 'tutkaevpiste') return 'Tutkan EBL ' + pad3(c.value.ebl) + '° T ja VRM ' + fnum(c.value.vrm, 2) + ' mpk';
    if (c.kind === 'tutkaebl') return 'Tutkan EBL ' + pad3(c.value) + '° T';
    if (c.kind === 'tutkavrm') return 'Tutkan VRM ' + fnum(c.value, 2) + ' mpk';
    if (c.kind === 'tutkaoffset') return c.value ? 'Tutkan offset päälle' : 'Tutkan offset pois';
    if (c.kind === 'tutkasuunta') return c.value ? 'Tutka: suunta ylös (H UP)' : 'Tutka: pohjoinen ylös (N UP)';
    if (c.kind === 'tutkaev') return c.value ? 'Tutkan EBL ja VRM päälle' : 'Tutkan EBL ja VRM pois';
    if (c.kind === 'kiikari') return c.value.on ? 'Kiikari päälle, suunta ' + pad3(c.value.suunta) + '°' : 'Kiikari pois, suunta ' + pad3(c.value.suunta) + '°';
    if (c.kind === 'sea') return 'Tutka SEA ' + (c.value === -1 ? 'AUTO' : c.value === 0 ? 'pois' : c.value);
    if (c.kind === 'saa') return 'Sää päivittyi: ' + c.value;
    if (c.kind === 'nakyvyys') return c.value > 0 ? 'Näkyvyys: ' + String(c.value).replace('.', ',') + ' km' : 'Näkyvyys: selkeä';
    if (c.kind === 'google3d') return c.value ? 'Ulkonäkymä: Google 3D (testi)' : 'Ulkonäkymä: oma';
    if (c.kind === 'googlesatama') return c.value ? 'Satamat (Google 3D): Googlen omat' : 'Satamat (Google 3D): omat veneet';
    if (c.kind === 'eblvrm') return c.value ? 'Plotterin EBL ja VRM päälle' : 'Plotterin EBL ja VRM pois';
    return H.cmdText(c);
  }
  function updateMenuLabels() {
    $('mOrient').textContent = 'Plotteri: ' + (G.northUp ? 'pohjoinen ylös' : 'suunta ylös');
    $('mRaster').textContent = 'Plotterin pohja: ' + (G.raster ? 'rasterimerikartta' : 'vektorikartta');
    $('mFov').textContent = 'Kuvakulma: ' + G.fovDeg + '°';
    $('mTune').textContent = 'Tutkan viritys: ' + (G.radarTune === 'huono' ? 'huono' : 'hyvä');
    $('mGfx').textContent = 'Grafiikka: ' + (gfxNow() === 'light' ? 'kevyt' : 'täysi');
    $('mView').textContent = 'Ulkonäkymä: ' + (G.ext === 'google' ? 'Google 3D (testi)' : 'oma');
    $('mVis').textContent = 'Näkyvyys: ' + (G.fogKm > 0 ? String(G.fogKm).replace('.', ',') + ' km' : 'selkeä');
    $('mPort').textContent = 'Satamat (Google 3D): ' + (G.satama === 'google' ? 'Googlen omat' : 'omat veneet');
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function offsetText(m) {
    if (m == null) return '–';
    var a = Math.round(Math.abs(m));
    if (a === 0) return 'käännöspisteellä';
    return a + ' m ' + (m < 0 ? 'ennen' : 'jälkeen');
  }
  // Purku. Reitti on valinnainen: vapaassa ajossa (G.route == null) reittiin sidotut osat (poikkeama, käännökset) jäävät pois ja tilalle tulevat
  // ajetun matkan, nopeuksien, rannan ja matalikon etäisyyksien sekä väyläalueen ulkopuolella ajetun matkan tiedot.
  function renderDebrief(an, why) {
    var rt = G.route, S = G.S, h = [], free = !rt;
    $('dbTitle').textContent = 'Purku';
    var stat = why === 'finish' ? '<span class="pill ok">Perillä</span>' : why === 'ground' ? '<span class="pill bad">Pohjakosketus</span>' : why === 'collision' ? '<span class="pill bad">Törmäys</span>' : free ? '<span class="pill">Päättynyt</span>' : '<span class="pill">Keskeytetty</span>';
    $('dbStatus').innerHTML = (free ? 'Vapaa ajo' : esc(rt.nimi + (rt.kuvaus ? ': ' + rt.kuvaus : '') + (rt.reverse ? ' (käänteinen)' : ''))) + ' ' + stat;
    if (!an.ok) { $('dbBody').innerHTML = '<p>Ajoa ei ole tarpeeksi purettavaksi.</p>'; return; }
    // 5. yhteenveto
    h.push('<div class="db-sec"><h2>Yhteenveto</h2><div class="tblwrap"><table class="db"><tbody>' +
      '<tr><td>Kokonaisaika</td><td class="n" id="dbTime">' + H.mmss(an.timeSec) + '</td></tr>' +
      '<tr><td>Ajettu matka</td><td class="n" id="dbDist">' + fnum(an.distM / 1852, 2) + ' mpk' + (rt ? ' (reitti ' + fnum(rt.total / 1852, 2) + ' mpk)' : '') + '</td></tr>' +
      '<tr><td>Keskinopeus</td><td class="n">' + fnum(an.avgKn, 1) + ' kn</td></tr>' +
      (G.rec && G.rec.sea && G.rec.sea.hsMax >= 0.05 ? '<tr><td>Aallokko</td><td class="n">' + 'enintään ' + fnum(G.rec.sea.hsMax, 1) + ' m' + (G.rec.sea.slams ? ', aaltoiskuja ' + G.rec.sea.slams + ' (suurin ' + fnum(G.rec.sea.slamMax, 1) + ' g)' : '') + '</td></tr>' : '') +
      '<tr><td>Tuuli' + (G.wxLive ? ' (nykyinen sää)' : '') + '</td><td class="n">' + (G.S.windSpeed > 0 ? pad3(G.S.windFrom) + '° ' + fnum(G.S.windSpeed, 1) + ' m/s' : 'tyyni') + '</td></tr>' +
      (free ? '<tr><td>Suurin nopeus</td><td class="n">' + fnum(an.maxKn, 1) + ' kn</td></tr>' : '') +
      '<tr><td>Pohjakosketukset</td><td class="n">' + (an.groundings.length ? an.groundings.length + ' kpl' : 'ei yhtään') + '</td></tr>' +
      '<tr><td>Törmäykset esteisiin</td><td class="n" id="dbCrashCount">' + (an.crashCount ? an.crashCount + ' kpl' : 'ei yhtään') + '</td></tr>' +
      '<tr><td>Kosketukset esteisiin</td><td class="n" id="dbTouchCount">' + (an.touchCount ? an.touchCount + ' kpl' : 'ei yhtään') + '</td></tr>' +
      (an.plotterOffSec > 0 ? '<tr><td>Plotteri pois päältä</td><td class="n">' + H.mmss(an.plotterOffSec) + '</td></tr>' : '') +
      (an.radarUsed && an.radarVisPct != null ? '<tr><td>Tutka näkyvissä</td><td class="n">' + fnum(an.radarVisPct, 0) + ' % ajasta (' + H.mmss(an.radarVisSec) + ')</td></tr>' +
        '<tr><td class="dim">josta päänäkymänä tai omana ruutunaan</td><td class="n">' + fnum(an.radarMainPct, 0) + ' % ajasta (' + H.mmss(an.radarMainSec) + ')</td></tr>' : '') +
      (an.radarOffSec > 0 ? '<tr><td>Tutka pois päältä</td><td class="n">' + H.mmss(an.radarOffSec) + '</td></tr>' : '') +
      '</tbody></table></div></div>');
    // törmäykset ja kosketukset: laituri, aallonmurtaja, vesikivi, sillan pilari. Törmäys = nopeus 1,0 kn tai yli (ajo pysähtyi), kosketus = alle 1,0 kn (ajo jatkui)
    if (an.collisions && an.collisions.length) {
      var cr = an.collisions.map(function (c) {
        return '<tr><td>' + H.mmss(c.t) + '</td><td>' + (c.type === 'tormays' ? '<span class="pill bad">Törmäys</span>' : '<span class="pill">Kosketus</span>') + '</td><td>' + esc(root.Tormays.KIND_NAME[c.kind] || c.kind) + '</td><td class="n">' + fnum(c.kn, 1) + ' kn</td></tr>';
      }).join('');
      h.push('<div class="db-sec"><h2>Törmäykset ja kosketukset</h2><p class="dim">Törmäys on osuma nopeudella 1,0 kn tai yli, kosketus alle 1,0 kn nopeudella. Alus pysäytettiin kummassakin.</p>' +
        '<div class="tblwrap"><table class="db" id="dbCollisions"><thead><tr><th>Aika</th><th>Laji</th><th>Este</th><th class="n">Nopeus</th></tr></thead><tbody>' + cr + '</tbody></table></div></div>');
    }
    // 1. väyläalue
    if (free) {
      h.push('<div class="db-sec"><h2>Väylä</h2>' + (an.outsidePct == null ? '<p>Väyläalueen tietoa ei ollut saatavilla.</p>' :
        '<p id="dbOutside">Väyläalueen ulkopuolella ' + fnum(an.outsideM / 1852, 2) + ' mpk eli ' + fnum(an.outsidePct, 0) + ' % ajetusta matkasta. Väyläalueen sisällä ' + fnum(an.fairwayPct, 0) + ' % ajasta. <span class="dim">Väyläalue on Väyläviraston väyläaluepolygoni.' + (an.fairwayKnownPct < 95 ? ' Tieto oli ' + fnum(an.fairwayKnownPct, 0) + ' %:lla näytteistä.' : '') + '</span></p>') +
        '<p class="dim">Kuvassa sininen jälki on väyläalueella ja punainen sen ulkopuolella.</p></div>');
      var near = function (m, name) { return m ? '<tr><td>' + name + '</td><td class="n">' + Math.round(m.m) + ' m</td><td>ajan ' + H.mmss(m.t) + ' kohdalla</td></tr>' : '<tr><td>' + name + '</td><td class="n">yli 290 m</td><td></td></tr>'; };
      h.push('<div class="db-sec"><h2>Etäisyys rantaan ja matalikkoon</h2><div class="tblwrap"><table class="db" id="dbNear"><tbody>' + near(an.minShore, 'Lähin rantaviiva') + near(an.minShoal, 'Lähin alle 2 m:n syvyysalue') + '</tbody></table></div></div>');
      var arf = an.aids.map(function (a) {
        return '<tr><td>' + esc(a.nimi || a.numero) + '</td><td>' + esc(a.tyyppi || '') + '</td><td class="n">' + Math.round(a.minD) + ' m</td><td>' + (a.side > 0 ? 'oikealla' : 'vasemmalla') + '</td></tr>';
      }).join('');
      h.push('<div class="db-sec"><h2>Sivuutetut turvalaitteet</h2><p class="dim">Lähin etäisyys turvalaitteeseen ja sivuutuspuoli (alle 450 m).</p>' +
        (arf ? '<div class="tblwrap"><table class="db"><thead><tr><th>Turvalaite</th><th>Tyyppi</th><th class="n">Lähin</th><th>Puoli</th></tr></thead><tbody>' + arf + '</tbody></table></div>' : '<p>Ei sivuutettuja turvalaitteita.</p>') + '</div>');
    } else {
      h.push('<div class="db-sec"><h2>1. Väylä</h2>' + (an.fairwayPct == null ? '<p>Väyläalueen tietoa ei ollut saatavilla.</p>' :
        '<p>Väyläalueen sisällä ' + fnum(an.fairwayPct, 0) + ' % ajasta. <span class="dim">Väyläalue on Väyläviraston väyläaluepolygoni tai, missä sitä ei ole, ' + H.SETTINGS.fairwayHalfM + ' m navigointilinjan molemmin puolin.</span>' + (an.fairwayKnownPct < 95 ? ' <span class="dim">(tieto ' + fnum(an.fairwayKnownPct, 0) + ' %:lla näytteistä)</span>' : '') + '</p>') +
        '<p class="dim">Kuvassa sininen jälki on väyläalueella ja punainen sen ulkopuolella. Violetti viiva on navigointilinja.</p></div>');
      // 2. suurin poikkeama
      var md = an.maxDev, nr = nearestPointName(md.cum);
      h.push('<div class="db-sec"><h2>2. Suurin poikkeama navigointilinjasta</h2><p>' + Math.round(md.m) + ' m, reitin kohdassa ' + fnum(md.cum / 1852, 2) + ' mpk' + (nr ? ' (' + esc(nr) + ' lähellä)' : '') + ', ajan ' + H.mmss(md.t) + ' kohdalla.</p></div>');
      // 3. käännökset
      var tr = an.turns.map(function (t) {
        return '<tr><td>' + t.no + (t.nimi ? ' ' + esc(t.nimi) : '') + '</td><td class="n">' + Math.round(Math.abs(t.delta)) + '° ' + (t.delta > 0 ? 'oik' : 'vas') + '</td><td>' + offsetText(t.startOffsetM) + '</td><td class="n">' + (t.cutM == null ? '–' : Math.round(t.cutM) + ' m') + '</td></tr>';
      }).join('');
      h.push('<div class="db-sec"><h2>3. Käännökset</h2><p class="dim">Käännös katsotaan alkaneeksi, kun ruorin käyttö ylitti 20 %.</p>' + (tr ? '<div class="tblwrap"><table class="db" id="dbTurns"><thead><tr><th>Käännös</th><th class="n">Kulma</th><th>Alkoi</th><th class="n">Ohitus pisteestä</th></tr></thead><tbody>' + tr + '</tbody></table></div>' : '<p>Reitillä ei ole käännöksiä.</p>') + '</div>');
      // 4. viitat
      var ar = an.aids.filter(function (a) { return a.tyyppi === 'Viitta'; }).map(function (a) {
        return '<tr><td>' + esc(a.nimi || a.numero) + '</td><td class="n">' + Math.round(a.seenSec) + ' s</td><td class="n">' + (a.firstSeenD == null ? '–' : Math.round(a.firstSeenD) + ' m') + '</td><td class="n">' + Math.round(a.minD) + ' m ' + (a.side > 0 ? 'oik' : 'vas') + '</td></tr>';
      }).join('');
      h.push('<div class="db-sec"><h2>4. Sivuutetut viitat</h2><p class="dim">Näkyvissä ennen sivuutusta: alle 700 m, kuvakentässä, ei maaston, ' + (TXT.peitto || 'rungon tai ohjaamon') + ' peitossa.</p>' +
        (ar ? '<div class="tblwrap"><table class="db"><thead><tr><th>Viitta</th><th class="n">Näkyi</th><th class="n">Ensi näkö</th><th class="n">Sivuutus</th></tr></thead><tbody>' + ar + '</tbody></table></div>' : '<p>Ei sivuutettuja viittoja.</p>') + '</div>');
    }
    // komentoloki: vapaassa ajossa aika, komento ja aluksen suunta ja nopeus komennon hetkellä, reittiajossa komennon paikka suhteessa käännöspisteeseen
    var cl = an.cmdLog.map(function (c) {
      var rel = free ? (c.hdgTrue != null ? 'suunta ' + pad3(c.hdgTrue) + '°, ' + fnum(c.vKn || 0, 1) + ' kn' : '') :
        c.turnNo == null ? '' : (Math.abs(c.offsetM) < 1 ? 'käännöspisteellä ' : Math.round(Math.abs(c.offsetM)) + ' m ' + (c.offsetM < 0 ? 'ennen ' : 'jälkeen ')) + 'käännös ' + c.turnNo;
      return '<tr><td>' + H.mmss(c.t) + '</td><td>' + esc(cmdLabel(c)) + '</td><td class="dim">' + esc(rel) + '</td></tr>';
    }).join('');
    h.push('<div class="db-sec"><h2>Komentoloki</h2>' + (cl ? '<div class="tblwrap"><table class="db" id="dbCmds"><thead><tr><th>Aika</th><th>Komento</th><th>' + (free ? 'Alus' : 'Paikka') + '</th></tr></thead><tbody>' + cl + '</tbody></table></div>' : '<p>Ei komentoja.</p>') + '</div>');
    $('dbBody').innerHTML = h.join('');
  }
  function nearestPointName(cum) {
    var best = null, bd = 1e12;
    G.route.pts.forEach(function (p) { if (!p.nimi) return; var d = Math.abs(p.cum - cum); if (d < bd) { bd = d; best = p.nimi; } });
    return bd < 900 ? best : null;
  }
  function renderDebriefMap(an) {
    var rec = G.rec, rt = G.route;
    // Ajo voi loppua ennen kuin tallenteessa on kolmea näytettä (lopetus heti alussa): analyysi on silloin vajaa ({ ok: false }),
    // joten kartta piirtää vain sen, mitä tallenteessa on, eikä oleta analyysin kenttiä olemassa oleviksi.
    if (!rec || !an) return;
    if (!G.dbPl) G.dbPl = root.Plotteri.create($('dbPlot'), { interactive: false, fixedHeadUp: true, noOwnLines: true });
    var pl = G.dbPl; pl.resize();
    var es = rt ? rec.e.concat(rt.pts.map(function (p) { return p.e; })) : rec.e.slice(), ns = rt ? rec.n.concat(rt.pts.map(function (p) { return p.n; })) : rec.n.slice();
    if (!es.length) return;
    var emin = Math.min.apply(null, es), emax = Math.max.apply(null, es), nmin = Math.min.apply(null, ns), nmax = Math.max.apply(null, ns);
    var cE = (emin + emax) / 2, cN = (nmin + nmax) / 2, w = $('dbPlot').clientWidth, h = $('dbPlot').clientHeight;
    var rangeM = Math.max((nmax - nmin) * 1.18 + 200, (emax - emin) * 1.18 * h / Math.max(100, w) + 200);
    pl.setRangeNm(rangeM / 1852);
    setPlotterRoute(pl, rt); pl.setNext(null); pl.setTrail([]); pl.clearExtra();
    // jälki väyläalueen mukaan väritettynä
    var seg = [], cur = null;
    for (var i = 0; i < rec.e.length; i++) {
      var f = rec.inFw[i] === 0 ? 0 : 1, w1 = P.enToWorld(rec.e[i], rec.n[i]);
      if (!cur || cur.f !== f) { if (cur) cur.pts.push(w1); cur = { f: f, pts: [w1] }; seg.push(cur); } else cur.pts.push(w1);
    }
    seg.forEach(function (s) { pl.addExtraLine(s.pts, { color: s.f ? '#1f4e9c' : '#e02424', weight: 3.5, opacity: 0.95 }); });
    var pin = function (e, n, txt, color) { pl.addExtraPoint(P.enToWorld(e, n), '<div style="transform:translate(-50%,-50%);background:' + color + ';color:#fff;border:2px solid #fff;border-radius:11px;min-width:22px;height:22px;padding:0 5px;font:700 12px/18px sans-serif;text-align:center;white-space:nowrap">' + txt + '</div>', 'plot-pin'); };
    pin(rec.e[0], rec.n[0], 'Alku', '#2a7a48');
    pin(rec.e[rec.e.length - 1], rec.n[rec.n.length - 1], an.finished ? 'Perillä' : 'Loppu', '#222');
    if (rt) {
      if (an.maxDev) pin(an.maxDev.e, an.maxDev.n, 'Maks. poikkeama ' + Math.round(an.maxDev.m) + ' m', '#a06a00');
      (an.turns || []).forEach(function (t) { if (t.startE != null) pin(t.startE, t.startN, 'K' + t.no, '#6a3d9a'); });
    } else {
      if (an.minShore) pin(an.minShore.e, an.minShore.n, 'Lähin ranta ' + Math.round(an.minShore.m) + ' m', '#6a3d9a');
      if (an.minShoal) pin(an.minShoal.e, an.minShoal.n, 'Lähin matalikko ' + Math.round(an.minShoal.m) + ' m', '#a06a00');
    }
    (an.groundings || []).forEach(function (g) { pin(g.e, g.n, '✕ Pohjakosketus', '#c00'); });
    (an.collisions || []).forEach(function (c) { pin(c.e, c.n, c.type === 'tormays' ? '✕ Törmäys ' + fnum(c.kn, 1) + ' kn' : 'Kosketus ' + fnum(c.kn, 1) + ' kn', c.type === 'tormays' ? '#c00' : '#a06a00'); });
    pl.syncAids(0, 0, true);
    // keskitys: update siirtää keskipistettä aluksen suunnassa 20 % alaspäin, joten korjataan siirto
    var off = rangeM * root.Plotteri.OFFSET_FRAC;
    pl.update(cE - G.origin.e, cN - G.origin.n - off, P.trueToGrid(0, cE - G.origin.e, cN - G.origin.n));
    var tries = 0;
    (function again() { pl.resize(); pl.redraw(); if (tries++ < 3) setTimeout(again, 500); })();
  }

  // ---------- käynnistys ----------
  function init() {
    initStart(); bindControls(); bindKoul();
    if (/-git-/.test(location.hostname) || qs.get('testi') === '1') $('testBadge').hidden = false;   // Vercelin haaraosoite (testiympäristö)
    root.__sim.startRun = startRun;
    root.__sim.onCollision = onCollision;
    root.__sim.applyBoatMode = applyBoatMode;   // testikoukku (vaihe 3o): satamat Google-tilassa
    root.__sim.boatsAt = boatsAt; root.__sim.loadBoats = loadBoats;
    root.__sim.alue = ALUE; root.__sim.vene = VENE;   // valittu alue ja käytössä oleva vene (alue.js)
    // Lähellä olevien siltojen alikulkukorkeudet tarkistusta varten (2.1.2027): konsolissa __sim.sillat(). Rivillä on sillan nimi, paikka, alikulkukorkeus
    // vedenpinnasta, lähde (taulukko = Väyläviraston tieto tai alueen oma rivi, arvio = piirretyn kannen korkeus), etäisyys aluksesta, veneen korkeus ja tieto,
    // pysäyttääkö silta veneen (este). Korkeus annettuna (esim. __sim.sillat(3.46)) näyttää tuloksen sen korkuiselle veneelle.
    root.__sim.sillat = function (korkeus) {
      var h = korkeus > 0 ? Number(korkeus) : root.Tormays.boatHeight(), est = root.Tormays.useEstimates(), l = G.bridges && G.bridges.clearances ? G.bridges.clearances() : [];
      l.forEach(function (b) { b.veneenKorkeus = h; b.este = b.alikulku != null && (b.lahde === 'taulukko' || est) && b.alikulku < h; });
      if (root.console && console.table) console.table(l);
      return l;
    };
    root.__sim.setBoats = function (on) { G.boatsOn = !!on; applyBoatMode(); };   // testikoukku: veneet päälle tai pois (suorituskykymittaus)   // testikoukku: kutsutaan osumalla { kind, type, kn, x, y }
    if (qs.get('alku') === '1') startRun();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(window);
