"""Sumun välitys miehistön laitteiden välillä (paikallinen BroadcastChannel, kolme ikkunaa samassa selaimessa)."""
import asyncio, json, sys
from playwright.async_api import async_playwright
URL = 'http://127.0.0.1:8154/simulaattori.html?maisema=oma'
async def uusi(ctx, errs, nimi):
    page = await ctx.new_page()
    page.on('pageerror', lambda e: errs.append(nimi + ' PAGEERR ' + str(e)[:300]))
    await page.route('**/jvaahtikari.github.io/**', lambda r: r.abort()); await page.route('**/api/**', lambda r: r.abort())
    await page.goto(URL); await page.wait_for_timeout(1200)
    return page
async def odota_ajoa(page, s=90):
    for _ in range(s):
        if await page.evaluate('__sim.mode') == 'run': return True
        await page.wait_for_timeout(1000)
    return False
FOG = '({ km: __sim.fogKm, lbl: document.getElementById("mVis").textContent, view: __sim.view ? __sim.view.fogKm && __sim.view.fogKm() : null, mode: __sim.mode, role: __sim.crew.role })'
async def main():
    virheet = []
    def ok(c, t):
        print(('ok    ' if c else 'VIRHE ') + t)
        if not c: virheet.append(t)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport={'width': 1100, 'height': 760})
        errs = []
        helm = await uusi(ctx, errs, 'helm')
        await helm.evaluate('''() => { document.querySelector('#segScene button[data-v="own"]').click(); document.querySelector('#segEx button[data-v="free"]').click(); document.querySelector('#segCrew button[data-v="helm"]').click(); }''')
        await helm.wait_for_timeout(800)
        code = await helm.evaluate('document.getElementById("crewCode").textContent')
        print('koodi', code)
        nav = await uusi(ctx, errs, 'nav')
        await nav.evaluate('''(c) => { document.querySelector('#segCrew button[data-v="nav"]').click(); document.getElementById('crewIn').value = c; document.getElementById('crewJoin').click(); }''', code)
        await nav.wait_for_timeout(1500)
        # ruorimies valitsee sumun 1 km ennen ajon alkua (valikon nappi kiertää arvoja 0, 20, 10, 5, 2, 1)
        await helm.evaluate('''() => { for (var i = 0; i < 5; i++) document.getElementById('mVis').click(); }''')
        h0 = await helm.evaluate(FOG); print('helm ennen ajoa', h0)
        ok(h0['km'] == 1, 'ruorimiehen näkyvyys 1 km ennen ajoa')
        await helm.evaluate('document.getElementById("startBtn").click()')
        ok(await odota_ajoa(helm), 'ruorimiehen ajo käynnistyy')
        ok(await odota_ajoa(nav), 'navigoijan ajo käynnistyy ruorimiehen tiedoilla')
        await nav.wait_for_timeout(1500)
        n1 = await nav.evaluate(FOG); print('nav ajon alussa', n1)
        ok(n1['km'] == 1 and '1 km' in n1['lbl'], 'navigoija saa ajon alussa ruorimiehen näkyvyyden 1 km')
        # ruorimies muuttaa kesken ajon: 1 -> 0,5 km
        await helm.evaluate('document.getElementById("mVis").click()'); await nav.wait_for_timeout(1200)
        h2, n2 = await helm.evaluate(FOG), await nav.evaluate(FOG); print('muutos ruorimieheltä', h2, n2)
        ok(h2['km'] == 0.5 and n2['km'] == 0.5, 'ruorimiehen muutos 0,5 km välittyy navigoijalle')
        # navigoija muuttaa: 0,5 -> 0,2 km, ruorimies saa sen ja se pysyy
        await nav.evaluate('document.getElementById("mVis").click()'); await nav.wait_for_timeout(2500)
        h3, n3 = await helm.evaluate(FOG), await nav.evaluate(FOG); print('muutos navigoijalta', h3, n3)
        ok(h3['km'] == 0.2 and n3['km'] == 0.2, 'navigoijan muutos 0,2 km välittyy ruorimiehelle ja pysyy voimassa')
        # kouluttaja liittyy kesken ajon ja saa saman näkyvyyden
        koul = await uusi(ctx, errs, 'koul')
        await koul.evaluate('''(c) => { document.querySelector('#segCrew button[data-v="koul"]').click(); document.getElementById('crewIn').value = c; document.getElementById('crewJoin').click(); }''', code)
        ok(await odota_ajoa(koul), 'kouluttajan ajo käynnistyy kesken ajon')
        await koul.wait_for_timeout(1500)
        k1 = await koul.evaluate(FOG); print('kouluttaja liittyessään', k1)
        ok(k1['km'] == 0.2, 'kesken ajon liittyvä kouluttaja saa voimassa olevan näkyvyyden 0,2 km')
        # kouluttaja selkeyttää sään: 0,2 -> selkeä (0)
        await koul.evaluate('document.getElementById("mVis").click()'); await koul.wait_for_timeout(2500)
        h4, n4, k4 = await helm.evaluate(FOG), await nav.evaluate(FOG), await koul.evaluate(FOG); print('muutos kouluttajalta', h4, n4, k4)
        ok(h4['km'] == 0 and n4['km'] == 0 and k4['km'] == 0, 'kouluttajan muutos (selkeä) välittyy ruorimiehelle ja navigoijalle')
        # loki: näkyvyyden muutokset kirjautuvat ruorimiehen lokiin kerran kukin
        loki = await helm.evaluate('__sim.S.cmdLog.filter(function (e) { return e.kind === "nakyvyys" || e.k === "nakyvyys" || e.t === "nakyvyys" || JSON.stringify(e).indexOf("nakyvyys") >= 0; }).length')
        print('lokissa näkyvyysrivejä', loki)
        ok(loki == 3, 'ajon aikaiset kolme muutosta on kirjattu ruorimiehen lokiin kerran kukin (saatiin %s)' % loki)
        # asetukset: navigoijan tallennettu oma arvo on hänen oma valintansa (0,2), ei ruorimieheltä tullut
        pn = await nav.evaluate('JSON.parse(localStorage.getItem("sim.asetukset") || "{}").googleSumu')
        print('asetuksissa (sama selainprofiili)', pn)
        print('ERRS', errs[:6])
        ok(len(errs) == 0, 'ei sivuvirheitä')
        await b.close()
    print('VIRHEITÄ %d' % len(virheet) if virheet else 'sumun välitys: kaikki läpi')
    sys.exit(1 if virheet else 0)
asyncio.run(main())
