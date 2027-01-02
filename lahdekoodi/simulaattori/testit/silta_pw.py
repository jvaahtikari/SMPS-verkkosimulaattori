"""Siltojen alikulku selaimessa synteettisellä Ratinan suvannolla (2.1.2027): koko ketju maastosta törmäykseen ilman aineistopakettia.

Ajo: palvele hakemisto lahdekoodi (python3 -m http.server 8154 --bind 127.0.0.1) ja aja  python3 silta_pw.py
Sivun Aineisto-moduulin ruutujen luku (layers ja png) korvataan testissä keksityllä aineistolla Pyhäjärven alueella:
  - suorakulmainen vesialue (maastokuvion luokka jarvi) Ratinan suvannon ympärillä, korkeusmallissa vesi 77,2 m ja maa 2,8 m sen yläpuolella
  - kolme siltaa (tie, taso 1) veden yli oikeilla paikoillaan: Laukonsilta ja Tampereen valtatie (Ratinan silta) saavat alikulkukorkeuden
    Väyläviraston taulukosta (6 m ja 7 m), ja Vuolteenkatu saa sen alueen omasta rivistä (alue.js, sillat.omat: Vuolteen silta 3,0 m, oletettu yläraja)
Pyhäjärven vene on Pv135 Turva (korkeus vesiviivasta 3,46 m, masto ylhäällä). Testi tarkistaa, että vesi on vettä Pyhäjärven vedenpinnalla (ei
pohjakosketusta lähdössä uudessa lähtöpaikassa), että __sim.sillat() luettelee sillat korkeuksineen, että Turva ajaa Laukonsillan ali ja pysähtyy
Vuolteen sillan kanteen, että kolmesta sillasta täsmälleen yksi pysäyttää Turvan ja että alikulkukorkeutta matalampi vene pääsee kulkuaukosta.
Lopuksi sama aineisto siirretään Mustalahden edustalle ja ajetaan Näsijärven alueella: siellä silloille ei ole taulukon riviä, kansi on arvion mukaan
4 m:n korkeudella kuten ennen, eikä se pysäytä Repaa.
Keksitty aineisto ei kerro mitään oikeiden siltojen korkeuksista: se osoittaa vain, että sääntö toimii simulaattorissa päästä päähän."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

SIM = os.environ.get('SIM_URL', 'http://127.0.0.1:8154/simulaattori.html')
virheet = []


def ok(c, t):
    print(('ok    ' if c else 'VIRHE ') + t)
    if not c:
        virheet.append(t)


AINEISTO = r'''(siirto) => {
  var P = Paikka, LAKE = P.LAKE_Z, EXT = 4096, dE = siirto[0], dN = siirto[1];   // siirto: sama aineisto toiseen paikkaan (Näsijärven koe)
  var W = { e0: 327380 + dE, e1: 327940 + dE, n0: 6821700 + dN, n1: 6822450 + dN };   // vesialue (TM35FIN): lähtöpaikka E 327790, N 6822108 on vedessä
  var TIET = [
    { nimi: 'Laukonsilta', luokka: 12314, n: 6822066 + dN, e0: 327340 + dE, e1: 327980 + dE },
    { nimi: 'Tampereen valtatie', luokka: 12111, n: 6821793 + dN, e0: 327340 + dE, e1: 327980 + dE },
    { nimi: 'Vuolteenkatu', luokka: 12121, n: 6822245 + dN, e0: 327340 + dE, e1: 327980 + dE }   // Vuolteen sillan oikea paikka (E 327816, N 6822245)
  ];
  function ruutuun(z, x, y, e, n) { var ll = P.enToLonLat(e, n), t = P.lonlatToTile(ll.lon, ll.lat, z); return [Math.round((t.x - x) * EXT), Math.round((t.y - y) * EXT)]; }
  window.__synt = { layers: 0, png: 0, W: W, TIET: TIET };
  Aineisto.layers = function (z, x, y, names) {
    window.__synt.layers++;
    var out = {}; names.forEach(function (nm) { out[nm] = { extent: EXT, features: [] }; });
    var c = ruutuun(z, x, y, (W.e0 + W.e1) / 2, (W.n0 + W.n1) / 2);
    if (Math.abs(c[0]) > EXT * 30 || Math.abs(c[1]) > EXT * 30) return Promise.resolve(out);   // kaukaiset ruudut ovat tyhjiä
    if (out.maastokuvio) {
      var a = ruutuun(z, x, y, W.e0, W.n1), b = ruutuun(z, x, y, W.e1, W.n0);   // luoteis- ja kaakkoiskulma
      out.maastokuvio.features.push({ type: 3, props: { luokka: 'jarvi' }, parts: [[a[0], a[1], b[0], a[1], b[0], b[1], a[0], b[1], a[0], a[1]]] });
    }
    if (out.tie) TIET.forEach(function (r) {
      var p = ruutuun(z, x, y, r.e0, r.n), q = ruutuun(z, x, y, r.e1, r.n);
      out.tie.features.push({ type: 2, props: { luokka: r.luokka, taso: 1, nimi: r.nimi }, parts: [[p[0], p[1], q[0], q[1]]] });
    });
    return Promise.resolve(out);
  };
  Aineisto.png = function (kind, z, x, y) {
    if (kind !== 'dem') return Promise.resolve(null);
    window.__synt.png++;
    var n = 256, data = new Uint8ClampedArray(n * n * 4);
    for (var j = 0; j < n; j++) for (var i = 0; i < n; i++) {
      var ll = P.tileLonLat(z, x, y, (i + 0.5) / n, (j + 0.5) / n), en = P.lonlatToEN(ll.lon, ll.lat);
      var vesi = en.e > W.e0 && en.e < W.e1 && en.n > W.n0 && en.n < W.n1, v = Math.round(((vesi ? LAKE : LAKE + 2.8) + 10000) * 10), k = 4 * (j * n + i);
      data[k] = (v >> 16) & 255; data[k + 1] = (v >> 8) & 255; data[k + 2] = v & 255; data[k + 3] = 255;
    }
    return Promise.resolve({ w: n, h: n, data: data });
  };
}'''
# Alus annettuun paikkaan ja ruutusuuntaan, käsky pitää suunta ja ajaa 6 solmua, aikakerroin 5
AJA = '''(a) => { var S = __sim.S, o = __sim.origin; S.x = a[0] - o.e; S.y = a[1] - o.n; S.hdg = a[2]; S.v = 0; S.rate = 0; S.rudder = 0;
  Liike.orderHeading(S, Liike.trueHdg(S)); Liike.orderSpeed(S, 6); S.speedFactor = 5; }'''
PAIKKA = 'JSON.parse(JSON.stringify({ e: __sim.S.x + __sim.origin.e, n: __sim.S.y + __sim.origin.n, v: __sim.S.v, jaa: __sim.frozen, osuma: __sim.collision, pohja: __sim.ground, osumia: __sim.rec.collisions.length }))'


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport={'width': 1100, 'height': 760})
        errs, loki = [], []
        page = await ctx.new_page()
        page.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)[:300]))
        page.on('console', lambda m: loki.append(m.text) if ('Silta on este' in m.text or 'sillan kanteen' in m.text or 'vedenpinta' in m.text) else None)
        await page.route('**/jvaahtikari.github.io/**', lambda r: r.abort())
        await page.route('**/api/**', lambda r: r.abort())
        await page.goto(SIM + '?maisema=oma&alue=pyhajarvi&veneet=ei'); await page.wait_for_timeout(1000)
        await page.evaluate(AINEISTO, [0, 0])
        await page.evaluate('''() => { document.querySelector('#segScene button[data-v="own"]').click(); document.getElementById('startBtn').click(); }''')
        for _ in range(120):
            if await page.evaluate('__sim.mode') == 'run':
                break
            await page.wait_for_timeout(1000)
        ok(await page.evaluate('__sim.mode') == 'run', 'ajo käynnistyy keksityllä Pyhäjärven aineistolla')
        await page.wait_for_timeout(4000)
        st = await page.evaluate(PAIKKA)
        tark = await page.evaluate('__sim.vedenpintaTarkistus')
        synt = await page.evaluate('JSON.parse(JSON.stringify({ layers: __synt.layers, png: __synt.png, vesi: __view.terrain.heightAt(__sim.S.x, __sim.S.y, true, 16), maa: __view.terrain.heightAt(327300 - __sim.origin.e, 6822260 - __sim.origin.n, true) }))')
        print('ruutupyyntöjä', synt['layers'], 'korkeusmallin ruutuja', synt['png'], 'maaston korkeus aluksen kohdalla', synt['vesi'], 'ja rannalla', synt['maa'], 'tarkistus', tark)
        ok(st['pohja'] is None and not st['jaa'], 'ei pohjakosketusta lähdössä: vesi on vettä Pyhäjärven vedenpinnalla 77,2 m')
        # avovedessä maastosolmu on tyhjä (ei maata), jolloin korkeutta ei ole (None) tai se on 0
        ok(synt['vesi'] in (None, 0) and synt['maa'] is not None and abs(synt['maa'] - 2.8) < 0.05, 'maasto: aluksen kohdalla vettä (ei maata) ja ranta 2,8 m vedenpinnasta (%.2f m)' % (synt['maa'] or -1))
        ok(tark is not None and tark['korkeusmalli'] == 77.2 and tark['ero'] == 0, 'vedenpinnan tarkistus: korkeusmalli 77,2 m vastaa alueen asetusta')
        # sillat ja niiden alikulkukorkeudet
        sillat = await page.evaluate('__sim.sillat()')
        for s in sillat:
            print('  silta', json.dumps(s, ensure_ascii=False))
        nimet = {}
        for s in sillat:
            nimet.setdefault(s['nimi'], []).append(s)
        ok(len(sillat) == 3 and set(nimet) == {'Laukon silta', 'Ratinan silta', 'Vuolteen silta'}, '__sim.sillat() luettelee kolme siltaa: ' + ', '.join(sorted(nimet)))
        la, ra, vu = nimet.get('Laukon silta', [{}])[0], nimet.get('Ratinan silta', [{}])[0], nimet.get('Vuolteen silta', [{}])[0]
        ok(la.get('alikulku') == 6 and la.get('lahde') == 'taulukko' and ra.get('alikulku') == 7 and ra.get('lahde') == 'taulukko', 'Laukon silta 6 m ja Ratinan silta 7 m Väyläviraston taulukosta')
        ok(vu.get('lahde') == 'taulukko' and vu.get('alikulku') == 3, 'Vuolteen silta: %.1f m alueen omasta rivistä (oletettu yläraja, alue.js sillat.omat)' % (vu.get('alikulku') or -1))
        ok(await page.evaluate('__sim.vene.id') == 'turva' and await page.evaluate('Tormays.boatHeight()') == 3.46, 'Pyhäjärven vene on Turva, ja alikulkusääntö käyttää korkeutta 3,46 m (masto ylhäällä)')
        ok([s['nimi'] for s in sillat if s['este']] == ['Vuolteen silta'] and len([s for s in sillat if not s['este']]) == 2 and sillat[0]['veneenKorkeus'] == 3.46, 'Turvan (3,46 m) pysäyttää kolmesta sillasta täsmälleen yksi (Vuolteen silta), kaksi päästää läpi')
        s524 = await page.evaluate('__sim.sillat(5.24)')
        ok([s['nimi'] for s in s524 if s['este']] == ['Vuolteen silta'], '5,24 m korkean veneen (Repa) pysäyttäisi sama silta, Laukon silta (6 m) ja Ratinan silta (7 m) eivät')
        kannet = await page.evaluate('__sim.bridges.list().map(function (b) { return [b.name, b.deckBottomA, b.clearance, b.piers]; })')
        print('  kannet (nimi, alapinta päässä, alikulku, pilareita):', kannet)
        ok(all(abs(k[1] - k[2]) < 1e-6 for k in kannet), 'piirretyn kannen alapinta on sama kuin säännön alikulkukorkeus (6, 7 ja 3 m)')
        matalat = await page.evaluate('Tormays.lowBridges()')
        ok(len(matalat) == 1 and matalat[0]['nimi'] == 'Vuolteen silta' and matalat[0]['veneenKorkeus'] == 3.46 and matalat[0]['lahde'] == 'taulukko' and matalat[0]['alikulku'] == 3, 'Tormays.lowBridges(): ' + json.dumps(matalat, ensure_ascii=False))
        ok(any('Silta on este: Vuolteen silta' in t and '3.46' in t for t in loki), 'esteeksi tullut silta kirjattiin konsoliin: ' + (loki[0][:150] if loki else 'ei riviä'))
        await page.screenshot(path='/tmp/silta_lahto.png')
        # 1) Laukonsillan ali etelään kulkuaukon kohdalta (taulukon piste E 327565)
        await page.evaluate(AJA, [327565, 6822130, 180])
        for _ in range(60):
            st = await page.evaluate(PAIKKA)
            if st['jaa'] or st['n'] < 6822020:
                break
            await page.wait_for_timeout(500)
        ok(st['n'] < 6822020 and not st['jaa'] and st['osumia'] == 0, 'Turva ajaa Laukonsillan (6 m) ali ilman osumaa (N %.0f, sillan linja 6822066)' % st['n'])
        # 2) Vuolteen siltaa kohti pohjoiseen kulkuaukon kohdalta (alueen oman rivin piste E 327816): kansi pysäyttää
        await page.evaluate(AJA, [327816, 6822180, 0])
        for _ in range(80):
            st = await page.evaluate(PAIKKA)
            if st['jaa']:
                break
            await page.wait_for_timeout(500)
        teksti = await page.evaluate('document.getElementById("groundText").textContent')
        print('  ilmoitus:', teksti)
        ok(st['jaa'] and st['osuma'] is not None and st['osuma']['kind'] == 'silta' and st['osuma']['type'] == 'tormays', 'Turva pysähtyy Vuolteen sillan kanteen (törmäys)')
        keula = st['n'] + 4.31   # Turvan keulan kärki on 4,31 m kääntöpisteen edessä (alue.js: keulaX 7,31 - pivotX 3,0)
        ok(6822245 - 4 - 1.5 < keula <= 6822245 - 4 + 0.05, 'alus pysähtyi kannen reunaan: keula N %.1f, kannen eteläreuna N %.0f' % (keula, 6822245 - 4))
        ok('Vuolteen silta' in teksti and 'alikulkukorkeus on 3,0 m' in teksti and '3,46 m' in teksti, 'ilmoitus kertoo sillan, alikulkukorkeuden ja aluksen korkeuden')
        ok(any('Osuma sillan kanteen: Vuolteen silta' in t for t in loki), 'osuma kirjattiin konsoliin tarkistusta varten')
        await page.screenshot(path='/tmp/silta_osuma.png')
        # 3) alikulkukorkeutta matalampi vene (2,9 m, vain tässä testissä) pääsee saman kulkuaukon läpi: sääntö riippuu korkeudesta eikä aukossa ole pilaria
        await page.evaluate('''() => { document.getElementById('groundGo').click(); Tormays.setBoatHeight(2.9); }''')
        ok(await page.evaluate('Tormays.lowBridges().length') == 0, '2,9 m korkealle veneelle yksikään silta ei ole este')
        await page.evaluate(AJA, [327816, 6822180, 0])
        for _ in range(80):
            st = await page.evaluate(PAIKKA)
            if st['jaa'] or st['n'] > 6822270:
                break
            await page.wait_for_timeout(500)
        ok(st['n'] > 6822270 and not st['jaa'], '2,9 m korkea vene ajaa Vuolteen sillan kulkuaukosta (N %.0f, sillan linja 6822245)' % st['n'])
        await page.evaluate('() => { Tormays.setBoatHeight(null); }')
        ok(await page.evaluate('Tormays.boatHeight()') == 3.46 and await page.evaluate('Tormays.lowBridges().length') == 1, 'veneen korkeus palautuu taulukon arvoon 3,46 m')
        # 4) Turvan korkeudella Laukonsillan ali myös toiseen suuntaan
        await page.evaluate(AJA, [327565, 6822010, 0])
        for _ in range(60):
            st = await page.evaluate(PAIKKA)
            if st['jaa'] or st['n'] > 6822110:
                break
            await page.wait_for_timeout(500)
        ok(st['n'] > 6822110 and not st['jaa'], 'Turva ajaa Laukonsillan ali myös pohjoiseen')
        print('ERRS', errs[:6])
        ok(len(errs) == 0, 'ei sivuvirheitä')
        await ctx.close()

        # ---------- Näsijärvi: sama aineisto Mustalahden edustalla, ei taulukon rivejä, arvioitu kansi ei ole este ----------
        print('--- Näsijärvi: silta ilman taulukon riviä toimii kuten ennen')
        dE, dN = 327184 - 327790, 6823553 - 6822108   # Pyhäjärven lähtöpaikasta (E 327790, N 6822108) Näsijärven lähtöpaikkaan
        ctx = await b.new_context(viewport={'width': 1100, 'height': 760})
        errs, loki = [], []
        page = await ctx.new_page()
        page.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)[:300]))
        page.on('console', lambda m: loki.append(m.text) if ('Silta on este' in m.text or 'sillan kanteen' in m.text) else None)
        await page.route('**/jvaahtikari.github.io/**', lambda r: r.abort())
        await page.route('**/api/**', lambda r: r.abort())
        await page.goto(SIM + '?maisema=oma&alue=nasijarvi&veneet=ei'); await page.wait_for_timeout(1000)
        await page.evaluate(AINEISTO, [dE, dN])
        await page.evaluate('''() => { document.querySelector('#segScene button[data-v="own"]').click(); document.querySelector('#segEx button[data-v="free"]').click(); document.getElementById('startBtn').click(); }''')
        for _ in range(120):
            if await page.evaluate('__sim.mode') == 'run':
                break
            await page.wait_for_timeout(1000)
        ok(await page.evaluate('__sim.mode') == 'run', 'Näsijärvi: ajo käynnistyy keksityllä aineistolla')
        await page.wait_for_timeout(4000)
        st = await page.evaluate(PAIKKA)
        tark = await page.evaluate('__sim.vedenpintaTarkistus')
        ok(st['pohja'] is None and not st['jaa'] and tark is not None and tark['korkeusmalli'] == 95.5 and tark['ero'] == 0, 'Näsijärvi: ei pohjakosketusta, korkeusmalli 95,5 m vastaa asetusta')
        sillat = await page.evaluate('__sim.sillat()')
        for s in sillat:
            print('  silta', json.dumps(s, ensure_ascii=False))
        ok(len(sillat) == 3 and all(s['lahde'] == 'arvio' and s['alikulku'] == 4 and s['este'] is False for s in sillat), 'Näsijärvi: kolme siltaa, kaikilla arvioitu kansi 4 m (alaraja kuten ennen), eikä yksikään ole este')
        ok(await page.evaluate('Tormays.useEstimates()') is False and await page.evaluate('Tormays.lowBridges().length') == 0 and await page.evaluate('Tormays.boatHeight()') == 5.24, 'Näsijärvi: arvioitu kansi ei ole este Repalle (5,24 m)')
        # Näsijärvellä silloilla ei ole taulukon riviä eikä siis kulkuaukkoa: pilarit ovat 25 m:n välein koko matkalla (yksi kohdassa E 327816), joten ajolinja on pilarien puolivälissä
        await page.evaluate(AJA, [327803 + dE, 6822180 + dN, 0])
        for _ in range(120):
            st = await page.evaluate(PAIKKA)
            if st['jaa'] or st['n'] > 6822265 + dN:   # 20 m sillan linjan ohi: perä on kannen alta pois
                break
            await page.wait_for_timeout(250)
        ok(st['n'] > 6822265 + dN and st['osumia'] == 0 and st['osuma'] is None, 'Näsijärvi: Repa ajaa arvioidun sillan ali kuten ennen (N %.0f, sillan linja %d)' % (st['n'], 6822245 + dN))
        ok(not loki, 'Näsijärvi: yhtään siltaa ei kirjattu esteeksi')
        print('ERRS', errs[:6])
        ok(len(errs) == 0, 'Näsijärvi: ei sivuvirheitä')
        await b.close()
    print('VIRHEITÄ %d' % len(virheet) if virheet else 'siltojen alikulku selaimessa: kaikki läpi')
    sys.exit(1 if virheet else 0)

asyncio.run(main())
