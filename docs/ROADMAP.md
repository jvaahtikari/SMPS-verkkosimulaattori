# Jatkokehitys

Suunnitellut, mutta vielä toteuttamattomat asiat. Valmiit ominaisuudet on kuvattu README:ssä.

## Kouluttaja ja vikatilanteet

- **Kouluttajan rooli ja puhe (julkaistu 2.11.2026):** kouluttaja kolmantena laitteena, tutkan ja plotterin häiriöt, merkinnät purkuun, tauko kaikille, puheyhteys ja radiolähetys. Kokeiltava laajemmin oikeilla laitteilla ja verkoilla (iPhone, mobiiliverkko, TURN-tarve).
- **Kouluttajan jatko:** tehtävän anto kartalta (kohde navigoijalle), automaattiset hälytykset kouluttajalle (matalikko edessä, poikkeama reitiltä), ajastetut skenaariot, puheen tallenne purkuun (suostumuksella, vain kouluttajan laitteella), moottorin melu puheen taustalle.
- **Muut viat:** esimerkiksi toisen jetin menetys, ohjausvika tai GPS-katko liikemalliin ja plotteriin.

## Sää ja näkyvyys

- **Sumu omassa näkymässä:** näkyvyysasetus toimii nyt vain Google 3D -kerroksen päällä. Sama sumu omaan maisemaan, valoihin ja tutkan kuvaan.
- **Sade:** sateen näkyminen 3D-näkymässä ja tutkan sadeharson (`asetaSade`) kytkeminen sään valintaan ja nykyisen sään sääkoodiin.
- **Mitattu tuuli:** nykyinen sää on Open-Meteon mallista. Vaihtoehtona Ilmatieteen laitoksen lähin havaintoasema, jolloin tuuli on mitattu.
- **Puuskat:** tuulen vaihtelu puuskina (Open-Meteo antaa puuskan nopeuden).

## Malli ja kalibrointi

- **Kalibrointi oikealla veneellä:** liikemallin, tuulen, aallokon ja keinunnan arvot ovat arvioita (huippunopeus, kääntösäteet, sorto, kääntövaikutus, vasteen jäykkyydet). Mittaukset Repalla eri nopeuksilla ja keleillä.
- **Turvan liikemalli nykyisellä koneella:** sovitus perustuu vuoden 2011 merikoeajoon (alkuperäinen 217 kW:n kone). Veneessä on nyt tehokkaampi kone, joten huippunopeus, kiihtyvyys ja kierroslukutaulukko korvataan tilaajan havainnoilla (`alue.js`, `VENEET.turva.ajo` ja `.liike`, testi `turva_test.js`). Arvioita ilman mittausta ovat kääntösäde hitaassa ajossa, paikallaan kääntyminen, kallistus, trimmikäyrä, tuulipinta-alat, sorto ja aallokon vaste. Crash stopin 13,5 m tarkoittaa noin 1 g:n hidastuvuutta alussa. Liu'ussa vene ei mallissa nouse vedestä eikä menetä nopeutta käännöksessä.
- **Aallokon vaikutus ohjattavuuteen:** surffaus ja sortuminen myötäaallokossa, keulan kaivautuminen.
- **Valonheittimen kantama ja heijastimien näkyvyys:** arvioita (keila 900 m, heijastimet 3 km selkeällä).

## Aineisto ja alue

- **Siltojen alikulkukorkeudet:** Väyläviraston taitorakennerekisterin ja vesiliikennemerkkien korkeudet ovat käytössä (2.1.2027, `sillat.js`), ja liian matala silta pysäyttää veneen. Rekisterissä korkeus on vain väylien silloilla. Muiden siltojen korkeus on arvio päiden maanpinnasta. Ratinan suvannon kolmas silta on alueen asetuksissa (`alue.js`, `sillat.omat`) Vuolteen siltana korkeudella 3,0 m: luku on oletettu yläraja tilaajan ilmoituksesta, että 3,46 m korkea Turva ei mahdu sillan ali. Sillan todellinen korkeus ja se, että kolmas silta on juuri Vuolteen silta, ovat vahvistamatta. Näsijärvellä arvioitu silta ei vielä pysäytä venettä. Este koskee koko runkoa, vaikka korkein kohta on masto.
- **Pv135 Turva Pyhäjärvellä (tehty 2.1.2027):** 3D-malli, silmäpisteet, törmäysrunko, pohjakosketus, liikemalli, aallokon vaste, valonheittimet, tutka-antenni ja tekstit tulevat veneiden taulukosta (`alue.js`, `VENEET.turva`). Avoimia kohtia: mallin uudet versiot (sama tiedostonimi, mitat tarkistaa `turva_test.js`), kouluttajan silmäpiste (nyt navigoijan paikka, kolmas istuin on käyttämättä), vesiviiva ja trimmi levossa (suunnittelusyväys 0,45 m tasakölillä), onko vesisuihkulla kytkin (Vapaa-nappi olettaa, että on) ja istuen näkyvyys tuulilasin kädensijan yli.
- **Katve oman veneen takana (Repa):** viittojen näkyvyyden laskenta käyttää Repalla runko.js:n runkoa, joka irrotetaan näkymästä GLB-mallin latauduttua, joten sen paikka ei enää päivity. Turvalla laskenta käyttää näkyvää mallia. Repan käytös on jätetty ennalleen.
- **Pyhäjärven vedenpinta ja lähtöpaikka:** vedenpinta 77,2 m on arvio, ja se tarkistetaan paketin korkeusmallista (`__sim.vedenpintaTarkistus`). Lähtöpaikka on avovedessä Ratinan suvannon itäosassa (aineistopaketin alueanalyysi 2.1.2027). Lähtösuunta on laskettu siltojen taulukosta Laukon sillan kulkuaukkoon, ja se kannattaa katsoa kerran oikealla aineistolla.
- **Tammerkoski padon yläpuolella:** Pyhäjärven paketin maastokuvion luokka `virtavesi_padon_takana` ei ole kulkukelpoista vettä. Simulaattorin vesiluokat ovat `jarvi` ja `virtavesi` (maasto, vesimaski, tutka, sillat, veneet, plotteri), ja uusi luokka piirretään maana korkeusmallin korkeudelle tumman harmaanvihreänä.
- **Tampereen uusin rakennuskanta:** pintamallin keilaus on vuodelta 2008. Korjataan aineistopaketissa.
- **Muut alueet:** alueita on kaksi, Näsijärvi ja Pyhäjärvi (2.1.2027). Uusi alue lisätään tiedostoon `alue.js`, ja sen paketti tehdään samalla tietoputkella (reittikartta-aineisto). Jos alueita tulee enemmän, järven tunnistus (nyt yksi vedenjakajaviiva) pitää yleistää.

## Käyttöönotto

- **Seuran oma julkaisu:** Vercel-projekti seuran tilille, omat avaimet (Supabase, Google, MML) ja oma verkko-osoite.
- **Reittikartan yhteinen koodi:** Reittikartta on nyt kopio erillisestä projektista. Jos molempia kehitetään, kannattaa sopia, kumpi on päälähde.
