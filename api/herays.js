// Supabase-projektin herätyskutsu. Ilmaistason Supabase-projekti pysähtyy noin viikon käyttämättömyyden jälkeen, jolloin miehistötila ja puheyhteys
// antavat "transport failure" (30.12.2026). Vercelin ajastus (vercel.json crons) kutsuu tätä kerran päivässä; kutsu tekee yhden kevyen REST-pyynnön
// julkisella (publishable) avaimella, mikä riittää pitämään projektin aktiivisena. Vastaus ei sisällä avainta.
module.exports = async function handler(req, res) {
  const key = process.env.SIMU;
  const url = process.env.SIMU_URL || 'https://uiwvkqpbmnocylonupvs.supabase.co';
  res.setHeader('Cache-Control', 'no-store');
  if (!key) { res.status(503).json({ ok: false, error: 'SIMU puuttuu Vercelin asetuksista' }); return; }
  try {
    const r = await fetch(url + '/rest/v1/', { headers: { apikey: key, Authorization: 'Bearer ' + key } });
    res.status(200).json({ ok: r.status < 500, status: r.status, at: new Date().toISOString() });
  } catch (e) {
    res.status(200).json({ ok: false, error: String(e && e.message || e), at: new Date().toISOString() });
  }
};
