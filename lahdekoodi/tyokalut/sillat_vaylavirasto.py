#!/usr/bin/env python3
"""Hakee Väyläviraston avoimesta rajapinnasta siltojen alikulkukorkeudet ja kirjoittaa ne simulaattorin taulukoksi simulaattori/js/sillat.js.

Aineistopaketin tiekerroksessa ei ole sillan korkeutta, joten simulaattori arvioi kannen alapinnan maanpinnasta (vähintään 4 m). Taulukosta
simulaattori saa todellisen alikulkukorkeuden niille silloille, joille se on ilmoitettu (sillat3d.js ja tormays.js):
  1. sillan kansi piirretään ilmoitetulle korkeudelle
  2. alus ei mahdu sillan ali, jos alikulkukorkeus on pienempi kuin aluksen korkeus vesiviivasta
  3. sillan ilmoitetun kohdan ympärille jätetään kulkuaukko, johon ei piirretä pilareita

Lähteitä on kaksi, ja molemmat rivit otetaan mukaan (simulaattori käyttää sillan pienintä arvoa):
  - taitorakennerekisterin sillat, joilla on alittavan vesiväylän alikulkukorkeus (taitorakenteet:silta, kenttä alittav_vayla_korkraj_vesiv): sillan keskipiste
  - vesiliikennemerkit "Rajoitettu alikulkukorkeus" (vesivaylatiedot:vesiliikennemerkit_uusi, vlmlajityyppi 15), jotka nimen tai sijaintikuvauksen
    mukaan ovat sillassa. Sama merkki on myös ilmajohdoilla, ja ne jätetään pois.
Avattavat sillat (vesivaylatiedot:sulkukanavat_avattavat_sillat) merkitään kentällä avattava: ilmoitettu korkeus koskee suljettua siltaa, ja simulaattori
jättää ne ennalleen (arvioitu kansi, ei törmäystä).

Lähde: Väylävirasto, taitorakennerekisteri ja vesiväylätiedot, lisenssi CC BY 4.0.
Käyttö: python3 sillat_vaylavirasto.py   (tarvitsee verkkoyhteyden osoitteeseen avoinapi.vaylapilvi.fi)
"""
import datetime, json, math, pathlib, re, urllib.parse, urllib.request

BBOX = '23.30,61.28,24.50,62.25,EPSG:4326'   # sama alue kuin loistot_vaylavirasto.py:ssä: Näsijärvi ja Pyhäjärvi yhdessä taulukossa
URL = 'https://avoinapi.vaylapilvi.fi/vaylatiedot/ows'
OUT = pathlib.Path(__file__).resolve().parent.parent / 'simulaattori' / 'js' / 'sillat.js'
AVATTAVA_M = 80          # rivi on avattavan sillan, jos se on näin lähellä avattavan sillan aluetta (m)
SILLASSA = re.compile(r'^\s*(sillassa|siltarakenteessa)|sillan\s+\S*reunassa', re.I)   # merkin sijaintikuvaus, joka kertoo merkin olevan sillassa


def hae(taso):
    q = urllib.parse.urlencode({'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature', 'typeNames': taso,
                                'outputFormat': 'application/json', 'srsName': 'EPSG:4326', 'bbox': BBOX})
    with urllib.request.urlopen(URL + '?' + q, timeout=180) as r:
        return json.load(r)['features']


def piste(g):
    c = g['coordinates']
    while isinstance(c[0], list):
        c = c[0]
    return float(c[0]), float(c[1])


def kaikki_pisteet(g):
    out = []

    def kay(c):
        if isinstance(c[0], list):
            for x in c:
                kay(x)
        else:
            out.append((float(c[0]), float(c[1])))
    kay(g['coordinates'])
    return out


def etaisyys_m(a, b):
    kx = 111320.0 * math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 111320.0)


def luku(v):
    try:
        x = float(str(v).replace(',', '.'))
    except (TypeError, ValueError):
        return None
    return x if x > 0 else None


def siisti(nimi):
    """'Ratinan silta        (W)  (Kpa=L)' -> 'Ratinan silta': rekisterin nimessä on sulkeissa rakennetyypin lyhenteitä."""
    return re.sub(r'\s+', ' ', re.sub(r'\([^)]*\)', ' ', str(nimi or ''))).strip()


def main():
    sillat, merkit, avattavat = hae('taitorakenteet:silta'), hae('vesivaylatiedot:vesiliikennemerkit_uusi'), hae('vesivaylatiedot:sulkukanavat_avattavat_sillat')
    av = [p for f in avattavat for p in kaikki_pisteet(f['geometry'])]

    def avattava(lonlat):
        return any(etaisyys_m(lonlat, p) <= AVATTAVA_M for p in av)

    rivit = []
    for f in sillat:
        p = f['properties']
        h = luku(p.get('alittav_vayla_korkraj_vesiv'))
        if h is None:
            continue
        ll = piste(f['geometry'])
        rivit.append({'nimi': siisti(p.get('nimi')), 'lon': round(ll[0], 6), 'lat': round(ll[1], 6), 'alikulku': h, 'lahde': 'rekisteri', 'tunnus': p.get('tunnus') or ''})
    for f in merkit:
        p = f['properties']
        h = luku(p.get('rajoitusarvo'))
        if p.get('vlmlajityyppi') != 15 or h is None:
            continue
        nimi, sij = str(p.get('nimifi') or ''), str(p.get('sijaintifi') or '')
        if not (re.search(r'silta|sulku', nimi, re.I) or SILLASSA.search(sij)):
            continue      # ilmajohdon tai muun rajoituksen merkki
        ll = piste(f['geometry'])
        rivit.append({'nimi': siisti(nimi), 'lon': round(ll[0], 6), 'lat': round(ll[1], 6), 'alikulku': h, 'lahde': 'merkki', 'tunnus': str(p.get('tklnumero') or '')})
    for r in rivit:
        if avattava((r['lon'], r['lat'])) or re.search(r'kääntösilta|läppäsilta|nostosilta', r['nimi'], re.I):
            r['avattava'] = True
    rivit.sort(key=lambda a: (-a['lat'], a['lon'], a['lahde']))
    pvm = datetime.date.today().strftime('%-d.%-m.%Y')
    js = ('/* Simulaattori – siltojen alikulkukorkeudet koko alueelta (Näsijärvi ja Pyhäjärvi).\n'
          ' * Tiedosto on tuotettu skriptillä lahdekoodi/tyokalut/sillat_vaylavirasto.py, älä muokkaa käsin.\n'
          ' * Lähde: Väylävirasto, taitorakennerekisteri ja vesiväylätiedot (vesiliikennemerkit, avattavat sillat), CC BY 4.0, haettu ' + pvm + '.\n'
          ' * alikulku = alikulkukorkeus vedenpinnasta (m), lahde = rekisteri (sillan keskipiste) tai merkki (vesiliikennemerkki sillassa),\n'
          ' * avattava = avattava silta, jonka korkeus koskee suljettua siltaa (simulaattori ei käytä näitä rivejä). */\n'
          '(function (root) {\n  \'use strict\';\n  var LISTA = ' + json.dumps(rivit, ensure_ascii=False, separators=(',', ':')).replace('},{', '},\n    {').replace('[{', '[\n    {').replace('}]', '}\n  ]') + ';\n'
          '  var api = { lahde: \'Väylävirasto, taitorakennerekisteri ja vesiväylätiedot, CC BY 4.0, haettu ' + pvm + '\', lista: LISTA };\n'
          '  if (typeof module !== \'undefined\' && module.exports) module.exports = api; else root.Sillat = api;\n'
          '})(typeof window !== \'undefined\' ? window : globalThis);\n')
    OUT.write_text(js, encoding='utf-8')
    print(OUT, len(rivit), 'riviä, joista avattavia', sum(1 for r in rivit if r.get('avattava')))


if __name__ == '__main__':
    main()
