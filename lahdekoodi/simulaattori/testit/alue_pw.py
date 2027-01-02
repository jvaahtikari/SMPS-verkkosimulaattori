"""Alueen valinta (Näsijärvi tai Pyhäjärvi) selaimessa: aloitusnäyttö, valinnan säilyminen, vapaa ajo kummallakin alueella, aineiston osoitteet ja miehistötila.

Ajo: palvele hakemisto lahdekoodi (python3 -m http.server 8154 --bind 127.0.0.1) ja aja  python3 alue_pw.py
Osoitteen voi vaihtaa ympäristömuuttujalla SIM_URL (esimerkiksi koottu index.html repon juuresta). Aineistopakettia ei tarvita: pyynnöt osoitteeseen
jvaahtikari.github.io keskeytetään ja niiden osoitteet kirjataan, joten testi näkee, minkä alueen pakettia sivu yrittää lukea.
Miehistötila käyttää paikallista BroadcastChannel-yhteyttä saman selaimen ikkunoiden välillä. Ikkunoilla on yhteinen muisti, joten eri alue annetaan
navigoijalle ja kouluttajalle osoiteparametrilla alue, joka ohittaa muistin."""
import asyncio, os, sys
from playwright.async_api import async_playwright

SIM = os.environ.get('SIM_URL', 'http://127.0.0.1:8154/simulaattori.html')
PAKETTI = 'https://jvaahtikari.github.io/reittikartta-aineisto/'
virheet = []


def ok(c, t):
    print(('ok    ' if c else 'VIRHE ') + t)
    if not c:
        virheet.append(t)


def osoite(**par):
    q = '&'.join('%s=%s' % (k, v) for k, v in par.items())
    return SIM + ('?' + q if q else '')


async def uusi(ctx, errs, nimi, url):
    page = await ctx.new_page()
    page.pyynnot = []
    page.on('pageerror', lambda e: errs.append(nimi + ' PAGEERR ' + str(e)[:300]))

    async def keskeyta(route):
        page.pyynnot.append(route.request.url.split('?')[0])
        await route.abort()
    await page.route('**/jvaahtikari.github.io/**', keskeyta)
    await page.route('**/api/**', lambda r: r.abort())
    await page.goto(url)
    await page.wait_for_timeout(1200)
    return page


async def ev(page, js, oletus=None):
    """Arvo sivulta. Sivun uudelleenlatauksen aikana kysely voi epäonnistua, jolloin palautetaan oletus."""
    try:
        return await page.evaluate(js)
    except Exception:
        return oletus


async def odota(page, js, arvo, s=30):
    for _ in range(s * 4):
        if await ev(page, js) == arvo:
            return True
        await page.wait_for_timeout(250)
    return False


async def odota_ajoa(page, s=100):
    return await odota(page, '__sim.mode', 'run', s)


TILA = '''JSON.parse(JSON.stringify({ alue: __sim.alue.id, vene: __sim.vene.id, muisti: localStorage.getItem('sim.alue'), ala: document.getElementById('subText').textContent,
  ohje: document.getElementById('areaHint').textContent, napit: Array.from(document.querySelectorAll('#segArea button')).map(function (b) { return [b.getAttribute('data-v'), b.classList.contains('on')]; }),
  h1: !document.querySelector('#segEx button[data-v="h1"]').hidden, ex: __sim.ex, vapaa: document.getElementById('freeSmall').textContent, info: document.getElementById('exInfo').textContent,
  vesi: Paikka.LAKE_Z, base: Aineisto.getBase(), vec: Aineisto.FILES.vec, g3: Google3D.SETTINGS.waterN2000M, korkeus: Tormays.boatHeight(), arvio: Tormays.useEstimates() }))'''
AJO = '''JSON.parse(JSON.stringify({ alue: __sim.alue.id, o: __sim.origin, x: __sim.S.x, y: __sim.S.y, hdg: __sim.S.hdg, nimi: document.getElementById('exName').textContent,
  ll: Paikka.worldToLonLat(__sim.S.x, __sim.S.y), rooli: __sim.crew.role, koodi: __sim.crew.code, sillat: __sim.sillat().length, tarkistus: __sim.vedenpintaTarkistus }))'''


# Käytössä olevan veneen luvut moduuleista ja veneestä riippuvat tekstit
VENE = '''JSON.parse(JSON.stringify({ massa: Liike.SETTINGS.massKg, syvays: Liike.SETTINGS.draftM, kasky: Liike.SETTINGS.orderMaxKn, pohja: Pohja.HALF_LEN, aallot: Aallot.HULL.massKg,
  runko: (function () { var a = 1e9, b = -1e9; Tormays.hullPolygon().forEach(function (q) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); }); return b - a; })(),
  istuimet: Array.from(document.querySelectorAll('#segEye button small')).map(function (x) { return x.textContent; }), vapaa: document.getElementById('bFree').title }))'''
# Näkyvä vene ja silmäpiste ajossa
MALLI = '''JSON.parse(JSON.stringify({ virhe: __view.boatModel().error, puuttuu: __view.boatModel().mitat ? __view.boatModel().mitat.puuttuu : null, rooli: __view.eyeRole(),
  eye: [__view.settings.eyeX, __view.settings.eyeY, __view.settings.eyeStandZ, __view.settings.eyeSitZ], pivot: __view.settings.pivotX, wl: __view.settings.waterlineZ, kamera: __view.camera.position.toArray(),
  nimi: (__view.rig.children.filter(function (c) { return /^Pv/.test(c.name); })[0] || {}).name, repa: __view.rig.children.some(function (c) { return c.name === 'Pv417_Repa' || /runko/i.test(c.name); }), heittimet: __view.veneenHeittimet() }))'''


def paketin_pyynnot(page, alku):
    """Palauttaa (oikeat, väärät): pyynnöt, jotka alkavat annetulla osoitteella, ja muut aineistopyynnöt."""
    omat = [u for u in page.pyynnot if u.startswith(PAKETTI)]
    if alku == PAKETTI:   # Näsijärvi: paketin juuri, ei alihakemistoa
        oikeat = [u for u in omat if '/' not in u[len(PAKETTI):]]
    else:
        oikeat = [u for u in omat if u.startswith(alku)]
    return oikeat, [u for u in omat if u not in oikeat]


async def yksin(b):
    print('--- yksin: aloitusnäyttö, valinnan säilyminen ja vapaa ajo kummallakin alueella')
    ctx = await b.new_context(viewport={'width': 1100, 'height': 760})
    errs = []
    p = await uusi(ctx, errs, 'yksin', osoite(maisema='oma'))
    t = await ev(p, TILA)
    ok(t['napit'] == [['nasijarvi', True], ['pyhajarvi', False]], 'aloitusnäytöllä on aluevalinta, oletus Näsijärvi')
    ok(t['alue'] == 'nasijarvi' and t['muisti'] is None and 'Pv417 Repa Näsijärvellä.' in t['ala'], 'oletusalue Näsijärvi ilman tallennettua valintaa: ' + t['ala'][:40])
    ok('Muroleen kanavalle asti' in t['ohje'] and 'Ratinan suvannosta Lempäälän kanavalle' in t['ohje'], 'ohje kertoo alueiden kattavuuden (Murole ja Lempäälän kanava)')
    ok(t['h1'] and t['ex'] == 'h1' and t['vapaa'] == 'Mustalahdesta, ei reittiä', 'Näsijärvellä demoreitti on valittuna ja vapaa ajo lähtee Mustalahdesta')
    ok(t['vesi'] == 95.5 and t['base'] == PAKETTI and t['vec'] == 'nasijarvi.pmtiles' and t['g3'] == 95.5 and t['arvio'] is False, 'Näsijärvi: vedenpinta 95,5, paketti juuressa, nasijarvi.pmtiles')
    v = await ev(p, VENE)
    ok(t['vene'] == 'repa' and t['korkeus'] == 5.24 and v['massa'] == 15500 and v['syvays'] == 1.1 and v['kasky'] == 35 and abs(v['runko'] - 13.52) < 0.01 and v['pohja'] == 6.5 and v['aallot'] == 15500 and v['istuimet'] == ['vasen istuin', 'oikea istuin'] and v['vapaa'].startswith('Jetit vapaalle'),
       'Näsijärvi: vene Repa, ja liikemalli, törmäysrunko, pohjakosketus, aallokon vaste ja tekstit ovat Repan kuten ennen')
    # vapaa ajo Näsijärvellä
    await p.evaluate('''() => { document.querySelector('#segScene button[data-v="own"]').click(); document.querySelector('#segEx button[data-v="free"]').click(); document.getElementById('startBtn').click(); }''')
    ok(await odota_ajoa(p), 'Näsijärvi: vapaa ajo käynnistyy')
    a = await ev(p, AJO)
    ok(a['o'] == {'e': 327184, 'n': 6823553} and abs(a['hdg'] - 350) < 1 and a['nimi'] == 'Vapaa ajo, Mustalahti', 'Näsijärvi: lähtö Mustalahdesta ennallaan (origo %s, suunta %.0f)' % (a['o'], a['hdg']))
    ok(await odota(p, '__view.boatModel().loaded', True, 30), 'Näsijärvi: Repan GLB-malli latautuu (%s)' % await ev(p, '__view.boatModel().url'))
    m = await ev(p, MALLI)
    ok(m is not None and m['nimi'] == 'Pv417_Repa' and m['rooli'] == 'nav' and m['eye'] == [6.1, -0.75, 3.5, 3.45] and m['pivot'] == 5 and m['wl'] == 0.78 and m['heittimet'] is None and m['puuttuu'] is None,
       'Näsijärvi: näkyvä vene on Pv417_Repa ja silmäpiste navigoijan paikka kuten ennen (x 6,1, y -0,75, seisten 3,50 ja istuen 3,45 m)')
    await p.evaluate('() => document.getElementById("mEye").click()'); await p.wait_for_timeout(300)
    m2 = await ev(p, MALLI)
    ok(m2['rooli'] == 'helm' and m2['eye'][:2] == [6.1, 0.75] and [round(x, 6) for x in m2['kamera']] == [1.1, 2.72, 0.75], 'Näsijärvi: ruorimiehen silmäpiste oikealla kuten ennen (kamera %s)' % [round(x, 3) for x in m2['kamera']])
    await p.evaluate('() => document.getElementById("mEye").click()')
    await p.evaluate('() => { Liike.setFree(__sim.S, true); }'); await p.wait_for_timeout(1500)
    ok(await ev(p, 'document.getElementById("ordSpd").textContent') == 'Jetit vapaalla', 'Näsijärvi: käskyrivin teksti monikossa kuten ennen: Jetit vapaalla')
    oikeat, vaarat = paketin_pyynnot(p, PAKETTI)
    ok(len(oikeat) > 0 and not vaarat and any(u.endswith('/nasijarvi.pmtiles') for u in oikeat), 'Näsijärvi: aineistopyynnöt paketin juureen (%d kpl, tiedostot %s)' % (len(oikeat), sorted(set(u.rsplit('/', 1)[1] for u in oikeat))))
    # vaihto Pyhäjärvelle aloitusnäytöltä: sivu latautuu uudelleen ja valinta säilyy
    await p.goto(osoite(maisema='oma')); await p.wait_for_timeout(800)
    await p.evaluate('''() => document.querySelector('#segArea button[data-v="pyhajarvi"]').click()''')
    ok(await odota(p, '__sim.alue.id', 'pyhajarvi'), 'valinta Pyhäjärvi lataa sivun uudelleen Pyhäjärven alueelle')
    await p.wait_for_timeout(800)
    t = await ev(p, TILA)
    ok(t['muisti'] == 'pyhajarvi' and t['napit'] == [['nasijarvi', False], ['pyhajarvi', True]], 'valinta on muistissa (sim.alue) ja näkyy aluevalinnassa')
    await p.reload(); await p.wait_for_timeout(1000)
    t = await ev(p, TILA)
    ok(t['alue'] == 'pyhajarvi' and t['napit'][1][1], 'valinta säilyy sivun uudelleenlatauksen yli')
    ok('Pv135 Turva Pyhäjärvellä.' in t['ala'] and t['vene'] == 'turva' and 'Kunnes sen malli' not in t['ohje'], 'Pyhäjärvi: alaotsikko ja vene Pv135 Turva (ohjeessa ei enää varaveneen mainintaa)')
    ok(t['h1'] is False and t['ex'] == 'free' and t['vapaa'] == 'Ratinan suvannosta, ei reittiä' and 'Ratinan suvannosta' in t['info'] and 'ei ole demoreittiä' in t['ohje'], 'Pyhäjärvi: demoreittiä ei tarjota, valittuna vapaa ajo Ratinan suvannosta')
    ok(t['vesi'] == 77.2 and t['base'] == PAKETTI + 'pyhajarvi/' and t['vec'] == 'pyhajarvi.pmtiles' and t['g3'] == 77.2 and t['arvio'] is True and t['korkeus'] == 3.46, 'Pyhäjärvi: vedenpinta 77,2, paketti pyhajarvi/, pyhajarvi.pmtiles, veneen korkeus 3,46 m (Turva, masto ylhäällä)')
    v = await ev(p, VENE)
    ok(v['massa'] == 3300 and v['syvays'] == 0.45 and v['kasky'] == 32 and abs(v['runko'] - 7.98) < 0.03 and v['pohja'] == 3.9 and v['aallot'] == 3300 and v['istuimet'] == ['oikea satulaistuin', 'vasen satulaistuin, ohjauspyörä'] and v['vapaa'].startswith('Jetti vapaalle'),
       'Pyhäjärvi: liikemalli, törmäysrunko, pohjakosketus, aallokon vaste ja tekstit ovat Turvan (massa %s kg, syväys %s m, runko %.2f m)' % (v['massa'], v['syvays'], v['runko']))
    p.pyynnot.clear()
    await p.evaluate('''() => { document.querySelector('#segScene button[data-v="own"]').click(); document.getElementById('startBtn').click(); }''')
    ok(await odota_ajoa(p), 'Pyhäjärvi: vapaa ajo käynnistyy')
    await p.wait_for_timeout(1500)
    a = await ev(p, AJO)
    ok(abs(a['ll']['lon'] - 23.764682) < 1e-4 and abs(a['ll']['lat'] - 61.494183) < 1e-4 and abs(a['hdg'] - 262) < 1.5 and a['nimi'] == 'Vapaa ajo, Ratinan suvanto', 'Pyhäjärvi: lähtö Ratinan suvannon itäosasta (%.4f E, %.4f N, suunta %.0f)' % (a['ll']['lon'], a['ll']['lat'], a['hdg']))
    # Turvan malli latautuu ja silmäpisteet mitataan mallista: ruorimies vasemmalla etuistuimella, navigoija oikealla
    ok(await odota(p, '__view.boatModel().loaded', True, 30), 'Pyhäjärvi: Turvan GLB-malli latautuu (%s)' % await ev(p, '__view.boatModel().url'))
    m = await ev(p, MALLI)
    ok(m is not None and m['virhe'] is None and m['puuttuu'] == [] and m['nimi'] == 'Pv135_Turva' and not m['repa'], 'näkyvä vene on Pv135_Turva, eikä Repan mallia tai runkoa ole näkymässä')
    ok(m['rooli'] == 'nav' and abs(m['eye'][0] - 3.546) < 0.02 and abs(m['eye'][1] - 0.389) < 0.02 and abs(m['eye'][2] - 2.322) < 0.02 and m['pivot'] == 3.0 and m['wl'] == 0.45, 'oletussilmäpiste on navigoijan paikka oikealla etuistuimella (x %.2f, y %.2f, seisten %.2f m köliviivasta)' % (m['eye'][0], m['eye'][1], m['eye'][2]))
    await p.evaluate('() => document.getElementById("mEye").click()'); await p.wait_for_timeout(300)
    m2 = await ev(p, MALLI)
    ok(m2['rooli'] == 'helm' and abs(m2['eye'][1] + 0.389) < 0.02 and abs(m2['kamera'][2] + 0.389) < 0.02 and abs(m2['kamera'][1] - (2.322 - 0.45)) < 0.02, 'valikon silmäpisteen vaihto siirtää kameran ruorimiehen paikalle vasemmalle (y %.2f, silmä %.2f m vedestä)' % (m2['eye'][1], m2['kamera'][1]))
    await p.evaluate('() => document.getElementById("mSeat").click()'); await p.wait_for_timeout(300)
    m3 = await ev(p, MALLI)
    ok(abs(m3['kamera'][1] - (2.111 - 0.45)) < 0.02, 'Istuen: silmä %.2f m vedestä (istuintyynyn yläpinta + 0,74 m)' % m3['kamera'][1])
    await p.evaluate('() => { document.getElementById("mSeat").click(); document.getElementById("mEye").click(); }')
    ok(m['heittimet'] is not None and m['heittimet']['helm']['z'] < 0 and m['heittimet']['nav']['z'] > 0 and abs(m['heittimet']['helm']['y'] - (2.887 - 0.45)) < 0.03, 'valonheittimet ovat mallin hakuvalojen kohdalla targakaaressa: ruorimiehen vasemmalla, navigoijan oikealla')
    await p.evaluate('() => { Liike.setFree(__sim.S, true); }'); await p.wait_for_timeout(1500)
    ok(await ev(p, 'document.getElementById("ordSpd").textContent') == 'Jetti vapaalla', 'käskyrivin teksti yksikössä: Jetti vapaalla')
    await p.evaluate('() => { Liike.setFree(__sim.S, false); }')
    ok(a['tarkistus'] is not None and a['tarkistus']['asetus'] == 77.2, 'vedenpinnan tarkistus ajettiin (korkeusmalli %s, ei aineistoa tässä testissä)' % a['tarkistus']['korkeusmalli'])
    oikeat, vaarat = paketin_pyynnot(p, PAKETTI + 'pyhajarvi/')
    tiedostot = sorted(set(u.rsplit('/', 1)[1] for u in oikeat))
    print('Pyhäjärven pyynnöt:', tiedostot)
    ok(len(oikeat) > 0 and not vaarat, 'Pyhäjärvi: kaikki aineistopyynnöt osoitteeseen pyhajarvi/ (%d kpl, muualle %d)' % (len(oikeat), len(vaarat)))
    ok('pyhajarvi.pmtiles' in tiedostot and 'maasto.pmtiles' in tiedostot and 'nasijarvi.pmtiles' not in tiedostot, 'Pyhäjärvi: vektoriruudut tiedostosta pyhajarvi.pmtiles ja korkeusmalli tiedostosta maasto.pmtiles')
    await p.screenshot(path='/tmp/alue_pyhajarvi_ajo.png')
    # osoiteparametri ohittaa muistin, ja aloitusnäytön valinta korvaa parametrin
    await p.goto(osoite(maisema='oma', alue='nasijarvi')); await p.wait_for_timeout(800)
    t = await ev(p, TILA)
    ok(t['alue'] == 'nasijarvi' and t['muisti'] == 'pyhajarvi', 'osoiteparametri alue=nasijarvi ohittaa muistin')
    await p.evaluate('''() => document.querySelector('#segArea button[data-v="pyhajarvi"]').click()''')
    ok(await odota(p, '__sim.alue.id', 'pyhajarvi') and 'alue=pyhajarvi' in p.url, 'valinta korvaa osoitteen parametrin: ' + p.url.split('/')[-1])
    await p.evaluate('''() => document.querySelector('#segArea button[data-v="nasijarvi"]').click()''')
    ok(await odota(p, '__sim.alue.id', 'nasijarvi') and await odota(p, 'localStorage.getItem("sim.alue")', 'nasijarvi', 5), 'paluu Näsijärvelle tallentuu muistiin')
    print('ERRS', errs[:6])
    ok(len(errs) == 0, 'yksin: ei sivuvirheitä')
    await ctx.close()


async def liity(page, rooli, koodi):
    await page.evaluate('''(a) => { document.querySelector('#segCrew button[data-v="' + a[0] + '"]').click(); document.getElementById('crewIn').value = a[1]; document.getElementById('crewJoin').click(); }''', [rooli, koodi])


async def miehisto(b):
    print('--- miehistö: ruorimiehen alue kulkee navigoijalle ja kouluttajalle')
    ctx = await b.new_context(viewport={'width': 1100, 'height': 760})
    errs = []
    helm = await uusi(ctx, errs, 'helm', osoite(maisema='oma', alue='pyhajarvi'))
    await helm.evaluate('''() => { document.querySelector('#segScene button[data-v="own"]').click(); document.querySelector('#segCrew button[data-v="helm"]').click(); }''')
    await helm.wait_for_timeout(800)
    koodi = await ev(helm, 'document.getElementById("crewCode").textContent')
    ok(await ev(helm, '__sim.alue.id') == 'pyhajarvi' and len(koodi or '') == 4, 'ruorimies Pyhäjärvellä, istuntokoodi ' + str(koodi))
    nav = await uusi(ctx, errs, 'nav', osoite(maisema='oma', alue='nasijarvi'))
    ok(await ev(nav, '__sim.alue.id') == 'nasijarvi', 'navigoijan laitteessa on aluksi Näsijärvi')
    await liity(nav, 'nav', koodi)
    ok(await odota(nav, '__sim.alue.id', 'pyhajarvi', 20), 'navigoijan laite vaihtaa alueen ruorimiehen alueeksi (sivu latautuu uudelleen)')
    ok(await odota(nav, '__sim.crew.role + "/" + __sim.crew.code + "/" + __sim.crew.conn', 'nav/%s/yhdistetty' % koodi, 15), 'navigoija palaa samaan istuntoon itse alueen vaihdon jälkeen')
    ok('alue=pyhajarvi' in nav.url, 'navigoijan osoitteen parametri vaihtui: ' + nav.url.split('/')[-1])
    nav.pyynnot.clear()
    await helm.evaluate('document.getElementById("startBtn").click()')
    ok(await odota_ajoa(helm), 'ruorimiehen ajo käynnistyy')
    ok(await odota_ajoa(nav), 'navigoijan ajo käynnistyy ruorimiehen tiedoilla')
    await nav.wait_for_timeout(1500)
    h, n = await ev(helm, AJO), await ev(nav, AJO)
    ok(h['alue'] == 'pyhajarvi' and n['alue'] == 'pyhajarvi' and h['o'] == n['o'], 'ruorimies ja navigoija ovat samalla alueella ja samassa origossa (%s, %s)' % (h['alue'], n['alue']))
    ok(abs(n['ll']['lat'] - 61.494183) < 2e-4 and abs(n['ll']['lon'] - 23.764682) < 2e-4, 'navigoijan alus on Ratinan suvannon lähtöpaikassa (%.4f N)' % n['ll']['lat'])
    hv, nv = await ev(helm, '[__sim.vene.id, __view.eyeRole()]'), await ev(nav, '[__sim.vene.id, __view.eyeRole()]')
    ok(hv == ['turva', 'helm'] and nv == ['turva', 'nav'], 'miehistötila Turvalla: ruorimies katsoo ruorimiehen istuimelta ja navigoija navigoijan istuimelta (%s, %s)' % (hv, nv))
    oikeat, vaarat = paketin_pyynnot(nav, PAKETTI + 'pyhajarvi/')
    ok(len(oikeat) > 0 and not vaarat, 'navigoijan aineistopyynnöt osoitteeseen pyhajarvi/ (%d kpl, muualle %d)' % (len(oikeat), len(vaarat)))
    # kouluttaja liittyy kesken ajon toiselta alueelta
    koul = await uusi(ctx, errs, 'koul', osoite(maisema='oma', alue='nasijarvi'))
    await liity(koul, 'koul', koodi)
    ok(await odota(koul, '__sim.alue.id', 'pyhajarvi', 20), 'kesken ajon liittyvän kouluttajan laite vaihtaa alueen')
    ok(await odota_ajoa(koul), 'kouluttajan ajo käynnistyy kesken ajon samalla alueella')
    k = await ev(koul, AJO)
    ok(k is not None and k['alue'] == 'pyhajarvi' and k['rooli'] == 'koul' and k['koodi'] == koodi, 'kouluttaja on samalla alueella ja samassa istunnossa')
    print('ERRS', errs[:6])
    ok(len(errs) == 0, 'miehistö: ei sivuvirheitä')
    await ctx.close()

    print('--- miehistö: ruorimies vaihtaa alueen aloitusnäytöllä, kun navigoija on jo liittynyt')
    ctx = await b.new_context(viewport={'width': 1100, 'height': 760})
    errs = []
    helm = await uusi(ctx, errs, 'helm', osoite(maisema='oma'))
    await helm.evaluate('''() => { document.querySelector('#segScene button[data-v="own"]').click(); document.querySelector('#segCrew button[data-v="helm"]').click(); }''')
    await helm.wait_for_timeout(800)
    koodi = await ev(helm, 'document.getElementById("crewCode").textContent')
    nav = await uusi(ctx, errs, 'nav', osoite(maisema='oma'))
    await liity(nav, 'nav', koodi)
    ok(await odota(nav, '__sim.crew.conn', 'yhdistetty', 10) and await ev(nav, '__sim.alue.id') == 'nasijarvi', 'navigoija liittyi Näsijärven istuntoon ' + str(koodi))
    await nav.wait_for_timeout(1500)
    await helm.evaluate('''() => document.querySelector('#segArea button[data-v="pyhajarvi"]').click()''')
    ok(await odota(helm, '__sim.alue.id', 'pyhajarvi', 20), 'ruorimies vaihtaa alueen Pyhäjärveksi')
    ok(await odota(helm, '__sim.crew.role + "/" + __sim.crew.code', 'helm/%s' % koodi, 10), 'ruorimiehen rooli ja istuntokoodi säilyvät alueen vaihdossa')
    ok(await odota(nav, '__sim.alue.id', 'pyhajarvi', 25), 'navigoijan laite seuraa ruorimiehen uutta aluetta')
    ok(await odota(nav, '__sim.crew.role + "/" + __sim.crew.code + "/" + __sim.crew.conn', 'nav/%s/yhdistetty' % koodi, 15), 'navigoija on edelleen samassa istunnossa')
    await helm.wait_for_timeout(2500)
    await helm.evaluate('document.getElementById("startBtn").click()')
    ok(await odota_ajoa(helm) and await odota_ajoa(nav), 'ajo käynnistyy molemmilla')
    h, n = await ev(helm, AJO), await ev(nav, AJO)
    ok(h['alue'] == 'pyhajarvi' and n['alue'] == 'pyhajarvi' and h['nimi'] == 'Vapaa ajo, Ratinan suvanto' and n['nimi'] == 'Vapaa ajo, Ratinan suvanto', 'molemmat ajavat Pyhäjärvellä (Vapaa ajo, Ratinan suvanto)')
    await helm.evaluate('localStorage.removeItem("sim.alue")')
    print('ERRS', errs[:6])
    ok(len(errs) == 0, 'miehistö, ruorimiehen vaihto: ei sivuvirheitä')
    await ctx.close()


async def tyhjat_listat(b):
    print('--- Pyhäjärven paketti, jossa maamerkit.json ja veneet.json ovat tyhjiä listoja, ja osuma sillan kanteen')
    ctx = await b.new_context(viewport={'width': 1100, 'height': 760})
    errs = []
    page = await ctx.new_page()
    page.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)[:300]))
    haettu = []

    async def paketti(route):
        u = route.request.url.split('?')[0]
        haettu.append(u)
        nimi = u.rsplit('/', 1)[1]
        if '/pyhajarvi/' in u and nimi == 'aineisto.json':
            await route.fulfill(status=200, content_type='application/json', body='{"lahdemerkinta_yhteensa": "Testipaketti.", "tiedostot": [{"nimi": "veneet.json"}, {"nimi": "maamerkit.json"}]}')
        elif '/pyhajarvi/' in u and nimi in ('maamerkit.json', 'veneet.json'):
            await route.fulfill(status=200, content_type='application/json', body='[]')
        else:
            await route.abort()
    await page.route('**/jvaahtikari.github.io/**', paketti)
    await page.route('**/api/**', lambda r: r.abort())
    await page.goto(osoite(maisema='oma', alue='pyhajarvi')); await page.wait_for_timeout(1200)
    await page.evaluate('''() => { document.querySelector('#segScene button[data-v="own"]').click(); document.getElementById('startBtn').click(); }''')
    ok(await odota_ajoa(page), 'ajo käynnistyy, kun maamerkit.json ja veneet.json ovat tyhjiä listoja')
    t = await ev(page, 'JSON.parse(JSON.stringify({ venetiedosto: __sim.boatFile, maamerkit: __sim.loadedLandmarks, maamerkkiverkko: __view.landmarks.mesh.visible, lahde: document.getElementById("srcText").textContent }))')
    ok(any(u.endswith('/pyhajarvi/veneet.json') for u in haettu) and t['venetiedosto'] == {'url': PAKETTI + 'pyhajarvi/veneet.json', 'veneita': 0}, 'tyhjä veneet.json ei ole virhe: ' + str(t['venetiedosto']))
    ok(t['maamerkit'] is True and t['maamerkkiverkko'] is False and t['lahde'] == 'Testipaketti.', 'tyhjä maamerkit.json: ei maamerkkejä, ei virhettä')
    # Osuma sillan kanteen (testikoukku __sim.onCollision): ilmoitus kertoo sillan alikulkukorkeuden ja aluksen korkeuden.
    # Ajoa kertyy ensin muutama sekunti, jotta purku syntyy (heti päättyvä ajo ei tuota purkua).
    await page.wait_for_timeout(4000)
    await page.evaluate('''() => { __sim.S.v = 3; __sim.onCollision({ kind: 'silta', type: 'tormays', kn: 6, x: __sim.S.x, y: __sim.S.y + 8, e: __sim.S.x + __sim.origin.e, n: __sim.S.y + 8 + __sim.origin.n, clear: 3.0, src: 'taulukko', name: 'Vuolteen silta' }); }''')
    g = await ev(page, 'JSON.parse(JSON.stringify({ piilossa: document.getElementById("groundBanner").hidden, otsikko: document.getElementById("groundTitle").textContent, teksti: document.getElementById("groundText").textContent, jatka: !document.getElementById("groundGo").hidden, v: __sim.S.v, jaa: __sim.frozen }))')
    print('ilmoitus:', g['teksti'])
    ok(g['piilossa'] is False and g['otsikko'] == 'Törmäys' and 'sillan kanteen 6,0 kn' in g['teksti'] and 'Vuolteen silta' in g['teksti'] and 'alikulkukorkeus on 3,0 m' in g['teksti'] and '3,46 m' in g['teksti'] and g['v'] == 0 and g['jaa'] is True and g['jatka'],
       'osuma sillan kanteen pysäyttää aluksen ja ilmoitus kertoo sillan, alikulkukorkeuden ja aluksen korkeuden')
    await page.evaluate('document.getElementById("groundBtn").click()'); await page.wait_for_timeout(800)
    d = await ev(page, 'document.getElementById("dbCollisions") ? document.getElementById("dbCollisions").textContent : ""')
    ok('Sillan kansi' in d, 'purun törmäystaulukossa este on Sillan kansi')
    print('ERRS', errs[:6])
    ok(len(errs) == 0, 'tyhjät listat ja siltaosuma: ei sivuvirheitä')
    await ctx.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        await yksin(b)
        await tyhjat_listat(b)
        await miehisto(b)
        await b.close()
    print('VIRHEITÄ %d' % len(virheet) if virheet else 'alueen valinta: kaikki läpi')
    sys.exit(1 if virheet else 0)

asyncio.run(main())
