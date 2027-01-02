"""Ajon lopetus heti alussa: purkunäkymä avautuu ilman sivuvirhettä, vaikka tallenteessa on alle kolme näytettä.

Vika (havaittu 2.1.2027): renderDebriefMap oletti analyysin kentät (groundings, turns, maxDev) olemassa oleviksi, mutta
H.analyze palauttaa alle kolmen näytteen tallenteesta vain { ok: false }. Purku kaatui ja sivulle jäi virhe.

Ajo: palvele hakemisto lahdekoodi (python3 -m http.server 8154 --bind 127.0.0.1) ja aja  python3 loppu_alussa_pw.py
"""
import asyncio, os, sys
from playwright.async_api import async_playwright

SIM = os.environ.get('SIM_URL', 'http://127.0.0.1:8154/simulaattori.html')
virheet = []


def ok(c, t):
    print(('ok    ' if c else 'VIRHE ') + t)
    if not c:
        virheet.append(t)


async def koe(b, alue, viive_ms):
    errs = []
    ctx = await b.new_context(viewport={'width': 1100, 'height': 760})
    page = await ctx.new_page()
    page.on('pageerror', lambda e: errs.append(str(e)[:300]))
    await page.route('**/jvaahtikari.github.io/**', lambda r: r.abort())
    await page.route('**/api/**', lambda r: r.abort())
    await page.goto(SIM + '?alue=' + alue)
    await page.wait_for_timeout(1500)
    await page.evaluate('''() => { document.querySelector('#segScene button[data-v="own"]').click(); document.querySelector('#segEx button[data-v="free"]').click(); document.getElementById('startBtn').click(); }''')
    for _ in range(240):
        if await page.evaluate("window.__sim && __sim.mode === 'run'"):
            break
        await page.wait_for_timeout(50)
    ok(await page.evaluate("__sim.mode === 'run'"), alue + ': vapaa ajo käynnistyi')
    await page.wait_for_timeout(viive_ms)
    n = await page.evaluate("__sim.rec ? __sim.rec.t.length : -1")
    await page.evaluate("document.getElementById('mAbort').click()")
    await page.wait_for_timeout(800)
    ok(await page.evaluate("__sim.mode === 'debrief' && !document.getElementById('debrief').hidden"),
       '%s: purku avautui, kun ajo lopetettiin %d ms:n kohdalla (näytteitä %d)' % (alue, viive_ms, n))
    ok(not errs, '%s: ei sivuvirheitä (%s)' % (alue, '; '.join(errs)[:200]))
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        await koe(b, 'nasijarvi', 0)
        await koe(b, 'nasijarvi', 3000)
        await koe(b, 'pyhajarvi', 0)
        await b.close()
    print('\nVIRHEITÄ %d' % len(virheet) if virheet else '\nKaikki kohdat läpi')
    sys.exit(1 if virheet else 0)

asyncio.run(main())
