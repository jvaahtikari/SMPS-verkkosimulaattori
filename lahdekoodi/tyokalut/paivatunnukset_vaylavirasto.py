#!/usr/bin/env python3
"""Hakee Väyläviraston avoimesta rajapinnasta alueen kiinteiden turvalaitteiden päivätunnukset (kummelit, loistot, linjamerkit)
ja kirjoittaa ne simulaattorin taulukoksi simulaattori/js/paivatunnukset.js.

Taulukossa on jokaisesta päivätunnuksesta muoto, värit, väritys, korkeus ja leveys sekä huipun korkeus maasta ja vedestä.
Simulaattori piirtää niiden mukaan kummelin ja loiston rakenteen (merimerkit3d.js): aiemmin jokainen kummeli oli sama kivikasa
ja jokainen loisto sama valkoinen torni.

Levymäisillä kummeleilla (suorakaide, neliö, kolmio) ei ole aineistossa suuntaa. Suunta lasketaan tässä lähimmän navigointilinjan
lähimpään pisteeseen: päivätunnus on pystytetty väylältä katsottavaksi. Tämä on päätelmä, ei aineiston tieto.

Lähde: Väylävirasto, vesiväylätiedot (turvalaitteet_uusi, paivatunnukset_uusi, navigointilinjat_uusi), lisenssi CC BY 4.0.
Käyttö: python3 paivatunnukset_vaylavirasto.py   (tarvitsee verkkoyhteyden osoitteeseen avoinapi.vaylapilvi.fi)
"""
import datetime, json, math, pathlib, urllib.parse, urllib.request

BBOX = '23.30,61.28,24.50,62.25,EPSG:4326'   # sama alue kuin loistot_vaylavirasto.py:ssä: Näsijärvi ja Pyhäjärvi yhdessä taulukossa (2.1.2027)
URL = 'https://avoinapi.vaylapilvi.fi/vaylatiedot/ows'
OUT = pathlib.Path(__file__).resolve().parent.parent / 'simulaattori' / 'js' / 'paivatunnukset.js'

MUOTO = {'Kartiomainen': 'kartio', 'Lieriömäinen': 'lierio', 'Suorakaide': 'suorakaide', 'Neliömäinen': 'nelio', 'Loistokoju': 'koju',
         'Pylväsmäinen': 'pylvas', 'Pyöreä': 'pyorea', 'Kolmiomainen': 'kolmio', 'Neliö kärjellään': 'salmiakki', 'Suunnikas': 'suunnikas',
         'Sukkulamainen': 'sukkula', 'Tarkemmin määrittelemätön': 'muu',
         'Pallomainen': 'muu', 'Tynnyrimäinen': 'muu'}   # ei omaa mallia (2.1.2027, Pyhäjärven ja Mallasveden kummeleita): piirretään kuten määrittelemätön
VARI = {'Valkoinen': 'w', 'Punainen': 'r', 'Musta': 'b', 'Keltainen': 'y', 'Harmaa': 'harmaa', 'Vihreä': 'g', 'Sininen': 'sini'}
KUVIO = {'Yksivärinen': 'yksi', 'Ruudut': 'ruudut', 'Pystyraidat': 'pysty', 'Vaakavyöt ylhäältä lukien': 'vaaka', 'Yläosa/alaosa': 'ylaala',
         'Suorakaide/kolmio': 'suorakaide_kolmio'}
LEVYT = ('suorakaide', 'nelio', 'kolmio', 'salmiakki', 'suunnikas')   # litteät päivätunnukset, joille lasketaan suunta


def hae(taso):
    q = urllib.parse.urlencode({'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature', 'typeNames': 'vesivaylatiedot:' + taso,
                                'outputFormat': 'application/json', 'srsName': 'EPSG:4326', 'bbox': BBOX})
    with urllib.request.urlopen(URL + '?' + q, timeout=120) as r:
        return json.load(r)['features']


def piste(g):
    c = g['coordinates']
    while isinstance(c[0], list):
        c = c[0]
    return c[0], c[1]


def viivat(g):
    c = g['coordinates']
    return [c] if g['type'] == 'LineString' else c


def suunta_vaylalle(lon, lat, linjat):
    """Suuntima (asteina pohjoisesta myötäpäivään) pisteestä lähimmän navigointilinjan lähimpään pisteeseen ja etäisyys metreinä."""
    kx, ky = 111320.0 * math.cos(math.radians(lat)), 111320.0
    paras = None
    for ln in linjat:
        for i in range(len(ln) - 1):
            ax, ay = (ln[i][0] - lon) * kx, (ln[i][1] - lat) * ky
            bx, by = (ln[i + 1][0] - lon) * kx, (ln[i + 1][1] - lat) * ky
            dx, dy = bx - ax, by - ay
            l2 = dx * dx + dy * dy
            t = max(0.0, min(1.0, -(ax * dx + ay * dy) / l2)) if l2 > 0 else 0.0
            px, py = ax + t * dx, ay + t * dy
            d = math.hypot(px, py)
            if paras is None or d < paras[0]:
                paras = (d, px, py)
    if paras is None:
        return None, None
    return round(math.degrees(math.atan2(paras[1], paras[2])) % 360), round(paras[0])


def luku(v):
    return None if v is None else round(float(v), 2)


def main():
    laitteet, tunnukset, linjat_f = hae('turvalaitteet_uusi'), hae('paivatunnukset_uusi'), hae('navigointilinjat_uusi')
    linjat = [ln for f in linjat_f for ln in viivat(f['geometry'])]
    la = {str(f['properties']['turvalaitenumero']): f for f in laitteet}
    rivit, tuntemattomat = {}, set()
    for f in tunnukset:
        p = f['properties']
        n = str(p['turvalaitenumero'])
        tl = la.get(n)
        if not tl:
            continue
        muoto = MUOTO.get(p['paivamerkkimuotofi'])
        if muoto is None:
            tuntemattomat.add(p['paivamerkkimuotofi']); muoto = 'muu'
        varit = [VARI.get(v.strip().capitalize(), 'w') for v in (p['paivamerkkivarifi'] or 'Valkoinen').split('/')]
        kuvio = KUVIO.get(p['paivamerkkivaritysfi'], 'yksi')
        suunta = None
        if muoto in LEVYT and tl['properties']['turvalaitetyyppifi'] == 'Kummeli':
            lon, lat = piste(tl['geometry'])
            suunta, _ = suunta_vaylalle(lon, lat, linjat)
        tunnus = (p['paivamerkkikummelitunnus'] or '').strip() or None
        rivit[n] = [muoto, varit, kuvio, luku(p['paivamerkkikorkeus']), luku(p['paivamerkkileveys']), luku(p['paivamerkkikorkeusmaasta']),
                    luku(p['paivamerkkikorkeusvedesta']), tunnus, suunta]
    pvm = datetime.date.today().strftime('%-d.%-m.%Y')
    runko = ',\n'.join('    ' + json.dumps(n) + ':' + json.dumps(rivit[n], ensure_ascii=False, separators=(',', ':')) for n in sorted(rivit, key=int))
    js = ('/* Simulaattori – kiinteiden turvalaitteiden päivätunnukset (kummelit, loistot, linjamerkit) koko alueelta.\n'
          ' * Tiedosto on tuotettu skriptillä lahdekoodi/tyokalut/paivatunnukset_vaylavirasto.py, älä muokkaa käsin.\n'
          ' * Lähde: Väylävirasto, vesiväylätiedot (turvalaitteet, päivätunnukset, navigointilinjat), CC BY 4.0, haettu ' + pvm + '.\n'
          ' * Rivi: turvalaitenumero → [muoto, värit, väritys, korkeus (m), leveys (m), huipun korkeus maasta (m), huipun korkeus vedestä (m), kummelin tunnus,\n'
          ' * suunta]. Suunta (asteina pohjoisesta myötäpäivään) on vain levymäisillä kummeleilla, ja se on laskettu lähimmän navigointilinjan lähimpään\n'
          ' * pisteeseen: aineistossa suuntaa ei ole. Puuttuva tieto on null. */\n'
          '(function (root) {\n  \'use strict\';\n  var T = {\n' + runko + '\n  };\n'
          '  function numerolla(n) {\n    var r = T[String(n)]; if (!r) return null;\n'
          '    return { muoto: r[0], varit: r[1], kuvio: r[2], korkeus: r[3], leveys: r[4], maasta: r[5], vedesta: r[6], tunnus: r[7], suunta: r[8] };\n  }\n'
          '  var api = { lahde: \'Väylävirasto, vesiväylätiedot, CC BY 4.0, haettu ' + pvm + '\', taulu: T, numerolla: numerolla, lukumaara: ' + str(len(rivit)) + ' };\n'
          '  if (typeof module !== \'undefined\' && module.exports) module.exports = api; else root.Paivatunnukset = api;\n'
          '})(typeof window !== \'undefined\' ? window : globalThis);\n')
    OUT.write_text(js, encoding='utf-8')
    print(OUT, len(rivit), 'päivätunnusta', 'tuntemattomat muodot:', sorted(tuntemattomat) or 'ei')


if __name__ == '__main__':
    main()
