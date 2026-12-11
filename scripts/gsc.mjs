// Google Search Console automation (runs in GitHub Actions, no browser needed):
//   1) resubmits the sitemaps to Google, and
//   2) checks the index status of every URL in the sitemaps with the URL Inspection API
//      (2,000 checks per day per property), saving the results to index-status.json.
// Google offers no API to "Request indexing" for ordinary pages (the Indexing API is only for
// JobPosting / BroadcastEvent pages), so that button stays a manual step in Search Console.
//
// Sign-in: in GitHub Actions the workflow gets a short-lived token with no stored key
// (Workload Identity Federation, google-github-actions/auth) and passes it as GSC_ACCESS_TOKEN.
// A JSON key in GSC_SERVICE_ACCOUNT also works, as a fallback. The service account must be a user
// of the sc-domain:ascendrealestates.com property.
// Without it the script prints a notice and exits cleanly. No dependencies.
import fs from 'node:fs';
import crypto from 'node:crypto';

const SITE = 'https://ascendrealestates.com';
const PROPERTY = process.env.GSC_PROPERTY || 'sc-domain:ascendrealestates.com';
const MAX_CHECKS = Number(process.env.GSC_MAX_CHECKS || 600); // per run; the daily quota is 2,000
const RECHECK_INDEXED_DAYS = 14; // indexed pages are re-checked every two weeks
const STATUS_FILE = 'index-status.json';
const today = new Date().toISOString().slice(0, 10);
const daysSince = (d) => (d ? (Date.parse(today) - Date.parse(d)) / 864e5 : Infinity);

const raw = process.env.GSC_SERVICE_ACCOUNT;
let tok = process.env.GSC_ACCESS_TOKEN || '';
if (!tok && !raw) {
  console.log('::notice title=Search Console automation is off::No Google sign-in was given (see SEO-AUTOMATION.md).');
  process.exit(0);
}

// ---------- OAuth token from a JSON key (fallback only) ----------
const b64url = (b) => Buffer.from(b).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
async function token(key) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/webmasters', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const sig = b64url(crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(key.private_key));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }) });
  const j = await r.json();
  if (!j.access_token) throw new Error(`token: ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
  return j.access_token;
}
if (!tok) {
  try { tok = await token(JSON.parse(raw)); } catch (e) { console.log(`::error title=Google sign-in failed::${e.message}`); process.exit(1); }
}
const api = async (method, url, body) => {
  try { return await apiOnce(method, url, body); } catch (e) { return { status: 0, json: { error: String(e.message || e) } }; }
};
const apiOnce = async (method, url, body) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000), method, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  return { status: r.status, json: (() => { try { return JSON.parse(text); } catch { return { raw: text.slice(0, 300) }; } })() };
};

// ---------- 1) resubmit sitemaps ----------
const sitemaps = ['sitemap.xml', ...fs.readdirSync('.').filter((f) => /^sitemap-.*\.xml$/.test(f))];
const prop = encodeURIComponent(PROPERTY);
for (const sm of sitemaps) {
  const r = await api('PUT', `https://www.googleapis.com/webmasters/v3/sites/${prop}/sitemaps/${encodeURIComponent(`${SITE}/${sm}`)}`);
  console.log(`Sitemap ${sm}: ${r.status === 200 || r.status === 204 ? 'submitted' : `failed ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`}`);
  if (r.status === 403) { console.log('::error title=No access::The service account is not a user of the Search Console property. Add its email in Search Console > Settings > Users and permissions.'); process.exit(1); }
}

// ---------- 2) URL Inspection for every sitemap URL ----------
const urls = [...new Set(fs.readdirSync('.').filter((f) => /^sitemap-.*\.xml$/.test(f)).flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])))];
const status = (() => { try { return JSON.parse(fs.readFileSync(STATUS_FILE, 'utf8')); } catch { return {}; } })();
for (const u of Object.keys(status)) if (!urls.includes(u)) delete status[u]; // page left the sitemaps
// Order: never checked, then not indexed (oldest check first), then indexed pages due for a re-check.
const isIndexed = (s) => s && s.verdict === 'PASS';
const queue = urls
  .filter((u) => !isIndexed(status[u]) || daysSince(status[u].checked) >= RECHECK_INDEXED_DAYS)
  .filter((u) => process.env.GSC_RECHECK_TODAY === 'true' ? !isIndexed(status[u]) : daysSince(status[u]?.checked) >= 1)
  .sort((a, b) => (status[a] ? 1 : 0) - (status[b] ? 1 : 0) || (isIndexed(status[a]) ? 1 : 0) - (isIndexed(status[b]) ? 1 : 0) || String(status[a]?.checked || '').localeCompare(String(status[b]?.checked || '')))
  .slice(0, MAX_CHECKS);
let done = 0, quotaHit = false, timeUp = false;
const started = Date.now();
const TIME_BUDGET_MS = Number(process.env.GSC_TIME_BUDGET_MIN || 45) * 60e3; // the sign-in lasts 60 minutes
const save = () => fs.writeFileSync(STATUS_FILE, JSON.stringify(Object.fromEntries(Object.entries(status).sort()), null, 1) + '\n');
console.log(`Checking ${queue.length} of ${urls.length} URLs`);
for (const u of queue) {
  if (Date.now() - started > TIME_BUDGET_MS) { timeUp = true; break; }
  const r = await api('POST', 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', { inspectionUrl: u, siteUrl: PROPERTY, languageCode: 'ar' });
  if (r.status === 429) { quotaHit = true; break; }
  if (r.status === 401) { timeUp = true; console.log('Sign-in expired, stopping this run.'); break; }
  if (r.status !== 200) { console.log(`inspect ${u}: ${r.status} ${JSON.stringify(r.json).slice(0, 200)}`); continue; }
  const s = r.json.inspectionResult?.indexStatusResult || {};
  status[u] = { verdict: s.verdict || '', coverage: s.coverageState || '', lastCrawl: s.lastCrawlTime ? s.lastCrawlTime.slice(0, 10) : '', googleCanonical: s.googleCanonical && s.googleCanonical !== u ? s.googleCanonical : undefined, checked: today };
  done++;
  if (done % 50 === 0) { save(); console.log(`Checked ${done}/${queue.length}`); }
  await new Promise((res) => setTimeout(res, 150)); // stay well under 600 per minute
}
save();

// ---------- summary ----------
const all = urls.map((u) => status[u]).filter(Boolean);
const indexed = all.filter(isIndexed).length;
const groups = {};
for (const u of urls) { const s = status[u]; if (s && !isIndexed(s)) (groups[s.coverage || 'Unknown'] ||= []).push(u); }
const notChecked = urls.filter((u) => !status[u]).length;
let md = `## Google indexing – ${today}\n\n- URLs in sitemaps: **${urls.length}**\n- Indexed: **${indexed}**\n- Not indexed: **${all.length - indexed}**\n- Not checked yet: **${notChecked}**\n- Checked this run: ${done}${quotaHit ? ' (stopped at the daily quota)' : ''}${timeUp ? ' (stopped at the time limit; the next run continues)' : ''}\n`;
for (const [k, list] of Object.entries(groups).sort((a, b) => b[1].length - a[1].length)) md += `\n### ${k} (${list.length})\n${list.slice(0, 50).map((u) => `- ${u}`).join('\n')}\n`;
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
console.log(md);
// The URLs that still need a manual "Request indexing" in Search Console, newest problems first.
fs.writeFileSync('index-todo.txt', Object.values(groups).flat().join('\n') + '\n');
