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
 * Veneet ovat taulukossa VENEET, ja käytössä oleva vene luetaan funktiolla Alue.vene(). Veneestä riippuvat simulaattorin osat (3D-malli ja silmäpisteet,
 * törmäysrunko, pohjakosketus, liikemalli, aallokon vaste, vanavesi ja roiske, valonheittimet, tutka-antenni ja tekstit) luetaan veneen riviltä
 * funktiolla Alue.veneenOsa(nimi), ks. taulukon selitys.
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
   *   ajo                   ajo-ominaisuuksien mitatut tavoitearvot, joihin veneen liikemalli (osa liike) on sovitettu (null = Repa, jonka liikemalli
   *                         lukuineen on tiedostossa liike.js). Testi testit/turva_test.js ajaa mallin ja vertaa tuloksia näihin.
   *   malliValmis           true, kun veneen 3D-malli, silmäpiste, törmäysrunko ja liikemalli ovat simulaattorissa. Kun arvo on false,
   *                         alueella ajetaan varaveneellä (VARAVENE), ja kaikki veneen lukuja käyttävä koodi saa varaveneen luvut funktiosta vene().
   *
   * Simulaattorin osat (2.1.2027). Jokainen veneestä riippuva moduuli lukee oman osansa käytössä olevan veneen riviltä (veneenOsa). Jos osaa ei ole
   * (null), moduuli käyttää omia oletuksiaan, jotka ovat Pv417 Repan arvot. Repan rivillä osia ei siis ole: Repan luvut ovat moduuleissa täsmälleen
   * kuten ennen, ja moduulit toimivat Repan arvoilla myös ilman tätä tiedostoa (yksittäiset testisivut). Uuden veneen rivillä on kaikki osat.
   *   malli    nakyma.js: GLB-tiedosto (hakemistossa mallit/), ohjaamo (false = avovene, ei ohjaamon sisätilan käsittelyä), mallin nimettyjen osien
   *            nimet (osat), joista silmäpisteet, valonheittimet, tutka-antenni ja korkein kohta mitataan latauksen jälkeen (venemalli.js), silmän
   *            korkeus kannesta seisten ja istuintyynystä istuen sekä varalla olevat arvot (vara), joita käytetään, kunnes malli on ladattu tai
   *            jos nimettyä osaa ei löydy. Koordinaatit: x = metriä peräpeilistä keulaan, y = oikealle (SB), z = ylös köliviivasta.
   *   runko    kääntöpiste (pivotX) ja vesiviiva köliviivasta (vesiviivaZ), törmäysrungon ääriviiva (kansiviiva [[x, puolileveys], ...] perästä keulaan,
   *            keulaX = keulan kärki, pera = peräkannen kulmat peräpeilin takana), pohjakosketuksen tarkistuspiste keulassa (pohjaPuolipituus, metriä
   *            kääntöpisteestä) sekä vesiviivan muoto vanavettä ja roisketta varten (vesiviiva: pera ja keula kääntöpisteestä, puolileveys,
   *            suoran osan loppu, keulan muodon eksponentti, vanaveden leveys ja roiskeen lähtöalue)
   *   liike    liike.js: veneen parametrisarja, joka korvaa Liike.SETTINGS-olion arvot (kaikki veneen fysikaaliset luvut)
   *   aallot   aallot.js: rungon vaste aallokossa (HULL-olion arvot)
   *   tutka    tutka.js: antennin korkeus vedenpinnasta (antenniM)
   *   tekstit  sim.js ja harjoitus.js: veneestä riippuvat sanamuodot (vesisuihkujen määrä, istuimet, valonheittimien paikka)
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
   * käsikirja). Liikemallin parametrit (osa liike) on sovitettu niihin. Varauma: luvut koskevat alkuperäistä 217 kW:n konetta. Veneessä on nyt
   * tehokkaampi kone, joten luvut ja sovitus korvataan tilaajan omilla havainnoilla, kun ne ovat tiedossa.
   *
   * Turvan osien lähteet:
   *   malli ja runko: mitattu tiedostosta mallit/Pv135_Turva.glb (vaiheen 2a malli) työkalulla lahdekoodi/tyokalut/turva_mitat.js. Mallin mitat:
   *     pituus 7,98 m (peräkannen takareunasta x -0,67 keulan kärkeen x 7,31), leveys ponttonin yli 2,72 m, köli y 0, kansi 0,68 m, ponttonin alareuna
   *     0,50 m, mastovalon yläpää 3,92 m ja VHF-antennin kärki 4,14 m köliviivasta. Vesiviiva 0,45 m köliviivasta on suunnittelusyväys (piirustus), ja
   *     sillä mastovalon yläpää on 3,47 m vedestä (taulukon 3,46 m). Vene on tasakölillä (trimmiä ei tunneta). Kääntöpiste 3,0 m peräpeilistä on valinta
   *     (noin 40 % rungon pituudesta, kuten Repalla). Jos malli vaihtuu, testi testit/turva_test.js vertaa näitä lukuja uuteen tiedostoon.
   *   Istuimet mallissa: kaksi satulaistuinta rinnakkain konsolin takana ja kolmas niiden takana keskellä. Ohjauspyörä on konsolin vasemmalla puolella,
   *     joten ruorimies on vasemmalla etuistuimella ja navigoija oikealla (Furuno NavNet -näytön edessä). Kouluttaja katsoo navigoijan paikalta kuten
   *     Repalla. Silmän korkeus seisten on 1,64 m kannesta (satulaistuimen yli hajareisin seisova 1,76 m pitkä henkilö) ja istuen 0,74 m istuintyynyn
   *     yläpinnasta. Oletus on seisten: silloin silmä (2,32 m) on targakaaren etuputkien välisen poikkiputken (2,17-2,21 m) ja tuulilasin kädensijan (2,06-2,09 m)
   *     yläpuolella ja vesi näkyy noin 10 m:n päästä eteenpäin. Istuen silmä (2,11 m) on kädensijan ja poikkiputken välisessä raossa, jolloin kädensija on
   *     horisontin tasalla ja peittää keulan ja lähiveden.
   *   liike: sovitettu kentän ajo lukuihin, ks. osan kommentit ja testi testit/turva_test.js
   *   aallot, tuulipinta-alat ja veden sivuvastus: arvioita veneen mitoista, mittauksia ei ole
   *   tutka: antennin (radomin) keskikohta 3,01 m köliviivasta eli 2,56 m vedestä (mitattu mallista) */
  var VARAVENE = 'repa';
  var VENEET = {
    repa: {
      id: 'repa', nimi: 'Pv417 Repa', tyyppi: 'Mobimar 14 Guardian',
      pituus: 13.5, leveys: 4.5, syvays: 1.1, korkeusVedesta: 5.24, korkeusMastoAlhaalla: 3.5, uppouma: 15.5,
      ajo: null,           // Repan liikemalli ja sen luvut ovat tiedostossa liike.js (Liike.SETTINGS)
      // Simulaattorin osat: null = moduulin omat oletukset, jotka ovat Repan arvot (nakyma.js, tormays.js, pohja.js, liike.js, aallot.js, valot3d.js, tutka.js, sim.js)
      malli: null, runko: null, liike: null, aallot: null, tutka: null, tekstit: null,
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
      malli: {
        tiedosto: 'Pv135_Turva.glb',
        ohjaamo: false,
        osat: { kansi: 'kansi', istuin: 'satulaistuin', tyyny: 'istuintyyny', ruori: 'ohjauspyörä', heitin: 'hakuvalo', tutka: 'tutka-antenni', masto: 'mastovalo' },
        silmaSeistenM: 1.64, silmaIstuenM: 0.74,
        vara: {                                       // mitattu vaiheen 2a mallista: käytössä, kunnes malli on ladattu tai jos nimettyä osaa ei löydy
          silma: { helm: { x: 3.55, y: -0.39 }, nav: { x: 3.55, y: 0.39 }, seisten: 2.32, istuen: 2.11 },
          heittimet: { helm: { x: 4.12, y: -0.40, z: 2.89 }, nav: { x: 4.12, y: 0.40, z: 2.89 } },
          tutkaZ: 3.01, mastoZ: 3.92, huippuZ: 4.14
        }
      },
      runko: {
        pivotX: 3.0, vesiviivaZ: 0.45,
        // ponttonin ulkoreuna ylhäältä katsoen (mallin viipaleet 0,25 m:n välein), perästä keulaan
        kansiviiva: [[-0.27, 1.31], [-0.2, 1.355], [0.5, 1.36], [2.0, 1.35], [4.0, 1.342], [4.75, 1.334], [5.0, 1.314], [5.25, 1.277], [5.5, 1.225], [5.75, 1.157], [6.0, 1.071],
          [6.25, 0.962], [6.5, 0.834], [6.75, 0.683], [7.0, 0.505], [7.2, 0.343], [7.3, 0.241]],
        keulaX: 7.31,
        pera: [[-0.30, 1.05], [-0.67, 0.35]],        // peräkansi (peräsiipi) peräpeilin takana
        pohjaPuolipituus: 3.9,                        // keulan tarkistuspiste 3,9 m kääntöpisteen edessä (keulan kärki on 4,31 m, vesiviivan keulapää 3,65 m)
        // vesiviivan muoto (y = 0,45 m): puolileveys 1,18 m peräpeilistä x 4,5:een, kapenee keulaan x 6,65. Etäisyydet kääntöpisteestä.
        vesiviiva: { pera: -3.0, keula: 3.65, puolileveys: 1.18, suoraLoppu: 1.5, eksponentti: 0.35, vanaLeveys: 1.3, roiskeAlku: 1.6, roiskePituus: 1.9 }
      },
      // Liikemalli (liike.js). Sovitus kentän ajo lukuihin, massa 3 300 kg (noin 3,3 t):
      //  - työntö ja vastus: vivun asento on työnnön osuus, ja merikoeajon kierroslukutaulukosta työntö on suhteessa kierrosluvun neliöön. Vastuskäyrä
      //    kulkee taulukon vakaiden pisteiden kautta (10,3 kn vivulla 0,50 ja 20,6 kn vivulla 0,65) ja niiden välissä on liukukynnys: huippu 12 kn:ssa
      //    (vipu 0,715) ja liu'un alku 20 kn:ssa (vipu 0,645). Välillä 12-20 kn tarvittava vipu pienenee nopeuden kasvaessa, joten sama vivun asento pitää
      //    veneen joko kynnyksen alla tai liu'ussa. Huippunopeus 32 kn täydellä vivulla (rTopN = tMaxN x 0,65), matkanopeus 28 kn vivulla 0,84.
      //  - tMaxN 8 860 N: kiihdytys 0 -> 31 kn kestää 26,5 s täydellä vivulla. Työntö pienenee nopeuden mukana 35 % huippunopeuteen (arvio vesisuihkulle).
      //  - tyhjäkäynti: vipu 0,0236 = (650 / 4 230 rpm)², jolla nopeus asettuu 2,3 kn:iin
      //  - crash stop: peruutustyöntö ja vastuskäyrä pysäyttäisivät 28 kn:sta noin 26 m:ssä, joten lisävastus crashDragNsPerM 1 600 N / (m/s) kuvaa kauhan
      //    kääntämää suihkua ja liu'ulta putoavaa runkoa: pysähtymismatka 13,5 m (tavoite 12-15 m), suurin hidastuvuus alussa noin 1,0 g
      //  - kääntösäde täydellä ruorilla: 15 m liu'un alussa (20 kn), suurempi suuremmalla nopeudella (sivuttaiskiihtyvyys noin 0,7 g), hitaassa ajossa 10 m (arvio)
      //  - yksi vesisuihku: keula kääntyy ratin suuntaan myös peruutettaessa (reverseSteerSign 1), eikä sivuttaisvoimaa paikallaan pitoon ole (holdMaxFyN 0),
      //    joten sivutuulessa vene ajelehtii sivulle, vaikka ruorimies pitää keulan suunnan ja paikan pituussuunnassa
      //  - peruutusnopeuden raja 4 kn kuten Repalla (asiakirjassa ei ole muuta)
      //  - pienen nopeuden lisävastusta (rLowN) ei ole, koska tyhjäkäyntinopeus ja kierroslukutaulukko sopivat neliölliseen vastukseen. Kevyt vene liukuisi
      //    vivulla 0 minuutteja, joten nopeuskäskyllä 0 ruorimies jarruttaa peruutuskauhalla (stopLeverPerKn)
      //  - arvioita ilman mittausta: paikallaan kääntyminen, peruutuksen kääntyminen, kallistus, trimmikäyrä, tuulipinta-alat, veden sivuvastus ja ohjauksen viiveet
      liike: {
        massKg: 3300,
        tMaxN: 8860, thrustSpeedLoss: 0.35, thrustRefKn: 32,
        rHumpN: 5500, humpKn: 12, rPlaneN: 4465, planeKn: 20, rTopN: 5759, topKn: 32, planeExp: 1.6, rLowN: 0,
        reverseDragFactor: 2.5, crashLever: -1, crashEndMs: 0.15, crashDragNsPerM: 1600,
        orderMaxKn: 32, reverseMaxKn: 4, reverseSteerSign: 1, reverseTurnFactor: 0.6, reverseTurnBlendKn: 0.5,
        rudderMaxDeg: 30, rudderNormalDeg: 12, rudderGentleDeg: 6, sternTurnDeg: 12,
        radiusPoints: [[0, 10], [6, 10], [20, 15], [32, 39]], radiusLowKn: 6, radiusLowM: 10, radiusHighKn: 32, radiusHighM: 39,
        turnStaticDegPerSec: 8, draftM: 0.45, rudderLagSec: 0.3, yawLagSec: 0.5,
        heelMaxDeg: 14, heelRefAccel: 5.0, heelLagSec: 0.5,
        trimPoints: [[0, 0], [6, 0.5], [10, 3.0], [12, 5.5], [15, 6.0], [20, 4.5], [24, 3.5], [28, 3.0], [32, 2.8]], trimLagSec: 0.8,
        windSideAreaM2: 10, windFrontAreaM2: 4.6, windCy: 1.0, windCx: 0.2,
        latDragCd: 1.0, latAreaM2: 2.1, latLiftNs2: 250, latMassFactor: 1.3, windYawRadPerN: 1.4e-4, windYawFadeKn: 5,
        holdLockMs: 0.03, holdLockMovingMs: 0.15, holdLeverKp: 0.012, holdLeverKd: 0.10, holdLeverMax: 0.2, holdFyKp: 0, holdFyKd: 0, holdFyKi: 30, holdMaxFyN: 0,
        humpHuntLoKn: 12.5, humpHuntHiKn: 19.5,
        idleLever: 0.0236,
        stopLeverPerKn: 0.05, stopLeverMax: 0.3       // nopeuskäsky 0: ruorimies jarruttaa peruutuskauhalla (käsikirja: hitaassa ajossa nopeutta säädetään kauhalla), aikavakio noin 4 s
      },
      // Rungon vaste aallokossa (aallot.js): märkä pituus ja leveys vesiviivasta, ominaistaajuudet rungon pituuden mukaan (arvio, lyhyt vene vastaa nopeammin)
      aallot: {
        L: 6.65, B: 2.36, wetSlow: 6.0, wetPlane: 2.6, planeAft: -1.7,
        heaveW: [4.6, 7.0], heaveZ: [0.34, 0.6], pitchW: [4.1, 6.5], pitchZ: [0.32, 0.45], rollW: [3.3, 4.2], rollZ: [0.30, 0.40],
        rollGain: [0.8, 0.3], airPitch: -0.8, surge: [0.55, 0.15], addRes: [1.0, 2.5], yaw: [0.45, 0.08],
        planeKn: [12, 20], humpKn: [9, 20], humpPeakKn: [12, 15], massKg: 3300
      },
      tutka: { antenniM: 2.56 },
      tekstit: {
        suihkut: 'Jetti',                             // "Jetti vapaalla", "Jetti vapaalle", "Jetti kytketty"
        vapaaOhje: 'Jetti vapaalle tai kytketyksi (näppäin N). Kytkettynä ruorimies pitää keulan suunnan ja aluksen paikan pituussuunnassa, mutta yksi vesisuihku ei estä sivuttaista ajelehtimista tuulessa. Vapaalla alus ajelehtii.',
        istuinNav: 'oikea satulaistuin', istuinHelm: 'vasen satulaistuin, ohjauspyörä',
        puoliNav: 'oikea', puoliHelm: 'vasen',
        heittimet: 'targakaaressa on oma valo ruorimiehen (vasen) ja navigoijan (oikea) puolella',
        peitto: 'rungon, konsolin tai targakaaren'
      },
      malliValmis: true    // KYTKIN: Turvan malli, silmäpisteet, törmäysrunko ja liikemalli on liitetty 2.1.2027. Arvolla false Pyhäjärvellä ajetaan Repalla.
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
      // Lähtö avovedessä Ratinan suvannon itäosassa (2.1.2027, aineistopaketin alueanalyysi): syvyysalue 6-10 m, 47 m rannasta, noin 190 m Laukontorin
      // laiturista kaakkoon. Laukontorin ponttonien edusta on matalikon reunalla, joten aiempi lähtöpaikka laiturin vieressä hylättiin. Keula osoittaa
      // avovettä pitkin Laukon sillan kulkuaukkoon (vesiliikennemerkin ja sillan keskipisteen väliin, 228 m, ruutusuunta 262° eli tosisuunta 259°), ei laituriin
      // eikä pilariin. Suunta on laskettu siltojen taulukosta (sillat.js), ei rantaviivasta.
      lahto: { nimi: 'Ratinan suvanto', mista: 'Ratinan suvannosta', lon: 23.764682, lat: 61.494183, suunta: 262 },
      harjoitus: false,
      saa: { lat: 61.47, lon: 23.70 },
      kalibrointi: false,
      // Pyhäjärvellä jokainen silta on este sitä korkeammalle veneelle. Ratinan suvannon kolmesta sillasta Laukon silta (6 m) ja Ratinan silta (7 m) ovat
      // taulukossa (sillat.js). Muiden siltojen korkeus on arvio (päiden maanpinnan korkeus, vähintään 2 m), ja arviot näkee ajossa funktiolla __sim.sillat().
      // Vuolteen silta (suvannon pohjoispäässä Tammerkosken suulla): alikulkukorkeus 3,0 m on OLETETTU YLÄRAJA, ei mitattu arvo. Se perustuu tilaajan
      // ilmoitukseen 2.1.2027, että 3,46 m korkea vene (Turva, masto ylhäällä) ei mahdu suvannon kolmannen sillan ali. Sillan todellista alikulkukorkeutta
      // ei ole avoimessa aineistossa (Väyläviraston taitorakennerekisteri ja vesiliikennemerkit), ja tilaajan on vielä vahvistettava, että kolmas silta
      // on juuri Vuolteen silta. Kun todellinen korkeus tiedetään, luku korvataan.
      sillat: { arvioEste: true, arvioAlaraja: 2, omat: [{ nimi: 'Vuolteen silta', lon: 23.76504, lat: 61.49542, alikulku: 3.0 }] },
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
  // Käytössä olevan veneen osa (malli, runko, liike, aallot, tutka, tekstit) tai null, jolloin moduuli käyttää omia oletuksiaan (Repan arvot)
  function veneenOsa(nimi, id) { var v = vene(id); return v && v[nimi] ? v[nimi] : null; }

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
    vene: vene, alueenVene: alueenVene, veneenOsa: veneenOsa, lahto: lahto, alueKohdassa: alueKohdassa, kuuluu: kuuluu, jakoLat: jakoLat, lista: lista
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Alue = api;
})(typeof window !== 'undefined' ? window : globalThis);
