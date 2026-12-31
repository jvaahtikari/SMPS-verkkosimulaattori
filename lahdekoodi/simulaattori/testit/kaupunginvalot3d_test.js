/* Kaupungin valot (kaupunginvalot3d.js): taajamasuodatus ja kirkkausmalli. node kaupunginvalot3d_test.js */
var K = require('../js/kaupunginvalot3d.js'), virheita = 0;
function ok(c, t) { if (!c) { virheita++; console.log('VIRHE: ' + t); } }
// taajama: neliö 100...300 ja siinä reikä 180...220, sekä toinen alue 1000...1100; muu luokka ei kelpaa
var lyr = { extent: 4096, features: [
  { type: 3, props: { luokka: 'taajama' }, parts: [[100, 100, 300, 100, 300, 300, 100, 300], [180, 180, 180, 220, 220, 220, 220, 180]] },
  { type: 3, props: { luokka: 'taajama' }, parts: [[1000, 1000, 1100, 1000, 1100, 1100, 1000, 1100]] },
  { type: 3, props: { luokka: 'puisto' }, parts: [[2000, 2000, 2100, 2000, 2100, 2100, 2000, 2100]] },
  { type: 2, props: { luokka: 'taajama' }, parts: [[0, 0, 10, 10]] }
] };
var ps = K.taajamat(lyr);
ok(ps.length === 2, 'taajama-alueita 2, saatiin ' + ps.length);
ok(K.taajamassa(ps, 150, 150), 'piste taajamassa');
ok(!K.taajamassa(ps, 200, 200), 'piste taajaman reiässä ei ole taajamassa');
ok(!K.taajamassa(ps, 50, 50) && !K.taajamassa(ps, 500, 500), 'piste taajaman ulkopuolella');
ok(K.taajamassa(ps, 1050, 1050), 'toinen taajama-alue');
ok(!K.taajamassa(ps, 2050, 2050), 'puisto ei ole taajama');
ok(!K.taajamassa(K.taajamat(null), 1, 1) && K.taajamat({ features: [] }).length === 0, 'tyhjä kerros');
// kirkkaus: katuvalo (4 M) näkyy selkeällä säällä noin 4 M:n päähän, ei 6 M:n päähän; sumussa kantama lyhenee; kiikari pidentää
var SEL = 0.000139;
ok(K.kirkkaus(4, 150, SEL, false) > 0.98, 'katuvalo lähellä täysi');
ok(K.kirkkaus(4, 3704, SEL, false) > 0.1, 'katuvalo näkyy 2 M:n päähän');
ok(K.kirkkaus(4, 7000, SEL, false) > 0, 'katuvalo näkyy vielä 7 km:n päähän');
ok(K.kirkkaus(4, 9500, SEL, false) === 0, 'katuvalo ei näy 9,5 km:n päähän paljain silmin');
ok(K.kirkkaus(4, 9500, SEL, true) > 0, 'kiikarilla katuvalo näkyy 9,5 km:n päähän');
ok(K.kirkkaus(2, 3000, SEL, false) > 0 && K.kirkkaus(2, 4500, SEL, false) === 0, 'ikkuna (2 M) näkyy 3 km:n mutta ei 4,5 km:n päähän');
ok(K.kirkkaus(6, 10000, SEL, false) > 0 && K.kirkkaus(6, 13500, SEL, false) === 0, 'kaukovalo (6 M) näkyy 10 km:n mutta ei 13,5 km:n päähän');
// sumu, näkyvyys 1 km (sigma 0,003): katuvalo näkyy noin 1,5 km:n päähän, ei 2,5 km:n
ok(K.kirkkaus(4, 1400, 0.003, false) > 0 && K.kirkkaus(4, 2500, 0.003, false) === 0, 'sumussa (1 km) katuvalon kantama 1,4-2,5 km');
ok(K.kirkkaus(4, 2000, SEL, false) > K.kirkkaus(4, 4000, SEL, false), 'kirkkaus pienenee etäisyyden kasvaessa');
console.log(virheita ? 'kaupunginvalot3d_test: ' + virheita + ' virhettä' : 'kaupunginvalot3d_test: kaikki läpi');
process.exit(virheita ? 1 : 0);
