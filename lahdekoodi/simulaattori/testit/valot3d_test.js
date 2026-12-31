/* Valotunnusten tulkinta ja rytmi (valot3d.js): node valot3d_test.js */
var V = require('../js/valot3d.js'), virheita = 0;
function ok(c, t) { if (!c) { virheita++; console.log('VIRHE: ' + t); } }
// laskee jakson aikana välähdykset [alku, kesto] 10 ms tarkkuudella
function valahdykset(tunnus, P) {
  var tun = V.tulkitse(tunnus), out = [], on = false, t0 = 0, dt = 0.01;
  for (var i = 0, N = Math.round(P / dt); i < N; i++) { var t = i * dt; var v = V.rytmi(tun, t + 1e-6) > 0.5; if (v && !on) { on = true; t0 = t; } if (!v && on) { on = false; out.push([+t0.toFixed(2), +(t - t0).toFixed(2)]); } }
  if (on) out.push([+t0.toFixed(2), +(P - t0).toFixed(2)]);
  return out;
}
var t;
t = V.tulkitse('VQ (3) 5 s'); ok(t.laji === 'VQ' && t.ryhma === 3 && t.jakso === 5 && !t.pitka, 'VQ (3) 5 s tulkinta');
t = V.tulkitse('VQ (6) + LFl 10 s'); ok(t.laji === 'VQ' && t.ryhma === 6 && t.jakso === 10 && t.pitka, 'VQ (6) + LFl 10 s tulkinta: ' + JSON.stringify(t));
t = V.tulkitse('Q (6) + LFl 15 s'); ok(t.laji === 'Q' && t.ryhma === 6 && t.jakso === 15 && t.pitka, 'Q (6) + LFl 15 s tulkinta');
t = V.tulkitse('Fl (2+1) 10 s'); ok(t.laji === 'Fl' && t.ryhma === 3 && t.ryhmat && t.ryhmat.join() === '2,1' && t.jakso === 10, 'Fl (2+1) 10 s tulkinta');
t = V.tulkitse('Fl W 3 s'); ok(t.laji === 'Fl' && t.jakso === 3, 'Fl W 3 s tulkinta');
t = V.tulkitse('LFl 10 s'); ok(t.laji === 'LFl' && t.jakso === 10, 'LFl 10 s tulkinta');
t = V.tulkitse('F'); ok(t.laji === 'F', 'F tulkinta');
var v;
v = valahdykset('VQ (3) 5 s', 5); ok(v.length === 3 && v[2][0] < 1.6, 'VQ (3) 5 s: 3 välähdystä 1,5 s:n sisällä: ' + JSON.stringify(v));
v = valahdykset('VQ (9) 10 s', 10); ok(v.length === 9 && v[8][0] < 4.6, 'VQ (9) 10 s: 9 välähdystä: ' + v.length);
v = valahdykset('VQ (6) + LFl 10 s', 10); ok(v.length === 7 && v[6][1] >= 1.99 && v[6][0] < 3.6, 'VQ (6) + LFl 10 s: 6 nopeaa ja kestovilkku vähintään 2 s: ' + JSON.stringify(v));
v = valahdykset('Q (6) + LFl 15 s', 15); ok(v.length === 7 && v[6][1] >= 1.99, 'Q (6) + LFl 15 s: 6 + kestovilkku: ' + JSON.stringify(v));
v = valahdykset('Q (3) 10 s', 10); ok(v.length === 3 && Math.abs(v[1][0] - v[0][0] - 1) < 0.02, 'Q (3) 10 s: 3 välähdystä 1 s välein');
v = valahdykset('Q', 10); ok(v.length === 10, 'Q: 60 välähdystä minuutissa: ' + v.length);
v = valahdykset('VQ', 10); ok(v.length === 20, 'VQ: 120 välähdystä minuutissa: ' + v.length);
v = valahdykset('Fl 3 s', 3); ok(v.length === 1 && v[0][1] <= 0.61, 'Fl 3 s: yksi lyhyt välähdys');
v = valahdykset('Fl (2) 6 s', 6); ok(v.length === 2 && v[1][0] < 2.5, 'Fl (2) 6 s: kaksi välähdystä ja tauko: ' + JSON.stringify(v));
v = valahdykset('Fl (2) 5 s', 5); ok(v.length === 2, 'Fl (2) 5 s (karimerkki): kaksi välähdystä: ' + JSON.stringify(v));
v = valahdykset('Fl (2+1) 10 s', 10); ok(v.length === 3 && (v[2][0] - v[1][0]) > (v[1][0] - v[0][0]) * 1.3, 'Fl (2+1) 10 s: ryhmien välissä pidempi tauko: ' + JSON.stringify(v));
v = valahdykset('LFl 10 s', 10); ok(v.length === 1 && v[0][1] >= 1.99, 'LFl 10 s: kestovilkku vähintään 2 s');
v = valahdykset('Iso 4 s', 4); ok(v.length === 1 && Math.abs(v[0][1] - 2) < 0.02, 'Iso 4 s: valo 2 s, pimeä 2 s');
v = valahdykset('Oc 4 s', 4); ok(v.length >= 1 && v.reduce(function (a, b) { return a + b[1]; }, 0) > 3 * (4 - v.reduce(function (a, b) { return a + b[1]; }, 0)) - 0.05, 'Oc 4 s: valoaika yli 3 x pimennys: ' + JSON.stringify(v));
v = valahdykset('VQ (5) 6 s', 6); ok(v.length === 5, 'VQ (5) 6 s (Siilinkari): 5 välähdystä');
// sektorit: suunta mereltä valoa kohti
ok(V.sektori([{ alku: 136, loppu: 223, vari: 'vi' }], 180).vari === 'vi', 'sektori 136-223 sisältää 180');
ok(V.sektori([{ alku: 136, loppu: 223, vari: 'vi' }], 100) === false, 'sektori 136-223 ei sisällä 100');
ok(V.sektori([{ alku: 350, loppu: 20, vari: 'p' }], 5).vari === 'p', 'pohjoisen yli menevä sektori 350-20 sisältää 5');
ok(V.sektori([{ alku: 0, loppu: 360, vari: 'v' }], 271).vari === 'v', 'ympärinäkyvä');
// tarkka valotunnus (Väylävirasto): Siilinkari VQ (5) 6 s = 5 x (0,20 + 0,25) + 3,75 s ja Rypynniemi VQ (2) 3 s = 2 x (0,2 + 0,3) + 2,0 s, Solkiankari Q = 0,15 + 0,85 s
(function () {
  function laske(tun, P) { var out = [], on = false, t0 = 0; for (var i = 0, N = Math.round(P / 0.01); i < N; i++) { var tt = i * 0.01, v = V.rytmi(tun, tt + 1e-6) > 0.5; if (v && !on) { on = true; t0 = tt; } if (!v && on) { on = false; out.push([+t0.toFixed(2), +(tt - t0).toFixed(2)]); } } if (on) out.push([+t0.toFixed(2), +(P - t0).toFixed(2)]); return out; }
  var a = V.tulkitse('VQ (5) 6 s'); a.tarkka = [5, 0.20, 0.25, 3.75]; var fa = laske(a, 6);
  ok(fa.length === 5 && Math.abs(fa[1][0] - 0.45) < 0.02 && Math.abs(fa[4][0] - 1.80) < 0.02 && Math.abs(fa[0][1] - 0.20) < 0.02, 'tarkka VQ (5) 6 s: ' + JSON.stringify(fa));
  var b = V.tulkitse('VQ (2) 3 s'); b.tarkka = [2, 0.2, 0.3, 2.0]; var fb = laske(b, 6);
  ok(fb.length === 4 && Math.abs(fb[2][0] - 3.0) < 0.02 && Math.abs(fb[1][0] - 0.5) < 0.02, 'tarkka VQ (2) 3 s kahdessa jaksossa: ' + JSON.stringify(fb));
  var c = V.tulkitse('Q'); c.tarkka = [1, 0.15, 0.85, 0]; var fc = laske(c, 5);
  ok(fc.length === 5 && Math.abs(fc[0][1] - 0.15) < 0.02, 'tarkka Q: ' + JSON.stringify(fc));
})();
console.log(virheita ? virheita + ' virhettä' : 'valot3d_test: kaikki läpi');
process.exit(virheita ? 1 : 0);
