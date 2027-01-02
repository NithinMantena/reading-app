// Counts a page view on Nithin's Nightstand into the CMS's analytics. No cookies, nothing stored on
// the visitor's device, no addresses kept. Made by scripts/connect.mjs in NithinMantena/mantena-cms.
// Counting visitors without following anyone: no cookies, nothing stored on their device, no
// addresses kept. A person is a scrambled code that changes every day and is thrown away after two
// days, so a visit can't be tied to a person or to their next visit.
const BOTS = /bot|crawl|spider|slurp|preview|scan|monitor|fetch|curl|wget|python|node|java|go-http|headless|lighthouse|facebookexternalhit|whatsapp|telegram|embed/i;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const today = (now = new Date(), zone = 'America/Chicago') => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

function source(ref, own) {
  try {
    const h = new URL(ref).hostname.replace(/^www\./, '');
    if (h === own) return 'inside';
    if (/(^|\.)google\./.test(h)) return 'Google'; if (/bing\.com$/.test(h)) return 'Bing'; if (/duckduckgo\.com$/.test(h)) return 'DuckDuckGo';
    if (h === 't.co' || /(^|\.)(x|twitter)\.com$/.test(h)) return 'X'; if (/linkedin\.com$|lnkd\.in$/.test(h)) return 'LinkedIn'; if (/substack\.com$/.test(h)) return 'Substack';
    return h.slice(0, 80);
  } catch { return 'direct'; }
}
const isBot = (request) => { const ua = request.headers.get('User-Agent') ?? ''; return !ua || BOTS.test(ua) || /prefetch|prerender/i.test(request.headers.get('Sec-Purpose') ?? request.headers.get('Purpose') ?? ''); };

async function countVisit(db, site, request, path, ref) {
  if (isBot(request)) return false;
  const url = new URL(request.url), day = today(), ua = request.headers.get('User-Agent') ?? '';
  const from = source(ref ?? request.headers.get('Referer') ?? '', url.hostname);
  const device = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? 'Tablet' : /Mobi|iPhone/i.test(ua) ? 'Phone' : 'Computer';
  const country = /^[A-Z]{2}$/.test(request.cf?.country ?? '') ? request.cf.country : '??';
  const clean = (String(path).split(/[?#]/)[0].replace(/[^\w/.-]/g, '').slice(0, 120)) || '/';
  await db.prepare('INSERT INTO salts VALUES(?,?) ON CONFLICT(day) DO NOTHING').bind(day, crypto.randomUUID()).run();
  const { salt } = await db.prepare('SELECT salt FROM salts WHERE day=?').bind(day).first();
  const hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode([salt, site, request.headers.get('CF-Connecting-IP') ?? '', ua].join('|')))).slice(0, 24);
  const old = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  await db.batch([
    db.prepare('INSERT INTO counting VALUES(?,?) ON CONFLICT(site) DO NOTHING').bind(site, day),
    db.prepare('INSERT INTO visits VALUES(?,?,?,?,?,?,1) ON CONFLICT(site,day,path,source,country,device) DO UPDATE SET n=n+1').bind(site, day, clean, from, country, device),
    db.prepare('INSERT INTO people VALUES(?,?,?) ON CONFLICT DO NOTHING').bind(site, day, hash),
    db.prepare('INSERT INTO daily SELECT ?1, ?2, COUNT(*) FROM people WHERE site=?1 AND day=?2 ON CONFLICT(site,day) DO UPDATE SET people=excluded.people').bind(site, day),
    db.prepare('DELETE FROM people WHERE day<?').bind(old),
    db.prepare('DELETE FROM salts WHERE day<?').bind(old),
  ]);
  return true;
}
async function countTap(db, site, request, name) {
  if (isBot(request) || !/^[a-z][a-z0-9-]{0,40}$/.test(name)) return false;
  await db.prepare('INSERT INTO taps VALUES(?,?,?,1) ON CONFLICT(site,day,name) DO UPDATE SET n=n+1').bind(site, today(), name).run();
  return true;
}


const PAGE = /^\/(books|reviews|up-next|journal|ask)?(\/[a-z0-9-]{1,90}){0,2}$/;
export async function onRequestPost({ request, env, waitUntil }) {
  const done = new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } }), url = new URL(request.url), from = request.headers.get('Origin');
  if (!env.CMS || url.hostname !== 'nithins-nightstand.pages.dev' || (from ? from !== url.origin : request.headers.get('Sec-Fetch-Site') !== 'same-origin') || Number(request.headers.get('Content-Length') ?? 0) > 2000) return done;
  const b = await request.json().catch(() => null), path = String(b?.path ?? '').replace(/(.)\/$/, '$1');
  if (PAGE.test(path)) waitUntil(countVisit(env.CMS, 'nightstand', request, path, String(b.from ?? '').slice(0, 300)).catch((e) => console.error('count', e?.message)));
  return done;
}
