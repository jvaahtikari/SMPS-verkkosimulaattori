/* Simulaattori – alueet ja veneet (2.1.2027).
 *
 * Simulaattorissa on kaksi aluetta, joilla on eri aineistopaketti, eri vedenpinnan korkeus ja eri vene:
 *  - Näsijärvi Tampereelta Muroleen kanavalle, vene Pv417 Repa
 *  - Pyhäjärvi Ratinan suvannosta Lempäälän kanavalle ja lännessä Nokialle, vene Pv135 Turva
 * Alue valitaan aloitusnäytöllä, ja valinta muistetaan selaimessa (localStorage, avain sim.alue). Osoiteparametri alue=nasijarvi tai alue=pyhajarvi
 * ohittaa muistin (testit ja suorat linkit).
 *
 * Alue on kiinteä koko sivun eliniän. Alueen vaihto tallentaa valinnan ja lataa sivun uudelleen (vaihda). Näin toisen alueen ruudut, maasto,
 * turvalaitteet tai muu tila eivät voi jäädä muistiin: maasto, tutka, sillat ja valot lukevat vedenpinnan korkeuden ja paketin osoitteen kerran
 * sivun latautuessa. Eri alueiden paketit ovat eri osoitteissa, joten selaimen välimuistikaan ei sekoita niitä.
 *
 * Kaikki alueesta riippuva on tässä tiedostossa. Muut moduulit lukevat arvot funktiolla Alue.nyt(), eikä niissä ole alueen vakioita.
 * Veneen luvut, joita muu kuin piirto tarvitsee, ovat taulukossa VENEET, ja käytössä oleva vene luetaan funktiolla Alue.vene().
 * Moduuli toimii selaimessa (window.Alue) ja Nodessa (module.exports), jossa alue on oletus, kunnes testi vaihtaa sen funktiolla aseta. */
(function (root) {
  'use strict';
  var AVAIN = 'sim.alue', OLETUS = 'nasijarvi';
  var PAKETTI = 'https://jvaahtikari.github.io/reittikartta-aineisto/';

  /* Veneet. Luvut ovat metrejä ja tonneja.
   *   nimi                  näyttönimi
   *   tyyppi                venetyyppi
   *   pituus, leveys        suurin pituus ja leveys
   *   syvays                syväys
   *   korkeusVedesta        korkein kohta vesiviivasta masto ylhäällä. Siltojen alikulkusääntö (tormays.js) käyttää tätä.
   *   korkeusMastoAlhaalla  pienin alikulkukorkeus masto kaadettuna. Vain tiedoksi: simulaattorissa mastoa ei kaadeta, eikä Turvan mastoa ja targakaarta
   *                         kaadeta Ratinan suvannon siltojen alla oikeastikaan, joten alikulkusääntö käyttää aina kenttää korkeusVedesta.
   *   uppouma               uppouma täydessä kuormassa
   *   ajo                   ajo-ominaisuuksien lähtöarvot myöhempää liikemallia varten (null = veneen liikemalli on jo liike.js:ssä). Ei vielä käytössä.
   *   malliValmis           true, kun veneen 3D-malli, silmäpiste, törmäysrunko ja liikemalli ovat simulaattorissa. Kun arvo on false,
   *                         alueella ajetaan varaveneellä (VARAVENE), ja kaikki veneen lukuja käyttävä koodi saa varaveneen luvut funktiosta vene().
   *
   * Repan luvut ovat samat kuin muualla koodissa, ja testi testit/alue_test.js vertaa ne lähteisiinsä:
   *   pituus 13,5 m ja leveys 4,5 m: törmäysrunko (tormays.js, 13,52 m x 4,41 m uimatasoineen) ja runkomalli (runko.js, DATA.beam)
   *   syväys 1,1 m: Liike.SETTINGS.draftM
   *   korkeus 5,24 m: runkomallin korkein kohta on antennitangon pää 6,02 m köliviivasta (runko.js, DATA.superstructure.mast.rods) ja vesiviiva on
   *     0,78 m köliviivasta (Nakyma.SETTINGS.waterlineZ). Tutka-antennin yläpinta on 4,77 m vedestä. Perehdytysmateriaalin pyöristetty korkeus on 5 m.
   *   pienin alikulkukorkeus 3,5 m masto kaadettuna: Pv417:n perehdytysmateriaali
   *   uppouma 15,5 t: Liike.SETTINGS.massKg
   * Turvan mitat ovat rakentajan yleisjärjestelypiirustuksesta (HTECH A25 SAR).
   * Turvan ajo-ominaisuudet (kenttä ajo) ovat projektin asiakirjasta Opetusohjelma/turva/AJO-OMINAISUUDET_turva.md (merikoeajo 9.6.2011 ja käyttäjän
   * käsikirja). Ne ovat lähtöarvoja myöhempää liikemallin vaihetta varten, eikä mikään koodi vielä lue niitä. Varauma: luvut koskevat alkuperäistä
   * 217 kW:n konetta. Veneessä on nyt tehokkaampi kone, joten luvut korvataan tilaajan omilla havainnoilla, kun ne ovat tiedossa. */
  var VARAVENE = 'repa';
  var VENEET = {
    repa: {
      id: 'repa', nimi: 'Pv417 Repa', tyyppi: 'Mobimar 14 Guardian',
      pituus: 13.5, leveys: 4.5, syvays: 1.1, korkeusVedesta: 5.24, korkeusMastoAlhaalla: 3.5, uppouma: 15.5,
      ajo: null,           // Repan liikemalli ja sen luvut ovat tiedostossa liike.js (Liike.SETTINGS)
      malliValmis: true
    },
    turva: {
      id: 'turva', nimi: 'Pv135 Turva', tyyppi: 'HTECH A25 SAR',
      pituus: 7.95, leveys: 2.85, syvays: 0.45, korkeusVedesta: 3.46, korkeusMastoAlhaalla: 1.75, uppouma: 3.3,
      ajo: {
        huippunopeusKn: 32, matkanopeusKn: 28,
        uppoumanopeusAlleKn: 6,                       // uppoumanopeus on alle tämän
        liukuunNousuKn: [10, 20],                     // vene nousee liukuun tällä välillä, keula ylhäällä
        kiihtyvyys: { nopeuteenKn: 31, sekuntia: 26.5 },   // 0 -> 31 kn
        crashStopM: [12, 15],                         // pysähtymismatka matkanopeudesta
        kaantosadeLiukuM: 15,                         // pienin kääntösäde liu'ussa
        tyhjakayntiKn: 2.3,                           // nopeus eteen tyhjäkäynnillä
        koeajopainoKg: 3016, taysiKuormaKg: 3400,
        vesisuihkuja: 1, vesisuihku: 'Alamarin-Jet 288',
        keulaKaantyyRatinSuuntaan: true               // keula kääntyy aina ratin suuntaan kulkusuunnasta riippumatta (myös peruutettaessa)
      },
      malliValmis: false   // KYTKIN: vaihda arvoksi true vasta, kun Turvan malli ja liikemalli on liitetty. Siihen asti Pyhäjärvellä ajetaan Repalla.
    }
  };

  /* Alueen kentät:
   *   id               tunniste (sama kuin osoiteparametrin ja muistin arvo)
   *   nimi             näyttönimi, nimiAdessiivi = taivutettu muoto lauseeseen "Pv417 Repa Näsijärvellä"
   *   kuvaus           lyhyt kuvaus aloitusnäytön valintanappiin
   *   kattavuus        lause aloitusnäytön ohjeeseen (mitä alue kattaa)
   *   aineistoUrl      aineistopaketin osoite (päättyy kauttaviivaan)
   *   vektoritiedosto  paketin vektoriruutujen tiedosto. Muut tiedostot ovat kaikilla alueilla samannimiset (maasto.pmtiles, puusto.pmtiles,
   *                    pinta.pmtiles, rakennuskorkeudet.json, maamerkit.json, veneet.json ja aineisto.json).
   *   vedenpinta       järven pinnan korkeus (m N2000). Maailman korkeus 0 on tämä taso. Arvon pitää vastata paketin korkeusmallin vedenpintaa:
   *                    korkeusmallin pisteet, jotka ovat enintään 0,25 m tämän yläpuolella, ovat vettä (maasto.js).
   *   vene             alueen vene (taulukon VENEET avain). Käytössä oleva vene voi olla varavene, ks. vene().
   *   lahto            vapaan ajon lähtöpaikka: nimi, mista (taivutettu muoto lauseeseen "Alus lähtee Mustalahdesta"), paikka joko TM35FIN-metreinä
   *                    (e, n) tai asteina (lon, lat) ja suunta = keulan ruutusuunta asteina (tosisuunta on noin 3 astetta pienempi).
   *   harjoitus        true, jos sisäänrakennettu demoreitti (Harjoitus.EXERCISES.h1) on tällä alueella
   *   saa              nykyisen sään hakupaikka (Open-Meteo)
   *   kalibrointi      true, jos Google 3D -kalibrointityökalun tunnetut kohteet (kalibrointi.js) ovat tällä alueella
   *   sillat           siltojen alikulkusääntö (sillat3d.js ja tormays.js). Silta, jonka alikulkukorkeus on Väyläviraston taulukossa (sillat.js), on aina este
   *                    sitä korkeammalle veneelle. Muiden siltojen korkeus on arvio piirretystä kannesta, ja nämä asetukset koskevat niitä:
   *                      arvioEste     true = myös arvioitu kansi on este sitä korkeammalle veneelle, false = arvioitu kansi ei pysäytä venettä
   *                      arvioAlaraja  arvioidun kannen alapinnan vähimmäiskorkeus vedenpinnasta (m). Arvio on sillan päiden maanpinnan korkeus.
   *                      omat          omat alikulkukorkeudet silloille, joita taulukossa ei ole: [{ nimi, lon, lat, alikulku }] (piste sillalla,
   *                                    alikulku metreinä vedenpinnasta). Rivi toimii kuten taulukon rivi ja ohittaa arvion.
   *   rajaus           alueen rajaus asteina, ks. alueKohdassa. Näsijärvellä ei ole rajausta: kaikki, mikä ei ole Pyhäjärveä, on Näsijärveä kuten ennen. */
  var ALUEET = {
    nasijarvi: {
      id: 'nasijarvi', nimi: 'Näsijärvi', nimiAdessiivi: 'Näsijärvellä',
      kuvaus: 'Tampereelta Muroleen kanavalle',
      kattavuus: 'Näsijärvi on mukana Muroleen kanavalle asti',
      aineistoUrl: PAKETTI, vektoritiedosto: 'nasijarvi.pmtiles',
      vedenpinta: 95.5,
      vene: 'repa',
      lahto: { nimi: 'Mustalahti', mista: 'Mustalahdesta', e: 327184, n: 6823553, suunta: 350 },
      harjoitus: true,
      saa: { lat: 61.53, lon: 23.74 },
      kalibrointi: true,
      // Näsijärvi kuten ennen alueita: arvioitu kansi on vähintään 4 m vedestä eikä pysäytä venettä, koska siltojen todellisia korkeuksia ei ole aineistossa.
      sillat: { arvioEste: false, arvioAlaraja: 4, omat: [] },
      rajaus: null
    },
    pyhajarvi: {
      id: 'pyhajarvi', nimi: 'Pyhäjärvi', nimiAdessiivi: 'Pyhäjärvellä',
      kuvaus: 'Ratinan suvannosta Lempäälän kanavalle',
      kattavuus: 'Pyhäjärvi Ratinan suvannosta Lempäälän kanavalle ja lännessä Nokialle',
      aineistoUrl: PAKETTI + 'pyhajarvi/', vektoritiedosto: 'pyhajarvi.pmtiles',
      vedenpinta: 77.2,    // arvio: Lempäälän kanavan alavertaustasot ovat NN+76,60 ... 77,15 (Väylävirasto). Tarkistetaan paketin korkeusmallista.
      vene: 'turva',
      lahto: { nimi: 'Laukontori', mista: 'Laukontorilta', lon: 23.7626, lat: 61.4955, suunta: 210 },   // Ratinan suvanto, keula kohti Laukonsillan aukkoa
      harjoitus: false,
      saa: { lat: 61.47, lon: 23.70 },
      kalibrointi: false,
      // Pyhäjärvellä jokainen silta on este sitä korkeammalle veneelle. Ratinan suvannon kolmesta sillasta Laukon silta (6 m) ja Ratinan silta (7 m) ovat
      // taulukossa. Kolmannen sillan korkeutta ei ole avoimessa aineistossa, joten se on arvio (päiden maanpinnan korkeus, vähintään 2 m): tilaajan mukaan
      // 3,46 m korkea Turva ei mahdu sen ali. Kun sillan todellinen korkeus tiedetään, se lisätään listaan omat. Arviot näkee ajossa funktiolla __sim.sillat().
      sillat: { arvioEste: true, arvioAlaraja: 2, omat: [] },
      rajaus: { lonMin: 23.44, lonMax: 23.95, latMin: 61.25 }
    }
  };

  /* Vedenjakaja Näsijärven ja Pyhäjärven välissä: murtoviiva (lon, lat) lännestä itään pitkin Pispalanharjua ja Pyynikinharjua ja Tammerkosken poikki
   * yläkosken ja Ratinan suvannon välistä. Pyhäjärveä on piste, joka on viivan eteläpuolella ja Pyhäjärven rajauksen sisällä. Viiva on tarkistettu
   * Väyläviraston turvalaitteilla (2.1.2027): väylien 9010-9057 (Pyhäjärvi) kaikki laitteet ovat eteläpuolella ja Näsijärven väylien (9215-9425) kaikki
   * pohjoispuolella. Lähimmät ovat Santalahden apuloisto (190 m viivasta pohjoiseen) ja Ratinan kummeli (1 100 m etelään). */
  var VEDENJAKAJA = [[23.30, 61.510], [23.65, 61.507], [23.697, 61.5078], [23.7064, 61.5073], [23.7322, 61.4995], [23.95, 61.4995]];
  function jakoLat(lon) {
    var J = VEDENJAKAJA, n = J.length;
    if (lon <= J[0][0]) return J[0][1];
    for (var i = 1; i < n; i++) if (lon <= J[i][0]) return J[i - 1][1] + (J[i][1] - J[i - 1][1]) * (lon - J[i - 1][0]) / (J[i][0] - J[i - 1][0]);
    return J[n - 1][1];
  }
  // Alue, jonka järvellä piste (asteina) on: 'pyhajarvi' tai 'nasijarvi'. Rajausten ulkopuoliset pisteet ovat Näsijärveä kuten ennen alueita.
  function alueKohdassa(lon, lat) {
    var r = ALUEET.pyhajarvi.rajaus;
    return lon >= r.lonMin && lon <= r.lonMax && lat >= r.latMin && lat < jakoLat(lon) ? 'pyhajarvi' : 'nasijarvi';
  }

  // ---------- valinta ----------
  function kelpaa(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(ALUEET, id); }
  // Valittu alue: osoiteparametri alue, sitten selaimen muisti, sitten oletus. search = location.search, storage = localStorage (tai null).
  function valittu(search, storage) {
    var m = /[?&]alue=([^&#]*)/.exec(String(search || ''));
    if (m) { var q = ''; try { q = decodeURIComponent(m[1]); } catch (e) {} if (kelpaa(q)) return q; }
    try { var s = storage && storage.getItem(AVAIN); if (kelpaa(s)) return s; } catch (e) {}
    return OLETUS;
  }
  function selainMuisti() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } }
  function selainHaku() { try { return typeof location !== 'undefined' ? location.search : ''; } catch (e) { return ''; } }
  var nykyinen = valittu(selainHaku(), selainMuisti());

  function nyt() { return ALUEET[nykyinen]; }
  // Vain testeille ja Nodelle: vaihtaa alueen lataamatta sivua. Muut moduulit lukevat alueen latautuessaan, joten kutsu tätä ennen niiden lataamista.
  function aseta(id) { if (!kelpaa(id)) throw new Error('Tuntematon alue: ' + id); nykyinen = id; return nyt(); }
  // Osoite, jossa on annettu alue: jos osoitteessa on jo parametri alue, se korvataan. pakota = true lisää parametrin, vaikka sitä ei olisi.
  function osoite(href, id, pakota) {
    href = String(href || '');
    var h = href.indexOf('#'), hash = h >= 0 ? href.slice(h) : '', base = h >= 0 ? href.slice(0, h) : href;
    if (/[?&]alue=/.test(base)) return base.replace(/([?&])alue=[^&]*/, '$1alue=' + encodeURIComponent(id)) + hash;
    if (!pakota) return href;
    return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'alue=' + encodeURIComponent(id) + hash;
  }
  // Tallentaa valinnan selaimen muistiin. Palauttaa true, jos tallennus onnistui (yksityisessä selauksessa muisti voi olla pois käytöstä).
  function tallenna(id, storage) {
    if (!kelpaa(id)) return false;
    try { storage = storage || selainMuisti(); if (!storage) return false; storage.setItem(AVAIN, id); return storage.getItem(AVAIN) === id; } catch (e) { return false; }
  }
  // Alueen vaihto selaimessa: valinta muistiin ja sivu uudelleen. Jos muisti ei ole käytössä, alue viedään osoiteparametrina.
  function vaihda(id) {
    if (!kelpaa(id) || id === nykyinen) return false;
    var ok = tallenna(id), uusi = osoite(location.href, id, !ok);
    if (uusi !== location.href) location.replace(uusi); else location.reload();
    return true;
  }

  // ---------- vene ----------
  // Alueelle määritelty vene (taulukon rivi), vaikka sen malli ei olisi vielä valmis. Käytetään vain teksteissä.
  function alueenVene(id) { return VENEET[ALUEET[id || nykyinen].vene]; }
  // Käytössä oleva vene: alueen vene, jos sen malli on valmis, muuten varavene (Repa). Kaikki veneen lukuja tarvitseva koodi kysyy veneen tästä.
  function vene(id) { var v = alueenVene(id); return v && v.malliValmis ? v : VENEET[VARAVENE]; }

  // Vapaan ajon lähtöpaikka TM35FIN-metreinä ja keulan ruutusuunta. Paikka = Paikka-moduuli (tarvitaan vain, kun lähtö on annettu asteina).
  function lahto(Paikka, id) {
    var l = ALUEET[id || nykyinen].lahto;
    if (l.e != null && l.n != null) return { e: l.e, n: l.n, suunta: l.suunta, nimi: l.nimi };
    var en = Paikka.lonlatToEN(l.lon, l.lat);
    return { e: Math.round(en.e), n: Math.round(en.n), suunta: l.suunta, nimi: l.nimi };
  }
  function kuuluu(lon, lat, id) { return alueKohdassa(lon, lat) === (id || nykyinen); }
  function lista() { return Object.keys(ALUEET).map(function (k) { return ALUEET[k]; }); }

  var api = {
    ALUEET: ALUEET, VENEET: VENEET, VARAVENE: VARAVENE, OLETUS: OLETUS, AVAIN: AVAIN, VEDENJAKAJA: VEDENJAKAJA,
    nyt: nyt, aseta: aseta, valittu: valittu, kelpaa: kelpaa, osoite: osoite, tallenna: tallenna, vaihda: vaihda,
    vene: vene, alueenVene: alueenVene, lahto: lahto, alueKohdassa: alueKohdassa, kuuluu: kuuluu, jakoLat: jakoLat, lista: lista
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Alue = api;
})(typeof window !== 'undefined' ? window : globalThis);
