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
- **Aallokon vaikutus ohjattavuuteen:** surffaus ja sortuminen myötäaallokossa, keulan kaivautuminen.
- **Valonheittimen kantama ja heijastimien näkyvyys:** arvioita (keila 900 m, heijastimet 3 km selkeällä).

## Aineisto ja alue

- **Siltojen alikulkukorkeudet:** Väyläviraston taitorakennerekisterin ja vesiliikennemerkkien korkeudet ovat käytössä (2.1.2027, `sillat.js`), ja liian matala silta pysäyttää veneen. Rekisterissä korkeus on vain väylien silloilla. Muiden siltojen korkeus on arvio päiden maanpinnasta: Ratinan suvannon kolmannen sillan todellinen korkeus puuttuu, ja se lisätään alueen asetuksiin (`alue.js`, `sillat.omat`), kun se tiedetään. Näsijärvellä arvioitu silta ei vielä pysäytä venettä. Este koskee koko runkoa, vaikka korkein kohta on masto.
- **Pv135 Turva Pyhäjärvelle:** veneen mitat ja ajo-ominaisuuksien lähtöarvot ovat taulukossa (`alue.js`, `VENEET.turva`), mutta 3D-malli, silmäpiste, törmäysrunko, liikemalli ja valonheittimet ovat vielä Repan. Kun ne on liitetty, kytkin `malliValmis` käännetään.
- **Pyhäjärven vedenpinta ja lähtöpaikka:** vedenpinta 77,2 m on arvio, ja se tarkistetaan paketin korkeusmallista (`__sim.vedenpintaTarkistus`). Lähtöpaikka Laukontorilla tarkistetaan oikealla aineistolla.
- **Tampereen uusin rakennuskanta:** pintamallin keilaus on vuodelta 2008. Korjataan aineistopaketissa.
- **Muut alueet:** alueita on kaksi, Näsijärvi ja Pyhäjärvi (2.1.2027). Uusi alue lisätään tiedostoon `alue.js`, ja sen paketti tehdään samalla tietoputkella (reittikartta-aineisto). Jos alueita tulee enemmän, järven tunnistus (nyt yksi vedenjakajaviiva) pitää yleistää.

## Käyttöönotto

- **Seuran oma julkaisu:** Vercel-projekti seuran tilille, omat avaimet (Supabase, Google, MML) ja oma verkko-osoite.
- **Reittikartan yhteinen koodi:** Reittikartta on nyt kopio erillisestä projektista. Jos molempia kehitetään, kannattaa sopia, kumpi on päälähde.
