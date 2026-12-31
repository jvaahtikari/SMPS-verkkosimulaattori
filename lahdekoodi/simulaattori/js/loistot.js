/* Simulaattori – valaistut turvalaitteet (loistot ja valoviitat) koko alueelta.
 * Tiedosto on tuotettu skriptillä lahdekoodi/tyokalut/loistot_vaylavirasto.py, älä muokkaa käsin.
 * Lähde: Väylävirasto, vesiväylätiedot (turvalaitteet, loistot, valosektorit), CC BY 4.0, haettu 31.12.2026.
 * tarkka = [välähdysten määrä, välähdys (s), tauko (s), jakson lopun pimeä (s)], kantama = optinen kantama (M), h = valon korkeus vedestä (m),
 * sektorit = [alkukulma, loppukulma, väri] suuntimina mereltä valoa kohti. */
(function (root) {
  'use strict';
  var LISTA = [
    {"numero":"29183","nimi":"Mustalahti","tyyppi":"Apuloisto","nl":99,"lon":23.750366,"lat":61.506053,"h":11.5,"kantama":2.0,"tunnus":"F","tarkka":null,"sektorit":[[0.0,360.0,"p"]]},
    {"numero":"28125","nimi":"Santalahti","tyyppi":"Apuloisto","nl":99,"lon":23.707024,"lat":61.508851,"h":6.2,"kantama":2.0,"tunnus":"F","tarkka":null,"sektorit":[[0.0,360.0,"p"]]},
    {"numero":"28127","nimi":"Naistenlahti läntinen","tyyppi":"Apuloisto","nl":99,"lon":23.768553,"lat":61.509397,"h":4.1,"kantama":2.0,"tunnus":"F","tarkka":null,"sektorit":[[136.0,223.0,"vi"]]},
    {"numero":"28126","nimi":"Naistenlahti itäinen","tyyppi":"Apuloisto","nl":99,"lon":23.768277,"lat":61.509861,"h":3.7,"kantama":2.0,"tunnus":"F","tarkka":null,"sektorit":[[0.0,360.0,"p"]]},
    {"numero":"28843","nimi":"Siilinkari","tyyppi":"Apuloisto","nl":99,"lon":23.753916,"lat":61.517582,"h":6.5,"kantama":6.0,"tunnus":"VQ (5) 6 s","tarkka":[5,0.2,0.25,3.75],"sektorit":[[0.0,360.0,"k"]]},
    {"numero":"26636","nimi":"Siilinkari","tyyppi":"Viitta","nl":6,"lon":23.759904,"lat":61.519065,"h":2.2,"kantama":2.3,"tunnus":"VQ (3) 5 s","tarkka":[3,0.15,0.45,3.2],"sektorit":[[0.0,360.0,"v"]]},
    {"numero":"26759","nimi":"Toikonkari","tyyppi":"Viitta","nl":6,"lon":23.789453,"lat":61.800533,"h":3.0,"kantama":1.6,"tunnus":"VQ (3) 5 s","tarkka":[3,0.15,0.45,3.2],"sektorit":[[0.0,360.0,"v"]]},
    {"numero":"26760","nimi":"Pääskynkari","tyyppi":"Viitta","nl":5,"lon":23.803727,"lat":61.809449,"h":3.0,"kantama":4.5,"tunnus":"VQ (9) 10 s","tarkka":[9,0.15,0.45,4.6],"sektorit":[[0.0,360.0,"v"]]},
    {"numero":"28129","nimi":"Rypynniemi","tyyppi":"Sektoriloisto","nl":99,"lon":23.880381,"lat":61.822999,"h":7.9,"kantama":5.0,"tunnus":"VQ (2) 3 s","tarkka":[2,0.2,0.3,2.0],"sektorit":[[128.0,142.0,"vi"],[142.0,149.0,"v"],[149.0,195.0,"p"],[195.0,215.0,"v"]]},
    {"numero":"28128","nimi":"Solkiankari","tyyppi":"Apuloisto","nl":99,"lon":23.887864,"lat":61.830535,"h":3.0,"kantama":3.6,"tunnus":"Q","tarkka":[1,0.15,0.85,0],"sektorit":[[92.0,215.0,"v"]]},
    {"numero":"28844","nimi":"Rasukari","tyyppi":"Apuloisto","nl":99,"lon":24.126128,"lat":61.965751,"h":5.8,"kantama":1.8,"tunnus":"VQ (5) 6 s","tarkka":[5,0.15,0.15,4.5],"sektorit":[[0.0,360.0,"k"]]},
    {"numero":"28074","nimi":"Mustasaari","tyyppi":"Sektoriloisto","nl":99,"lon":24.074015,"lat":62.097383,"h":5.2,"kantama":5.0,"tunnus":"VQ (2) 3 s","tarkka":[2,0.2,0.3,2.0],"sektorit":[[52.0,141.0,"vi"],[141.0,145.0,"v"],[145.0,158.0,"p"],[158.0,183.0,"vi"],[183.0,187.5,"v"],[187.5,192.0,"p"],[333.0,338.0,"vi"],[338.0,357.0,"v"],[357.0,52.0,"p"]]},
    {"numero":"28845","nimi":"Kilvensalmi","tyyppi":"Sektoriloisto","nl":99,"lon":23.976617,"lat":62.124193,"h":5.0,"kantama":4.0,"tunnus":"VQ (2) 3 s","tarkka":[2,0.2,0.3,2.0],"sektorit":[[79.0,86.0,"vi"],[86.0,89.0,"v"],[89.0,172.0,"p"],[172.0,223.0,"vi"],[223.0,229.0,"v"],[229.0,254.0,"p"]]},
    {"numero":"28846","nimi":"Pentinsaari","tyyppi":"Apuloisto","nl":99,"lon":23.894808,"lat":62.125793,"h":5.2,"kantama":2.0,"tunnus":"VQ (5) 6 s","tarkka":[5,0.15,0.15,4.5],"sektorit":[[0.0,360.0,"k"]]},
    {"numero":"28847","nimi":"Näntönsalmi","tyyppi":"Sektoriloisto","nl":99,"lon":23.755135,"lat":62.148944,"h":4.9,"kantama":2.8,"tunnus":"VQ (2) 3 s","tarkka":[2,0.2,0.3,2.0],"sektorit":[[50.0,103.0,"vi"],[103.0,127.0,"v"],[127.0,270.0,"p"],[270.0,325.0,"vi"],[325.0,329.5,"v"],[329.5,50.0,"p"]]},
    {"numero":"28848","nimi":"Savisaari","tyyppi":"Sektoriloisto","nl":99,"lon":23.711777,"lat":62.162404,"h":4.9,"kantama":2.8,"tunnus":"VQ (2) 3 s","tarkka":[2,0.2,0.3,2.0],"sektorit":[[151.0,312.0,"k"],[312.0,352.0,"vi"],[352.0,357.0,"v"],[357.0,82.0,"p"]]},
    {"numero":"28849","nimi":"Koronranta","tyyppi":"Apuloisto","nl":99,"lon":23.652549,"lat":62.214947,"h":4.1,"kantama":3.8,"tunnus":"VQ (5) 6 s","tarkka":[5,0.2,0.25,3.75],"sektorit":[[214.0,352.0,"k"]]}
  ];
  var api = { lahde: 'Väylävirasto, vesiväylätiedot, CC BY 4.0, haettu 31.12.2026', lista: LISTA, numerolla: function (n) { for (var i = 0; i < LISTA.length; i++) if (LISTA[i].numero === String(n)) return LISTA[i]; return null; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Loistot = api;
})(typeof window !== 'undefined' ? window : globalThis);
