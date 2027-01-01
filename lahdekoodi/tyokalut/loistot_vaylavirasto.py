#!/usr/bin/env python3
"""Hakee Väyläviraston avoimesta rajapinnasta alueen valaistut turvalaitteet (loistot ja valoviitat) ja kirjoittaa ne
simulaattorin taulukoksi simulaattori/js/loistot.js.

Taulukossa on jokaisesta valosta paikka, valon korkeus vedestä, optinen kantama (nimellinen kantama, M), virallinen valotunnus,
tarkka valotunnus (välähdysten ja taukojen kestot) ja sektorit. Simulaattori käyttää taulukkoa kahteen asiaan:
  1. kaukana olevat loistot näkyvät yöllä ilman, että turvalaiteruutuja pitää lukea kymmenien kilometrien säteeltä
  2. valot vilkkuvat tarkan valotunnuksen mukaan (esim. VQ (5) 6 s = 5 x (0,20 + 0,25) + 3,75 s)

Lähde: Väylävirasto, vesiväylätiedot (turvalaitteet_uusi, loistot_uusi, valosektorit_uusi), lisenssi CC BY 4.0.
Käyttö: python3 loistot_vaylavirasto.py   (tarvitsee verkkoyhteyden osoitteeseen avoinapi.vaylapilvi.fi)
"""
import datetime, json, pathlib, re, urllib.parse, urllib.request

# Yksi taulukko molemmille alueille (2.1.2027): Näsijärvi ja Tampere - Virrat -väylä (ennen eteläraja 61,45) sekä Pyhäjärvi Lempäälän kanavalle ja Nokialle (eteläraja 61,28).
# Simulaattori näyttää taulukosta vain valitun alueen järven valot (alue.js, Alue.kuuluu).
BBOX = '23.30,61.28,24.50,62.25,EPSG:4326'
URL = 'https://avoinapi.vaylapilvi.fi/vaylatiedot/ows'
OUT = pathlib.Path(__file__).resolve().parent.parent / 'simulaattori' / 'js' / 'loistot.js'


def hae(taso):
    q = urllib.parse.urlencode({'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature', 'typeNames': 'vesivaylatiedot:' + taso,
                                'outputFormat': 'application/json', 'srsName': 'EPSG:4326', 'bbox': BBOX})
    with urllib.request.urlopen(URL + '?' + q, timeout=120) as r:
        return json.load(r)['features']


def luku(s):
    return float(s.replace(',', '.'))


def tarkka(s):
    """'5*(0,20+0,25) + 3,75=6,00 s' -> [5, 0.20, 0.25, 3.75]; '0,15+0,85=1,00 s' -> [1, 0.15, 0.85, 0]; kiinteä valo -> None"""
    if not s:
        return None
    m = re.match(r'\s*(\d+)\s*\*\s*\(\s*([\d,]+)\s*\+\s*([\d,]+)\s*\)\s*\+\s*([\d,]+)\s*=', s)
    if m:
        return [int(m.group(1)), luku(m.group(2)), luku(m.group(3)), luku(m.group(4))]
    m = re.match(r'\s*([\d,]+)\s*\+\s*([\d,]+)\s*=', s)
    if m:
        return [1, luku(m.group(1)), luku(m.group(2)), 0]
    return None


def main():
    laitteet, loistot, sektorit = hae('turvalaitteet_uusi'), hae('loistot_uusi'), hae('valosektorit_uusi')
    lo = {str(f['properties']['turvalaitenumero']): f['properties'] for f in loistot}
    se = {}
    for f in sektorit:
        p = f['properties']
        se.setdefault(str(p['tlnumero']), []).append([p['alkukulma'], p['loppukulma'], p['vari']])
    lista = []
    for f in laitteet:
        p = f['properties']
        if p['valaistu'] != 'K':
            continue
        n = str(p['turvalaitenumero'])
        l = lo.get(n, {})
        g = f['geometry']['coordinates']
        while isinstance(g[0], list):
            g = g[0]
        lista.append({
            'numero': n, 'nimi': p['nimifi'], 'tyyppi': p['turvalaitetyyppifi'], 'nl': p['navigointilajikoodi'],
            'lon': round(g[0], 6), 'lat': round(g[1], 6),
            'h': l.get('korkeusvedesta'), 'kantama': l.get('optinenkanto'),
            'tunnus': l.get('viralvalotunnuse') or '', 'tarkka': tarkka(l.get('tarkkavalotunnus')),
            'sektorit': sorted(se.get(n, []), key=lambda s: s[0]),
        })
    lista.sort(key=lambda a: (a['lat'], a['lon']))
    pvm = datetime.date.today().strftime('%-d.%-m.%Y')
    js = ('/* Simulaattori – valaistut turvalaitteet (loistot ja valoviitat) koko alueelta.\n'
          ' * Tiedosto on tuotettu skriptillä lahdekoodi/tyokalut/loistot_vaylavirasto.py, älä muokkaa käsin.\n'
          ' * Lähde: Väylävirasto, vesiväylätiedot (turvalaitteet, loistot, valosektorit), CC BY 4.0, haettu ' + pvm + '.\n'
          ' * tarkka = [välähdysten määrä, välähdys (s), tauko (s), jakson lopun pimeä (s)], kantama = optinen kantama (M), h = valon korkeus vedestä (m),\n'
          ' * sektorit = [alkukulma, loppukulma, väri] suuntimina mereltä valoa kohti. */\n'
          '(function (root) {\n  \'use strict\';\n  var LISTA = ' + json.dumps(lista, ensure_ascii=False, separators=(',', ':')).replace('},{', '},\n    {').replace('[{', '[\n    {').replace('}]', '}\n  ]') + ';\n'
          '  var api = { lahde: \'Väylävirasto, vesiväylätiedot, CC BY 4.0, haettu ' + pvm + '\', lista: LISTA, numerolla: function (n) { for (var i = 0; i < LISTA.length; i++) if (LISTA[i].numero === String(n)) return LISTA[i]; return null; } };\n'
          '  if (typeof module !== \'undefined\' && module.exports) module.exports = api; else root.Loistot = api;\n'
          '})(typeof window !== \'undefined\' ? window : globalThis);\n')
    OUT.write_text(js, encoding='utf-8')
    print(OUT, len(lista), 'valoa')


if __name__ == '__main__':
    main()
