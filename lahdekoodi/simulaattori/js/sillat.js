/* Simulaattori – siltojen alikulkukorkeudet koko alueelta (Näsijärvi ja Pyhäjärvi).
 * Tiedosto on tuotettu skriptillä lahdekoodi/tyokalut/sillat_vaylavirasto.py, älä muokkaa käsin.
 * Lähde: Väylävirasto, taitorakennerekisteri ja vesiväylätiedot (vesiliikennemerkit, avattavat sillat), CC BY 4.0, haettu 2.1.2027.
 * alikulku = alikulkukorkeus vedenpinnasta (m), lahde = rekisteri (sillan keskipiste) tai merkki (vesiliikennemerkki sillassa),
 * avattava = avattava silta, jonka korkeus koskee suljettua siltaa (simulaattori ei käytä näitä rivejä). */
(function (root) {
  'use strict';
  var LISTA = [
    {"nimi":"Keiturinsalmen ratasilta","lon":23.715022,"lat":62.256132,"alikulku":12.5,"lahde":"merkki","tunnus":""},
    {"nimi":"Keiturinsalmen ratasilta","lon":23.715165,"lat":62.256072,"alikulku":12.5,"lahde":"rekisteri","tunnus":"H-3261"},
    {"nimi":"Tampere - Virrat väylä","lon":23.925845,"lat":62.117698,"alikulku":4.2,"lahde":"merkki","tunnus":""},
    {"nimi":"Tampere - Virrat väylä","lon":23.925599,"lat":62.117686,"alikulku":4.2,"lahde":"merkki","tunnus":""},
    {"nimi":"Visuveden silta","lon":23.925736,"lat":62.117654,"alikulku":4.2,"lahde":"rekisteri","tunnus":"H-1328"},
    {"nimi":"Tampere - Virrat väylä","lon":24.068686,"lat":62.064238,"alikulku":12.0,"lahde":"merkki","tunnus":""},
    {"nimi":"Tampere - Virrat väylä","lon":24.069083,"lat":62.06417,"alikulku":12.0,"lahde":"merkki","tunnus":""},
    {"nimi":"Syvingin silta","lon":24.068801,"lat":62.064123,"alikulku":12.0,"lahde":"rekisteri","tunnus":"H-1734"},
    {"nimi":"Tampere - Virrat väylä","lon":24.068613,"lat":62.064101,"alikulku":12.0,"lahde":"merkki","tunnus":""},
    {"nimi":"Tampere - Virrat väylä","lon":24.069083,"lat":62.064026,"alikulku":12.0,"lahde":"merkki","tunnus":""},
    {"nimi":"Mustaselkä - Vilppula väylä","lon":24.485884,"lat":62.012581,"alikulku":4.3,"lahde":"merkki","tunnus":""},
    {"nimi":"Kirkkosalmen silta","lon":24.485744,"lat":62.01257,"alikulku":4.3,"lahde":"rekisteri","tunnus":"H-1083"},
    {"nimi":"Mustaselkä - Vilppula väylä","lon":24.48571,"lat":62.012547,"alikulku":4.3,"lahde":"merkki","tunnus":""},
    {"nimi":"Kautun silta 2","lon":24.106785,"lat":61.956824,"alikulku":8.1,"lahde":"merkki","tunnus":""},
    {"nimi":"Kautun silta","lon":24.106864,"lat":61.956734,"alikulku":7.4,"lahde":"merkki","tunnus":""},
    {"nimi":"Kautun silta","lon":24.107145,"lat":61.956084,"alikulku":7.4,"lahde":"rekisteri","tunnus":"H-1400"},
    {"nimi":"Tampere - Virrat väylä","lon":24.107426,"lat":61.955363,"alikulku":11.5,"lahde":"merkki","tunnus":"61"},
    {"nimi":"Tampere - Virrat väylä","lon":24.107189,"lat":61.95532,"alikulku":11.5,"lahde":"merkki","tunnus":"61"},
    {"nimi":"Muroleen kanavan kääntösilta","lon":23.906853,"lat":61.855415,"alikulku":1.0,"lahde":"rekisteri","tunnus":"H-1214","avattava":true},
    {"nimi":"Muroleen sulku","lon":23.90677,"lat":61.855413,"alikulku":1.0,"lahde":"merkki","tunnus":"","avattava":true},
    {"nimi":"Inkulansalmen silta","lon":23.260018,"lat":61.72431,"alikulku":9.0,"lahde":"rekisteri","tunnus":"H-1792"},
    {"nimi":"Inkulansalmen silta","lon":23.259975,"lat":61.724274,"alikulku":9.0,"lahde":"merkki","tunnus":""},
    {"nimi":"Valkeakoski - Länkipohja väylä","lon":24.504352,"lat":61.617069,"alikulku":4.4,"lahde":"merkki","tunnus":""},
    {"nimi":"Valkeakoski - Länkipohja väylä","lon":24.50418,"lat":61.617064,"alikulku":4.4,"lahde":"merkki","tunnus":""},
    {"nimi":"Rönninsalmen silta","lon":24.504258,"lat":61.617062,"alikulku":4.4,"lahde":"rekisteri","tunnus":"H-1380"},
    {"nimi":"Laukon silta","lon":23.760469,"lat":61.49385,"alikulku":6.0,"lahde":"merkki","tunnus":""},
    {"nimi":"Laukon silta","lon":23.760502,"lat":61.493706,"alikulku":6.0,"lahde":"rekisteri","tunnus":"H-2023"},
    {"nimi":"Ratinan silta","lon":23.758251,"lat":61.491241,"alikulku":7.0,"lahde":"merkki","tunnus":""},
    {"nimi":"Ratinan silta","lon":23.758094,"lat":61.491196,"alikulku":7.0,"lahde":"rekisteri","tunnus":"H-1303"},
    {"nimi":"Rajasaaren silta","lon":23.594111,"lat":61.47244,"alikulku":5.5,"lahde":"rekisteri","tunnus":"H-2646"},
    {"nimi":"Rajasalmen silta","lon":23.593505,"lat":61.472317,"alikulku":5.5,"lahde":"rekisteri","tunnus":"H-1147"},
    {"nimi":"Tampere - Hämeenlinna väylä","lon":23.594497,"lat":61.472241,"alikulku":5.5,"lahde":"merkki","tunnus":""},
    {"nimi":"Tampere - Hämeenlinna väylä","lon":23.593867,"lat":61.47216,"alikulku":5.5,"lahde":"merkki","tunnus":""},
    {"nimi":"Tampere - Hämeenlinna väylä","lon":23.593651,"lat":61.472128,"alikulku":5.5,"lahde":"merkki","tunnus":""},
    {"nimi":"Valkeakoski - Länkipohja väylä","lon":24.21131,"lat":61.467523,"alikulku":4.4,"lahde":"merkki","tunnus":""},
    {"nimi":"Pelisalmen silta","lon":24.211239,"lat":61.467454,"alikulku":4.4,"lahde":"rekisteri","tunnus":"H-629"},
    {"nimi":"Valkeakoski - Länkipohja väylä","lon":24.211317,"lat":61.467413,"alikulku":4.4,"lahde":"merkki","tunnus":""},
    {"nimi":"Valkeakoski - Länkipohja väylä","lon":24.142104,"lat":61.420516,"alikulku":4.5,"lahde":"merkki","tunnus":""},
    {"nimi":"Kaivannon silta","lon":24.141989,"lat":61.4205,"alikulku":4.5,"lahde":"rekisteri","tunnus":"H-25"},
    {"nimi":"Valkeakoski - Länkipohja väylä","lon":24.141924,"lat":61.420465,"alikulku":4.5,"lahde":"merkki","tunnus":"54"},
    {"nimi":"Lempäälän kanavan silta","lon":23.751682,"lat":61.30727,"alikulku":5.5,"lahde":"merkki","tunnus":""},
    {"nimi":"Tampere - Hämeenlinna väylä","lon":23.757979,"lat":61.307257,"alikulku":5.5,"lahde":"merkki","tunnus":"55"},
    {"nimi":"Pyhävanan silta","lon":23.757686,"lat":61.307233,"alikulku":5.5,"lahde":"rekisteri","tunnus":"H-1176"},
    {"nimi":"Harhalansalmen silta","lon":24.297411,"lat":61.293766,"alikulku":4.5,"lahde":"rekisteri","tunnus":"H-379"},
    {"nimi":"Mallasvesi - Vihavuosi väylä","lon":24.297265,"lat":61.293729,"alikulku":4.5,"lahde":"merkki","tunnus":""},
    {"nimi":"Mallasvesi - Vihavuosi väylä","lon":24.297409,"lat":61.293711,"alikulku":4.5,"lahde":"merkki","tunnus":""}
  ];
  var api = { lahde: 'Väylävirasto, taitorakennerekisteri ja vesiväylätiedot, CC BY 4.0, haettu 2.1.2027', lista: LISTA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sillat = api;
})(typeof window !== 'undefined' ? window : globalThis);
