// Builds keyword-focused static pages from properties.json:
// one page per property, an area hub and a compound hub for every area/compound
// that has listings, a /properties/ index, sitemap.xml and homepage meta tags.
// Old URLs (from the previous titleEn-based slugs) get a redirect page.
// Runs in GitHub Actions on every change to properties.json. No dependencies.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const nUnits = (n) => (n === 1 ? 'وحدة واحدة' : n === 2 ? 'وحدتين' : n >= 3 && n <= 10 ? `${n} وحدات` : `${n} وحدة`);
const bathsTxt = (n) => { n = Number(n) || 0; return n === 1 ? 'حمام واحد' : n === 2 ? 'حمامين' : n > 10 ? `${n} حمام` : `${n} حمامات`; };
const nOffers = (n, av) => (n === 1 ? 'عرض واحد' : n === 2 ? 'عرضين' : n >= 3 && n <= 10 ? `${n} عروض` : `${n} عرض`) + (av ? (n === 1 || n > 10 ? ' متاح' : n === 2 ? ' متاحين' : ' متاحة') : '');
const nComp = (n) => (n === 1 ? 'كمبوند واحد' : n === 2 ? 'كمبوندين' : n >= 3 && n <= 10 ? `${n} كمبوندات` : `${n} كمبوند`);

const SITE = 'https://ascendrealestates.com';
const PHONE = '201004104887';
const OUT_DIR = 'properties';
const BRAND = 'Ascend';
const HOME_TITLE = 'Ascend Real Estate | شقق وفيلات ومحلات للبيع بالتقسيط في التجمع الخامس والمقطم و6 أكتوبر';
const OLD_HOME_TITLE = 'Ascend Real Estate | الوساطة والعقارات الفاخرة';
const HOME_DESC = 'Ascend Real Estate وسيط عقاري معتمد: شقق وفيلات وشاليهات ومحلات ومكاتب للبيع بالتقسيط في التجمع الخامس والمقطم و6 أكتوبر والشيخ زايد والعاصمة الإدارية والساحل الشمالي من هايد بارك وبالم هيلز وماونتن فيو والغنيم.';

// Business registration (from the commercial register extract and the tax card).
const BIZ = {
  nameAr: 'أسيند للتسويق العقاري', nameEn: 'Ascend Real Estate', owner: 'أحمد محمد عبدالله السندبيسي',
  cr: '35257', crOffice: 'مكتب سجل تجاري منوف المميز', crDate: '2025-07-15', tax: '773-567-054',
  activity: 'الأنشطة العقارية على أساس رسوم أو عقود (كود النشاط 6820)',
  regAddress: 'برج الحسام – شارع المحطة – الدور الرابع – منوف – المنوفية',
  email: 'sales@ascendrealestates.com',
  offices: [
    { name: 'المقر الرئيسي المسجل – منوف', street: 'برج الحسام، شارع المحطة، الدور الرابع', city: 'منوف', region: 'المنوفية' },
    { name: 'فرع التجمع الخامس', street: 'شارع التسعين الشمالي، التجمع الخامس', city: 'القاهرة الجديدة', region: 'القاهرة' },
    { name: 'فرع الشيخ زايد', street: 'الحي السابع، الشيخ زايد', city: 'مدينة 6 أكتوبر', region: 'الجيزة' },
  ],
};
const officeLine = (o) => `${o.street}، ${o.city}، ${o.region}`;
const INDEXNOW_KEY = 'a5c3e1f0b9d84e27a6f1c2d3e4b5a697';
const RAW_IMG = 'https://raw.githubusercontent.com/ascendrealestate69-svg/ascend/main/images/';
// Serve listing photos from the site's own domain (and a compressed WebP copy when one was built).
const img = (u) => {
  u = String(u || '');
  if (typeof EXT_IMG !== 'undefined' && EXT_IMG.has(u)) return EXT_IMG.get(u);
  if (!u.startsWith(RAW_IMG)) return u;
  const name = u.slice(RAW_IMG.length);
  const webp = 'images/w/' + name.replace(/\.(jpe?g|png)$/i, '.webp');
  return fs.existsSync(webp) ? `${SITE}/${webp}` : `${SITE}/images/${name}`;
};

const props = JSON.parse(fs.readFileSync('properties.json', 'utf8'));

// ---------- editorial content for developer / compound / area pages (content/*.json, keyed by slug) ----------
// Written by hand from sourced research; prices, counts and unit lists always come from properties.json.
const readContent = (f) => {
  if (!fs.existsSync(f)) return {};
  try { const o = JSON.parse(fs.readFileSync(f, 'utf8')); return Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_'))); }
  catch (e) { console.log(`::warning file=${f}::${f} is not valid JSON (${e.message}); its pages are built as placeholders.`); return {}; }
};
const C = { developers: readContent('content/developers.json'), compounds: readContent('content/compounds.json'), areas: readContent('content/areas.json'), pages: readContent('content/pages.json') };
// Search-result titles written from real search demand; every page not listed there keeps its generated title.
const TITLES = readContent('content/titles.json'), TITLES_USED = new Set();
// Sources must be developers, official bodies and news outlets, never competing listing portals.
const COMPETITOR_RE = /nawy|aqarmap|عقارماب|property ?finder|propertyfinder|bayut|dubizzle|olx\.com\.eg|realestate\.eg/i;
{
  const hits = [];
  for (const [kind, set] of Object.entries(C)) for (const [slug, e] of Object.entries(set)) {
    if (!e || typeof e !== 'object') continue;
    if (COMPETITOR_RE.test(JSON.stringify([e.sources, e.ar, e.en]))) hits.push(`${kind}/${slug}`);
  }
  for (const p of JSON.parse(fs.readFileSync('properties.json', 'utf8'))) if (COMPETITOR_RE.test(`${p.description || ''} ${p.descriptionEn || ''}`)) hits.push(`listing ${p.id}`);
  if (hits.length) console.log(`::warning title=Competitor source::Replace with a developer, official or news source (content/README.md): ${hits.join(', ')}`);
}
// {unit} names the unit the starting price belongs to, so a studio's price is never read as the price of a 3-bedroom flat.
const lowUnit = (p) => {
  const k = kindOf(p).ar, n = Number(p.beds) || 0;
  if (!/^(شقة|شاليه|استوديو)/.test(k)) return /^مكتب/.test(k) && p.area ? `مكتب ${p.area}م` : k;
  return n === 1 ? 'غرفة' : n === 2 ? 'غرفتين' : n > 2 ? `${n} غرف` : /استوديو/.test(`${k} ${p.title}`) ? 'استوديو' : `${k} ${p.area}م`;
};
const titleOf = (key, title, list) => {
  const t = TITLES[key];
  if (!t) return title;
  TITLES_USED.add(key);
  const low = list.filter((p) => Number(p.price) > 0).sort((x, y) => x.price - y.price)[0];
  if (t.includes('{from}') && !low) return title;
  const min = low ? Number(low.price) : 0;
  // {from} is rounded up, so a title never shows less than the real starting price.
  return t.replace('{unit}', low ? lowUnit(low) : '').replace('{from}', String(Math.ceil(min / 1e4 - 1e-6) / 100)).replace('{year}', String(new Date().getFullYear()));
};
const MISSING = { developers: new Set(), compounds: new Set(), areas: new Set() };
// Never publish EOI (expression of interest) wording on the site, even if it comes back in a listing from the admin panel.
const NO_EOI = (s) => String(s || '').split('\n').filter((l) => !/^\s*[•\-*]?\s*EOI\b/i.test(l)).join('\n').replace(/,?\s*with a fully refundable EOI for priority booking/gi, '').replace(/[،,]?\s*(?:مع\s+)?EOI[^\n.،]*/g, '');
for (const p of props) { p.description = NO_EOI(p.description); p.descriptionEn = NO_EOI(p.descriptionEn); }
const today = new Date().toISOString().slice(0, 10);

// ---------- SEO state (committed by the workflow): first-seen dates, content hashes for <lastmod>, removed listings ----------
const STATE_FILE = 'seo-state.json';
const state = (() => { try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return {}; } })();
state.units ||= {}; state.pages ||= {}; state.removed ||= {};
// Listing ids are creation timestamps (ms) when the admin panel made them; use that as the first-seen date when we have no record.
const idDate = (id) => { const n = Number(id); return n > Date.UTC(2024, 0, 1) && n < Date.now() + 864e5 ? new Date(n).toISOString().slice(0, 10) : today; };
for (const p of props) { const k = String(p.id); state.units[k] ||= { firstSeen: idDate(p.id) }; }
const firstSeenOf = (p) => state.units[String(p.id)].firstSeen;
const daysAgo = (d) => (Date.parse(today) - Date.parse(d)) / 864e5;
// Inventory gate: a category, filter or developer page needs at least this many listings to be indexed and listed in a sitemap.
const MIN_INDEX = 3;
// English pages are indexed only for areas with foreign / Gulf investment demand; the rest stay reachable as noindex,follow.
const EN_INDEX_AREAS = new Set(['north-coast', 'new-cairo', 'sheikh-zayed', 'new-capital', '6th-of-october', 'mostakbal-city', 'maadi']);

// ---------- Ascend watermark on every WebP photo the site serves (originals in images/ stay untouched) ----------
// assets/watermark.png = logo with white wordmark and a soft shadow. Changing the file (or the numbers in WM_SPEC) re-renders all WebP copies on the next build.
const WM_FILE = 'assets/watermark.png', WM_STAMP = 'images/w/.wm', WM_SPEC = 'v1:landscape0.22:portrait0.32:margin0.03';
const WM = fs.existsSync(WM_FILE) ? (() => { const buf = fs.readFileSync(WM_FILE); return { buf, sig: crypto.createHash('sha1').update(buf).update(WM_SPEC).digest('hex') }; })() : null;
const WM_STALE = (fs.existsSync(WM_STAMP) ? fs.readFileSync(WM_STAMP, 'utf8').trim() : '') !== (WM ? WM.sig : '');
let wmFailed = 0;
const toWebp = async (sharpLib, input, out) => {
  const base = await sharpLib(input).rotate().resize({ width: 1280, withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
  let pipe = sharpLib(base.data);
  if (WM) {
    try {
      const W = base.info.width, H = base.info.height;
      const w = Math.max(90, Math.round(W * (W >= H ? 0.22 : 0.32)));
      const mark = await sharpLib(WM.buf).resize({ width: Math.min(w, W) }).toBuffer({ resolveWithObject: true });
      const m = Math.round(W * 0.03);
      pipe = sharpLib(base.data).composite([{ input: mark.data, left: Math.max(0, W - mark.info.width - m), top: Math.max(0, H - mark.info.height - m) }]);
    } catch (e) { wmFailed++; pipe = sharpLib(base.data); console.warn('watermark failed', out, e.message); }
  }
  await pipe.webp({ quality: 78 }).toFile(out);
};

// ---------- local copies of developer-hosted photos (fetched once in CI, compressed to WebP) ----------
const EXT_IMG = new Map();
{
  const ext = [...new Set(props.flatMap((p) => [p.img, ...(p.images || [])]).filter((u) => /^https?:\/\//.test(String(u || '')) && !String(u).startsWith(RAW_IMG)))];
  let sharpLib = null;
  try { sharpLib = (await import('sharp')).default; } catch { sharpLib = null; }
  fs.mkdirSync('images/ext', { recursive: true }); fs.mkdirSync('images/w', { recursive: true });
  let fetched = 0;
  for (const u of ext) {
    const h = crypto.createHash('sha1').update(u).digest('hex').slice(0, 16);
    const webp = `images/w/ext-${h}.webp`;
    const raw = fs.readdirSync('images/ext').find((f) => f.startsWith(h + '.'));
    if (sharpLib && WM_STALE && raw) { try { await toWebp(sharpLib, `images/ext/${raw}`, webp); } catch (e) { console.warn('webp failed', raw, e.message); } }
    if (!fs.existsSync(webp) && !raw && typeof fetch === 'function') {
      try {
        const r = await fetch(u, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AscendSiteBuilder/1.0)' } });
        const type = r.headers.get('content-type') || '';
        if (r.ok && type.startsWith('image/')) {
          const buf = Buffer.from(await r.arrayBuffer());
          const e = (type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '').slice(0, 4) || 'jpg';
          fs.writeFileSync(`images/ext/${h}.${e}`, buf);
          if (sharpLib) await toWebp(sharpLib, buf, webp);
          fetched++;
        }
      } catch (e) { console.warn('external image not fetched', u, e.message); }
    }
    const rawNow = fs.readdirSync('images/ext').find((f) => f.startsWith(h + '.'));
    if (fs.existsSync(webp)) EXT_IMG.set(u, `${SITE}/${webp}`);
    else if (rawNow) EXT_IMG.set(u, `${SITE}/images/ext/${rawNow}`);
  }
  console.log(`External photos: ${ext.length} found, ${fetched} fetched now, ${EXT_IMG.size} served locally.`);
}

// Compressed WebP copies of listing photos (only when the workflow installed sharp).
{
  let sharp = null;
  try { sharp = (await import('sharp')).default; } catch { sharp = null; }
  if (sharp) {
    fs.mkdirSync('images/w', { recursive: true });
    const names = new Set(props.flatMap((p) => [p.img, ...(p.images || [])]).filter((u) => String(u || '').startsWith(RAW_IMG)).map((u) => u.slice(RAW_IMG.length)));
    let made = 0;
    for (const name of names) {
      const src = 'images/' + name, out = 'images/w/' + name.replace(/\.(jpe?g|png)$/i, '.webp');
      if ((fs.existsSync(out) && !WM_STALE) || !fs.existsSync(src)) continue;
      try { await toWebp(sharp, src, out); made++; } catch (e) { console.warn('webp failed', name, e.message); }
    }
    if (WM_STALE && !wmFailed) fs.writeFileSync(WM_STAMP, (WM ? WM.sig : '') + '\n');
    console.log(`WebP: ${made} images rendered${WM ? ' with watermark' : ''}${WM_STALE ? ' (full re-render)' : ''}${wmFailed ? `, ${wmFailed} watermark failures` : ''}.`);
  }
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const cut = (s, n) => { s = plain(s); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const money = (n) => Number(n || 0).toLocaleString('en-US');
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u' + '003c')}</script>`;

// ---------- editorial content rendering ----------
// Content strings may use {year} {count} {min} {max} {kinds} placeholders, **bold** and [link text](/path/) links.
const fill = (s, ctx = {}) => String(s ?? '').replace(/\{(\w+)\}/g, (m, k) => (ctx[k] !== undefined ? String(ctx[k]) : m)).replace(/(^|[^\d,.])1 (unit|listing|bedroom|office|shop|clinic)s\b/g, (m, a, w) => `${a}1 ${w}`).replace(/(^|[^\d,.])(\d{1,2}) وحدة/g, (m, a, d) => a + (d === '1' ? 'وحدة واحدة' : d === '2' ? 'وحدتين' : +d >= 3 && +d <= 10 ? `${d} وحدات` : `${d} وحدة`));
const enN = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const inline = (s, ctx) => esc(fill(s, ctx)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\(((?:\/|https:\/\/)[^)\s]*)\)/g, (m, t, u) => `<a class="g hover:underline" href="${u}"${u.startsWith('http') ? ' rel="noopener" target="_blank"' : ''}>${t}</a>`);
const textOnly = (s, ctx) => fill(s, ctx).replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
const sectionsHtml = (secs = [], ctx = {}, dir = 'rtl') => secs.map((s) => `<section class="leading-8 mt-10">
<h2 class="text-xl font-bold mb-3">${inline(s.h, ctx)}</h2>
${(s.p || []).map((x) => `<p class="text-white/85 mb-4">${inline(x, ctx)}</p>`).join('\n')}
${s.ul && s.ul.length ? `<ul class="list-disc ${dir === 'rtl' ? 'pr-6' : 'pl-6'} text-white/85 mb-4">${s.ul.map((x) => `<li>${inline(x, ctx)}</li>`).join('')}</ul>` : ''}
</section>`).join('\n');
const factsHtml = (rows, dir = 'rtl') => rows.filter((r) => r[1]).length ? `<table class="w-full text-sm border border-white/10 mb-8"><tbody>${rows.filter((r) => r[1]).map(([k, v]) => `<tr class="border-b border-white/10"><th class="${dir === 'rtl' ? 'text-right' : 'text-left'} p-3 w-48 bg-white/5">${esc(k)}</th><td class="p-3">${v}</td></tr>`).join('')}</tbody></table>` : '';
// English pages: never show an Arabic source title; keep its Latin part, else the site's name.
const srcEn = (t, u, en) => { if (en) return en; if (!/[\u0600-\u06FF]/.test(t)) return t; const s = t.replace(/\s*\([^)]*[\u0600-\u06FF][^)]*\)/g, '').trim(); if (!/[\u0600-\u06FF]/.test(s)) return s; const latin = s.split(/\s+[–-]\s+/).filter((p) => !/[\u0600-\u06FF]/.test(p)).join(' – '); if (latin) return latin; if (u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { /* fall through */ } } return 'Developer price lists and sales team (official documents)'; };
const sourcesHtml = (src = [], label = 'المصادر') => src.length ? `<p class="text-xs text-white/50 mt-8">${label}: ${src.map(([t0, u, en]) => { const t = label === 'Sources' ? srcEn(t0, u, en) : t0; return u ? `<a href="${esc(u)}" rel="nofollow noopener" target="_blank" class="hover:underline">${esc(t)}</a>` : esc(t); }).filter((x, i, a) => a.indexOf(x) === i).join(' · ')}</p>` : '';
const mergeFaq = (...lists) => { const seen = new Set(); return lists.flat().filter((f) => f && f.q && f.a && !seen.has(f.q) && seen.add(f.q)); };
const faqOf = (block, ctx) => (block?.faq || []).map((f) => ({ q: textOnly(f.q, ctx), a: textOnly(f.a, ctx) }));
const PRICE_NOTE_AR = 'الأسعار قابلة للتغيير. كل الأسعار في الصفحة دي "تبدأ من" ومحسوبة من الوحدات المتاحة عندنا وقت آخر تحديث، والسعر النهائي وخطة السداد بيتأكدوا مع المطور وقت الحجز.';
const PRICE_NOTE_EN = 'Prices are subject to change. Every price on this page is a "starting from" figure calculated from the units we currently list, and the final price and payment plan are confirmed with the developer at booking.';
const warnMissing = (kind, slug, name) => { MISSING[kind].add(`${slug} (${name})`); };
const aliasRow = (K, lang) => { const a = (K?.[lang]?.aliases || []); return [lang === 'ar' ? 'بيتدور عليه كمان باسم' : 'Also searched as', a.length ? esc(a.join(lang === 'ar' ? '، ' : ', ')) : '']; };
const altNames = (K, ...extra) => { const a = [...extra, ...(K?.ar?.aliases || []), ...(K?.en?.aliases || [])].filter(Boolean); return a.length ? [...new Set(a)] : undefined; };


// ---------- keyword dictionaries ----------
const AREAS = [
  { re: /المقطم|mokattam/i, ar: 'المقطم', en: 'mokattam', q: 'المقطم' },
  { re: /مستقبل|mostakbal/i, ar: 'مستقبل سيتي', en: 'mostakbal-city', q: 'مستقبل' },
  { re: /مدينتي|madinaty/i, ar: 'مدينتي', en: 'madinaty', q: 'مدينتي' },
  { re: /العاصمة|new administrative|new capital/i, ar: 'العاصمة الإدارية الجديدة', en: 'new-capital', q: 'العاصمة' },
  { re: /زايد|zayed/i, ar: 'الشيخ زايد', en: 'sheikh-zayed', q: 'زايد' },
  { re: /أكتوبر|اكتوبر|october/i, ar: '6 أكتوبر', en: '6th-of-october', q: 'أكتوبر|اكتوبر' },
  { re: /الساحل|north coast/i, ar: 'الساحل الشمالي', en: 'north-coast', q: 'الساحل|رأس الحكمة|العلمين' },
  { re: /الإسكندرية|الاسكندرية|alexandria/i, ar: 'الإسكندرية', en: 'alexandria', q: 'الإسكندرية|الاسكندرية' },
  { re: /التجمع|القاهرة الجديدة|new cairo|fifth settlement/i, ar: 'التجمع الخامس', en: 'new-cairo', q: 'التجمع' },
];
// Extra areas offered in the homepage search box (beyond areas that have listings).
const SEARCH_AREAS = [
  { ar: 'القاهرة الجديدة (كل المناطق)', q: 'التجمع|القاهرة الجديدة|مستقبل|مدينتي' },
  { ar: 'الشروق', q: 'الشروق' }, { ar: 'مدينة نصر', q: 'مدينة نصر' }, { ar: 'المعادي', q: 'المعادي' },
  { ar: 'حدائق أكتوبر', q: 'حدائق أكتوبر' }, { ar: 'رأس الحكمة', q: 'رأس الحكمة' }, { ar: 'العلمين الجديدة', q: 'العلمين' },
  { ar: 'العين السخنة', q: 'السخنة' }, { ar: 'الجونة والغردقة', q: 'الجونة|الغردقة' },
];
const YEAR = new Date().getFullYear();
const COMPOUNDS = [
  [/hyde park one|هايد بارك وان/, 'هايد بارك وان', 'hyde-park-one'],
  [/hyde park|هايد بارك/, 'هايد بارك نيو كايرو', 'hyde-park-new-cairo'],
  [/novelist|novalist|نوفليست|نوفاليست/, 'ذا نوفليست', 'the-novelist'],
  [/one mall|the one|ذا وان/, 'ذا وان مول المقطم', 'the-one-mall-mokattam'],
  [/badya|بادية/, 'بادية بالم هيلز', 'badya-palm-hills'],
  [/\bpx\b/, 'PX بالم هيلز', 'px-palm-hills'],
  [/jirian mountain view|جريان ماونتن فيو/, 'جريان ماونتن فيو', 'jirian-mountain-view'],
  [/jirian|جريان/, 'جريان بالم هيلز', 'jirian-palm-hills'],
  [/97 hills|97 هيلز/, '97 هيلز', '97-hills'],
  [/village de la capitale|فيلدج/, 'فيلدج دي لا كابيتال', 'village-de-la-capitale'],
  [/capital gardens|كابيتال جاردنز/, 'كابيتال جاردنز', 'capital-gardens'],
  [/palm hills new cairo|cleo|palmet/, 'بالم هيلز نيو كايرو', 'palm-hills-new-cairo'],
  [/wadi yemm|وادي يم/, 'وادي يم – مدن رأس الحكمة', 'wadi-yemm-modon-ras-el-hekma'],
  [/hacienda ras el hekma|هاسيندا رأس الحكمة/, 'هاسيندا رأس الحكمة', 'hacienda-ras-el-hekma'],
  [/hacienda waters|هاسيندا ووترز/, 'هاسيندا ووترز', 'hacienda-waters'],
  [/hacienda blue|هاسيندا بلو/, 'هاسيندا بلو', 'hacienda-blue'],
  [/hacienda|هاسيندا/, 'هاسيندا رأس الحكمة', 'hacienda-ras-el-hekma'],
  [/palm hills alexandria|بالم هيلز الإسكندرية/, 'بالم هيلز الإسكندرية', 'palm-hills-alexandria'],
  [/grand valleys|جراند فاليز/, 'جراند فاليز ماونتن فيو', 'grand-valleys-mountain-view'],
  [/chillout|تشيل أوت/, 'تشيل أوت بارك ماونتن فيو', 'chillout-park-mountain-view'],
  [/crysta|كريستا/, 'كريستا ماونتن فيو', 'crysta-mountain-view'],
  [/hotel indigo|إنديجو/, 'هوتيل إنديجو ماونتن فيو رأس الحكمة', 'hotel-indigo-mountain-view'],
  [/mountain view 4\b|ماونتن فيو 4/, 'ماونتن فيو 4', 'mountain-view-4'],
  [/aliva/, 'أليفا ماونتن فيو', 'aliva-mountain-view'],
  [/icity october|icity أكتوبر/, 'ماونتن فيو آي سيتي أكتوبر', 'mountain-view-icity-october'],
  [/icity/, 'ماونتن فيو آي سيتي', 'mountain-view-icity'],
  [/mountain view ras el hekma|ماونتن فيو رأس الحكمة/, 'ماونتن فيو رأس الحكمة', 'mountain-view-ras-el-hekma'],
  [/creek view|كريك فيو/, 'ماونتن فيو كريك فيو', 'mountain-view-creek-view'],
  [/mountain view 1\.1|ماونتن فيو 1\.1|crown palace|كراون بالاس/, 'ماونتن فيو 1.1', 'mountain-view-1-1'],
  [/mountain view|ماونتن فيو|crown palace/, 'ماونتن فيو', 'mountain-view'],
  [/patio town|باتيو/, 'الباتيو تاون لافيستا', 'el-patio-town'],
  [/privado|بريفادو/, 'بريفادو مدينتي', 'privado-madinaty'],
  [/the place|mivida|ميفيدا/, 'ذا بليس ميفيدا', 'mivida-the-place'],
  [/cairo business park|cairo bus/, 'كايرو بيزنس بارك', 'cairo-business-park'],
];
const KINDS = [
  { re: /محل|shop/i, ar: 'محل تجاري', pl: 'محلات', en: 'shop' },
  { re: /عياد|clinic/i, ar: 'عيادة', pl: 'عيادات', en: 'clinic' },
  { re: /مكتب|مكاتب|office/i, ar: 'مكتب إداري', pl: 'مكاتب إدارية', en: 'office' },
  { re: /شاليه|chalet/i, ar: 'شاليه', pl: 'شاليهات', en: 'chalet' },
  { re: /استوديو|studio/i, ar: 'استوديو', pl: 'استوديوهات', en: 'studio' },
  { re: /آي فيلا|ivilla/i, ar: 'آي فيلا', pl: 'آي فيلا', en: 'ivilla' },
  { re: /توين|twin/i, ar: 'توين هاوس', pl: 'توين هاوس', en: 'twin-house' },
  { re: /تاون|townhouse|town house/i, ar: 'تاون هاوس', pl: 'تاون هاوس', en: 'townhouse' },
];
const BY_TYPE = {
  duplex: { ar: 'دوبلكس', pl: 'دوبلكسات', en: 'duplex' },
  penthouse: { ar: 'بنتهاوس', pl: 'بنتهاوس', en: 'penthouse' },
  villa: { ar: 'فيلا', pl: 'فيلات', en: 'villa' },
  office: { ar: 'مكتب إداري', pl: 'مكاتب إدارية', en: 'office' },
  apartment: { ar: 'شقة', pl: 'شقق', en: 'apartment' },
};

// New compounds can be added from content/compounds.json alone: give them "match" (a regex tested on the listing title) and they are recognised before the built-in list.
{
  const known = new Set(COMPOUNDS.map((c) => c[2]));
  const extra = Object.entries(C.compounds).filter(([slug, c]) => !known.has(slug) && c.match).map(([slug, c]) => { try { return [new RegExp(c.match, 'i'), c.nameAr || slug, slug]; } catch { console.log(`::warning::content/compounds.json: bad "match" regex for ${slug}`); return null; } }).filter(Boolean);
  COMPOUNDS.unshift(...extra);
}
const slugify = (s) => plain(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const hay = (p) => `${p.titleEn || ''} ${p.title || ''}`.toLowerCase();
// Unknown area: fall back to the first part of the listing's location ("Area - Compound") so a new area still gets its own page.
const withAreaName = (a) => (a && C.areas[a.en]?.nameAr ? { ...a, ar: C.areas[a.en].nameAr } : a);
const areaOf = (p) => withAreaName(AREAS.find((a) => a.re.test(`${p.location || ''} ${p.locationEn || ''}`)) || (() => {
  const ar = plain(String(p.location || '').split(' - ')[0]), en = slugify(String(p.locationEn || '').split(' - ')[0]);
  return en ? { ar: ar || en, en, q: ar } : { ar: plain(p.location) || 'مصر', en: 'egypt' };
})());
// Unknown compound: use the last part of the location when it looks like a project name (not the area itself, a km marker or a plot code).
const compoundOf = (p) => {
  const c = COMPOUNDS.find(([re]) => re.test(hay(p))); if (c) return { ar: C.compounds[c[2]]?.nameAr || c[1], en: c[2] };
  const ar = String(p.location || '').split(' - '), en = String(p.locationEn || '').split(' - ');
  if (ar.length < 2 || en.length < 2) return null;
  const nAr = plain(ar[ar.length - 1]), nEn = plain(en[en.length - 1]), slug = slugify(nEn);
  if (!slug || /^(km|kilo|r\d|new cairo|fifth settlement|north coast|6th of october|sheikh zayed|new zayed|new capital|new administrative capital|mostakbal city|madinaty|mokattam|alexandria|ras el hekma)\b/i.test(nEn) || /الكيلو|كيلو/.test(nAr)) return null;
  return { ar: nAr, en: slug };
};
const kindOf = (p) => KINDS.find((k) => k.re.test(`${p.category || ''} ${p.type === 'office' ? 'office' : ''} ${p.title || ''}`.slice(0, 80))) || BY_TYPE[p.type] || BY_TYPE.apartment;
const payOf = (p) => {
  const t = `${p.title || ''} ${p.description || ''}`;
  if (/استلام فوري|ready to move|\bRTM\b/i.test(t)) return 'استلام فوري';
  if (/تقسيط|أقساط|قسط|installment/i.test(t)) return 'بالتقسيط';
  return '';
};

// ---------- facts read from each listing's own text (only what the listing itself says) ----------
const unitText = (p) => [p.title, p.titleEn, ...String(p.description || '').split('\n').filter((l) => !/^\s*(🏡|📍|📞|⚠️)/.test(l))].join('\n');
const AR_MONTHS = { 'يناير': 1, 'فبراير': 2, 'مارس': 3, 'أبريل': 4, 'ابريل': 4, 'مايو': 5, 'يونيو': 6, 'يوليو': 7, 'أغسطس': 8, 'اغسطس': 8, 'سبتمبر': 9, 'أكتوبر': 10, 'اكتوبر': 10, 'نوفمبر': 11, 'ديسمبر': 12 };
const MONTH_AR = ['', 'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const MONTH_EN = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DATE_RE = new RegExp(`(\\d{1,2})\\s+(${Object.keys(AR_MONTHS).join('|')})\\s+(20\\d\\d)`, 'g');
const srcLineOf = (p) => plain((String(p.description || '').split('\n').find((l) => /المصدر:/.test(l)) || '').replace(/^\s*•\s*/, '').replace(/^المصدر:\s*/, ''));
const srcDateOf = (p) => { const all = [...srcLineOf(p).matchAll(DATE_RE)]; if (!all.length) return null; const m = all[all.length - 1]; return { d: +m[1], m: AR_MONTHS[m[2]], y: +m[3], k: +m[3] * 10000 + AR_MONTHS[m[2]] * 100 + +m[1] }; };
const latestSrc = (list) => list.map(srcDateOf).filter(Boolean).sort((x, y) => y.k - x.k)[0] || null;
const monthAr = (d) => d ? `${MONTH_AR[d.m]} ${d.y}` : '';
const monthEn = (d) => d ? `${MONTH_EN[d.m]} ${d.y}` : '';
const dayAr = (d) => d ? `${d.d} ${MONTH_AR[d.m]} ${d.y}` : '';
const finishingOf = (p) => { const t = unitText(p); if (/نصف تشطيب|نص تشطيب|semi[- ]?finished/i.test(t)) return 'نصف تشطيب'; if (/متشطب|كاملة? التشطيب|تشطيب كامل|fully[- ]?finished/i.test(t)) return 'متشطبة بالكامل'; return ''; };
const deliveryOf = (p) => { const t = unitText(p); if (/استلام فوري|ready[- ]to[- ]move|\bRTM\b/i.test(t)) return 'استلام فوري'; const m = t.match(/استلام\s+(?:خلال|بعد|في|من|سنة|عام)\s+[^\n–،.!(]{1,40}/); return m ? plain(m[0]).replace(/\s+(حسب|و)$/, '') : ''; };
// Down payment and installment years, read as a pair from the payment line (💳) so that
// "بدون مقدم على 7 سنين أو 15% مقدم على 10 سنين" gives 0% / 7 years, not 0% / 10.
// Keyword lines (🔎) are ignored; "السعر ... بنظام N سنين" fixes the years the shown price is based on.
const PLAN_SKIP = /^\s*(🏡|📍|📞|⚠️|🔎)/;
const PLAN_DN = /(بدون مقدم|\b0% down|مقدم\s*0\s*%)|(?:مقدم|حجز)\s*(?:يبدأ من\s*|من\s*)?(\d+(?:\.\d+)?)\s*%|(\d+(?:\.\d+)?)\s*%\s*(?:مقدم|down)|مقدم\s*(?:يبدأ من\s*)?(\d+(?:\.\d+)?)?\s*(ألف|الف|مليون)/i;
const PLAN_YR = /(?:على|حتى|لمدة|لحد|يوصل\s*لـ?|تقسيط|أقساط|اقساط|حوالي)\s*(\d{1,2}(?:\.5)?(?:\s*(?:أو|و|،|-)\s*\d{1,2}(?:\.5)?)*)\s*(?:سنين|سنوات|سنة|سنه)/g;
const planCache = new Map();
const planOf = (p) => {
  if (planCache.has(p)) return planCache.get(p);
  const price = Number(p.price) || 0;
  const L = [p.title, p.titleEn, ...String(p.description || '').split('\n').filter((l) => !PLAN_SKIP.test(l))].filter(Boolean), t = L.join('\n'), PAYLINE = (l) => l.includes('💳') || /أنظمة السداد|نظام السداد|خطة السداد|نظام الدفع/.test(l), pay = L.filter(PAYLINE).join('\n');
  const dOf = (m) => { if (m[1]) return '0%'; if (m[2] || m[3]) return (m[2] || m[3]) + '%'; const amt = Number(m[4] || 1) * (/مليون/.test(m[5]) ? 1e6 : 1e3); downAmt = amt; return price ? `${m[4] ? m[4] + ' ' : ''}${m[5]} جنيه (حوالي ${Math.round(amt / price * 1000) / 10}%)` : ''; };
  const yMax = (s) => { const ys = (s.match(/\d+(?:\.5)?/g) || []).map(Number).filter((n) => n > 0 && n <= 15); return ys.length ? Math.max(...ys) : 0; };
  const allY = (s) => { const ys = [...s.matchAll(PLAN_YR)].map((m) => yMax(m[1])).filter(Boolean); return ys.length ? Math.max(...ys) : 0; };
  let d = '', y = 0, downAmt = 0;
  if (pay) {
    const m = pay.match(PLAN_DN);
    if (m) { d = dOf(m); const rest = pay.slice(m.index + m[0].length); const ym = [...rest.matchAll(PLAN_YR)][0]; if (ym) y = yMax(ym[1]); }
    if (!y) y = allY(pay);
  }
  if (!d) { const m = t.match(PLAN_DN); if (m) d = dOf(m); }
  // Delivery lines ("الاستلام: حوالي 4 سنين") are not installment terms.
  if (!y) y = allY(L.filter((l) => !/استلام|تسليم|delivery/i.test(l) || PAYLINE(l) || /تقسيط|أقساط|اقساط|قسط|installment/i.test(l)).join('\n'));
  const b = t.match(/(?:السعر|الأسعار|أسعار)[^\n]{0,60}?ببنظام\s*(\d{1,2}(?:\.5)?)\s*(?:سنين|سنوات|سنة)/);
  if (b && +b[1] > 0 && +b[1] <= 15) y = +b[1];
  const r = { d, y, downAmt: downAmt && price ? downAmt : 0 }; planCache.set(p, r); return r;
};
const downOf = (p) => planOf(p).d;
const yearsOf = (p) => planOf(p).y;
const isResale = (p) => /ريسيل|resale|re-sale|إعادة بيع/i.test(unitText(p));
const yrsTxt = (n) => (n > 10 || n % 1 ? `${n} سنة` : `${n} سنين`);
const bedsTxt = (n) => { n = Number(n) || 0; return n === 1 ? 'غرفة' : n === 2 ? 'غرفتين' : n > 2 ? `${n} غرف` : ''; };
const NO_ROOMS = ['shop', 'clinic', 'office', 'studio'];
const ppmOf = (p) => (Number(p.area) > 0 && Number(p.price) > 0) ? Math.round(Number(p.price) / Number(p.area)) : 0;
const minPpm = (list) => { const v = list.map(ppmOf).filter(Boolean); return v.length ? Math.min(...v) : 0; };

const FEATURES = [
  [/garden|جاردن|حديقة/i, 'بجاردن'],
  [/lagoon|لاجون/i, 'على اللاجون'],
  [/on (the )?mokattam corniche|directly on .*corniche/i, 'على الكورنيش'],
  [/\broof\b|روف/i, 'روف'],
  [/ground|أرضي/i, 'أرضي'],
  [/landscape|لاندسكيب/i, 'بفيو لاندسكيب'],
  [/fully finished|متشطب/i, 'متشطب'],
];
const featureOf = (p) => { const t = `${p.titleEn || ''} ${p.title || ''}`; const f = FEATURES.find(([re]) => re.test(t)); return f ? f[1] : ''; };
const LIMIT = 64;
const buildSeo = (p, extra = '') => {
  const k = kindOf(p), a = areaOf(p), c = compoundOf(p), pay = payOf(p);
  const size = p.area && !['shop', 'clinic', 'office'].includes(k.en) ? ` ${p.area} متر` : '';
  // Adjectives agree with the unit noun: "عيادة متشطبة"، "شقة أرضية"، but "مكتب متشطب".
  const fem = /ة$|فيلا/.test(k.ar);
  const x = extra ? ' ' + (fem ? String(extra).replace(/^متشطب$/, 'متشطبة').replace(/^أرضي$/, 'أرضية') : extra) : '';
  const cc = c ? ' – ' + c.ar : '', pp = pay ? ' ' + pay : '';
  const bb = Number(p.beds) > 0 && !NO_ROOMS.includes(k.en) && !String(extra).includes('غرف') ? ' ' + bedsTxt(p.beds) : '';
  const variants = [
    `${k.ar}${bb}${size}${x} للبيع في ${a.ar}${cc}${pp}`,
    `${k.ar}${bb}${size}${x} للبيع في ${a.ar}${cc}`,
    c ? `${k.ar}${bb}${size}${x} للبيع في ${c.ar}${pp}` : '',
    c ? `${k.ar}${bb}${size}${x} للبيع في ${c.ar}` : '',
    `${k.ar}${size}${x} للبيع في ${a.ar}${cc}${pp}`,
    `${k.ar}${x} للبيع في ${a.ar}${cc}${pp}`,
    `${k.ar}${size}${x} للبيع في ${a.ar}${cc}`,
    `${k.ar}${x} للبيع في ${a.ar}${cc}`,
  ];
  return variants.find((v) => v && v.length <= LIMIT) || variants[variants.length - 1];
};
// Give every page a unique title: add a distinguishing feature, then bedrooms, then price.
const SEO = new Map();
{
  const groups = new Map();
  for (const p of props) { const t = buildSeo(p); if (!groups.has(t)) groups.set(t, []); groups.get(t).push(p); }
  for (const [t, list] of groups) {
    if (list.length === 1) { SEO.set(list[0].id, t); continue; }
    const used = new Set();
    for (const p of list) {
      const tries = [featureOf(p), finishingOf(p) === 'نصف تشطيب' ? 'نصف تشطيب' : '', `بـ${(Number(p.price) / 1e6).toFixed(1).replace(/\.0$/, '')} مليون`];
      let pick = t;
      for (const e of tries) { if (!e) continue; const v = buildSeo(p, e); if (!used.has(v)) { pick = v; break; } }
      used.add(pick); SEO.set(p.id, pick);
    }
  }
}
const seoTitleOf = (p) => SEO.get(p.id) || buildSeo(p);

const slugOf = (p) => {
  const k = kindOf(p), a = areaOf(p), c = compoundOf(p);
  const size = p.area ? `-${Math.round(p.area)}m` : '';
  return [k.en, 'for-sale', a.en, c ? c.en : '', ].filter(Boolean).join('-') + size + '-' + p.id;
};
const oldSlugOf = (p) => {
  const base = plain(p.titleEn || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
  return (base ? base + '-' : '') + p.id;
};
const urlOf = (p) => `${SITE}/${OUT_DIR}/${slugOf(p)}.html`;

// ---------- layout ----------
const head = (title, desc, canonical, image, extra = '') => `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
${image ? `<meta property="og:image" content="${esc(image)}">` : ''}
<meta property="og:site_name" content="Ascend Real Estate">
<meta property="og:locale" content="ar_EG">
<meta name="twitter:card" content="summary_large_image">
${extra}
<link rel="stylesheet" href="/assets/site.css">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700&display=swap" rel="stylesheet">
<style>body{font-family:'Cairo',sans-serif;background:#0b0f0d;color:#e8ece9}.g{color:#22e584}.bg-g{background:#22e584}</style>
<script src="/ascend-lead.js" defer></script>
</head>`;

const nav = `<header class="border-b border-white/10"><div class="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
<a href="/" class="text-2xl font-bold g">ASCEND</a>
<nav class="flex gap-4 text-sm"><a href="/" class="hover:underline">الرئيسية</a><a href="/${OUT_DIR}/" class="hover:underline">عقارات للبيع</a><a href="/guides/" class="hover:underline">أدلة الشراء</a><a href="/about/" class="hover:underline">من نحن</a><a href="/en/properties/" class="hover:underline" lang="en">English</a></nav>
</div></header>`;

const alt = (ar, en) => en ? `<link rel="alternate" hreflang="ar-EG" href="${ar}">
<link rel="alternate" hreflang="en" href="${en}">
<link rel="alternate" hreflang="x-default" href="${ar}">` : '';
const footerCompact = () => `<footer class="border-t border-white/10 mt-12"><div class="max-w-5xl mx-auto px-4 py-6 text-sm text-white/60 leading-7">
<p>Ascend Real Estate · <a href="tel:+${PHONE}" class="hover:underline">01004104887</a> · سجل تجاري ${BIZ.cr} · <a href="/about/" class="hover:underline">من نحن وفروعنا</a> · <a href="https://g.page/r/CWK9CUqVOxRBEBM/review" target="_blank" rel="noopener" class="g hover:underline">قيّم تجربتك على جوجل</a></p>
</div></footer>`;
const footer = (extra = '') => `<footer class="border-t border-white/10 mt-12"><div class="max-w-5xl mx-auto px-4 py-6 text-sm text-white/60 leading-7">
${extra}
<p>Ascend Real Estate · <a href="tel:+${PHONE}" class="hover:underline">01004104887</a> · <a href="mailto:sales@ascendrealestates.com" class="hover:underline">sales@ascendrealestates.com</a></p>
<p>${BIZ.nameAr} · سجل تجاري ${BIZ.cr} (${BIZ.crOffice}) · رقم التسجيل الضريبي ${BIZ.tax} · <a href="/about/" class="hover:underline">من نحن</a></p>
<p>فروعنا: ${BIZ.offices.map((o) => `${o.name.replace('المقر الرئيسي المسجل – ', 'المقر الرئيسي: ')} (${officeLine(o)})`).join(' · ')}</p>
<p><a href="https://g.page/r/CWK9CUqVOxRBEBM/review" target="_blank" rel="noopener" class="g hover:underline">⭐ قيّم تجربتك مع Ascend على جوجل</a> · <a href="https://g.page/r/CWK9CUqVOxRBEBQ" target="_blank" rel="noopener" class="hover:underline">تقييمات عملائنا على خرائط جوجل</a> · <a href="https://www.facebook.com/ascendrealestate369" target="_blank" rel="noopener" class="hover:underline">صفحتنا على فيسبوك</a> · <a href="https://www.youtube.com/channel/UCu-PrpJesu5clMSxsSlV12A" target="_blank" rel="noopener" class="hover:underline">قناتنا على يوتيوب</a> · <a href="https://www.instagram.com/ascendrealestates/" target="_blank" rel="noopener" class="hover:underline">إنستجرام</a> · <a href="https://www.tiktok.com/@ascendrealestates" target="_blank" rel="noopener" class="hover:underline">تيك توك</a></p>
</div></footer>`;

const crumbs = (items) => `<nav class="text-sm text-white/60 mb-4" aria-label="breadcrumb">${items.map((it, i) => i < items.length - 1 ? `<a href="${it.href}" class="hover:underline">${esc(it.name)}</a> › ` : `<span>${esc(it.name)}</span>`).join('')}</nav>
${ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: SITE + it.href })) })}`;

const card = (p) => `<a href="/${OUT_DIR}/${slugOf(p)}.html" class="block rounded-xl border border-white/10 overflow-hidden hover:border-white/30">
<img src="${esc(img(p.img || (p.images || [])[0] || ''))}" alt="${esc(seoTitleOf(p))}" width="400" height="192" class="w-full h-48 object-cover" loading="lazy" decoding="async">
<div class="p-4"><h3 class="font-bold mb-1">${esc(seoTitleOf(p))}</h3><p class="text-sm text-white/60">${esc(p.location)}</p><p class="g font-bold mt-2">يبدأ من ${money(p.price)} جنيه</p>${(() => { const pl = payPlanOf(p, downOf(p), yearsOf(p)); return pl ? `<p class="text-sm text-white/80 mt-1">مقدم ${pl.pct}% · قسط حوالي ${money(pl.monthly)} جنيه/شهر</p>` : ''; })()}</div></a>`;

const chip = (href, text) => `<a href="${href}" class="border border-white/20 rounded-full px-4 py-1 text-sm hover:border-white/50">${esc(text)}</a>`;
const kindsPhrase = (list) => {
  const cnt = new Map(); for (const p of list) { const k = kindOf(p).pl; cnt.set(k, (cnt.get(k) || 0) + 1); }
  const pls = [...cnt.entries()].sort((x, y) => y[1] - x[1]).map((e) => e[0]).slice(0, 3);
  return pls.length > 1 ? pls.slice(0, -1).join(' و') + ' و' + pls[pls.length - 1] : pls[0];
};

// ---------- clean output dir ----------
fs.mkdirSync(OUT_DIR, { recursive: true });
const PREV_FILES = [...(fs.existsSync(OUT_DIR) ? fs.readdirSync(OUT_DIR) : []), 'ivilla-for-sale-new-cairo-mountain-view-1-1-245m-1792617970371.html'];
for (const f of fs.readdirSync(OUT_DIR)) fs.rmSync(path.join(OUT_DIR, f), { recursive: true, force: true });

// ---------- groupings ----------
const areas = new Map(), compounds = new Map();
for (const p of props) {
  const a = areaOf(p), c = compoundOf(p);
  if (!areas.has(a.en)) areas.set(a.en, { ...a, list: [] });
  areas.get(a.en).list.push(p);
  if (c) {
    if (!compounds.has(c.en)) compounds.set(c.en, { ...c, area: a, list: [] });
    compounds.get(c.en).list.push(p);
  }
}

// ---------- developers and filter pages (type × area, ready-to-move, installments) ----------
// Developer of each compound: the "developer" field in content/compounds.json wins; this regex list is the fallback for compounds without content.
const DEVELOPERS = [
  { en: 'mountain-view', ar: 'ماونتن فيو', enName: 'Mountain View', re: /mountain-view|^aliva|icity/ },
  { en: 'palm-hills', ar: 'بالم هيلز', enName: 'Palm Hills Developments', re: /palm-hills|^hacienda|^capital-gardens|^97-hills|^village-de-la-capitale/ },
  { en: 'hyde-park', ar: 'هايد بارك', enName: 'Hyde Park Developments', re: /^hyde-park/ },
  { en: 'la-vista', ar: 'لافيستا', enName: 'La Vista', re: /^el-patio/ },
  { en: 'talaat-moustafa', ar: 'طلعت مصطفى', enName: 'Talaat Moustafa Group', re: /^privado/ },
  { en: 'emaar-misr', ar: 'إعمار مصر', enName: 'Emaar Misr', re: /^mivida/ },
  { en: 'modon', ar: 'مدن القابضة', enName: 'Modon Holding', re: /^wadi-yemm/ },
  { en: 'ghoneim-developments', ar: 'الغنيم للتطوير العقاري GDG', enName: 'Ghoneim Developments Group', re: /^the-novelist|^the-one-mall/ },
  { en: 'misr-italia', ar: 'مصر إيطاليا', enName: 'Misr Italia Properties', re: /^cairo-business-park/ },
];
const devMeta = (slug) => { const k = C.developers[slug], d = DEVELOPERS.find((x) => x.en === slug); return { en: slug, ar: k?.nameAr || d?.ar || slug, enName: k?.nameEn || d?.enName || slug }; };
const devSlugOfCompound = (cEn) => C.compounds[cEn]?.developer || DEVELOPERS.find((d) => d.re.test(cEn))?.en || '';
const devOf = (p) => { const c = compoundOf(p); const s = c ? devSlugOfCompound(c.en) : ''; return s ? devMeta(s) : null; };
const FAMILIES = [
  { en: 'apartments', pl: 'شقق', kinds: ['apartment', 'studio', 'duplex', 'penthouse'] },
  { en: 'villas', pl: 'فيلات', kinds: ['villa', 'twin-house', 'townhouse', 'ivilla'] },
  { en: 'chalets', pl: 'شاليهات', kinds: ['chalet'] },
  { en: 'offices', pl: 'مكاتب إدارية', kinds: ['office'] },
  { en: 'shops', pl: 'محلات وعيادات', kinds: ['shop', 'clinic'] },
];
const familyOf = (p) => FAMILIES.find((f) => f.kinds.includes(kindOf(p).en)) || FAMILIES[0];
const textOf = (p) => `${p.title || ''} ${p.titleEn || ''} ${p.description || ''}`;
// Ready to move: read from the title and the unit's own lines. Search-phrase lines (🔎), project blurbs ("ليه ...") and lists of other units
// ("📋 المتاح في ...") mention "استلام فوري" for units that are not ready, so they are skipped.
const isRTM = (p) => { const re = /استلام فوري|ready to move|ready-to-move|\bRTM\b/i; return re.test(`${p.title || ''} ${p.titleEn || ''}`) || String(p.description || '').split('\n').filter((l) => !/🔎|كلمات بحث|بيدور عليها|ليه |📋 المتاح في/.test(l)).some((l) => re.test(l)); };
const isInst = (p) => /تقسيط|أقساط|قسط|installment|down ?payment|مقدم/i.test(textOf(p));
const MIN_FILTER = 2;
// Each filter page: { dir, list, h1, kw (main keyword), parent: {name, href}, kind }
const filters = [];
// Fewer than 3 real listings: the page stays reachable (no 404 for old links) but is noindex and left out of the sitemap.
const addFilter = (f) => { if (f.list.length >= MIN_FILTER && f.list.length < f.parentSize) { f.noindex = f.list.length < MIN_INDEX; filters.push(f); } };
for (const a of areas.values()) {
  const pHref = `/${OUT_DIR}/${a.en}/`;
  for (const fam of FAMILIES) {
    const list = a.list.filter((p) => familyOf(p) === fam);
    addFilter({ dir: `${a.en}/${fam.en}`, list, parentSize: a.list.length, kw: `${fam.pl} للبيع في ${a.ar}`, area: a, fam, parent: { name: `عقارات للبيع في ${a.ar}`, href: pHref } });
  }
  {
    const apts = a.list.filter((p) => familyOf(p).en === 'apartments');
    const aptPage = filters.some((g) => g.dir === `${a.en}/apartments`);
    for (const n of [1, 2, 3, 4]) {
      const list = apts.filter((p) => (n < 4 ? Number(p.beds) === n : Number(p.beds) >= 4));
      const label = n === 1 ? 'شقق غرفة واحدة' : n === 2 ? 'شقق غرفتين' : n === 3 ? 'شقق 3 غرف' : 'شقق 4 غرف وأكثر';
      addFilter({ dir: `${a.en}/apartments/${n}-bedroom`, list, parentSize: apts.length, kw: `${label} للبيع في ${a.ar}`, chip: label, area: a, beds: n, parent: aptPage ? { name: `شقق للبيع في ${a.ar}`, href: `/${OUT_DIR}/${a.en}/apartments/` } : { name: `عقارات للبيع في ${a.ar}`, href: pHref } });
    }
  }
  {
    // Clinics get their own page once an area has enough of them ("عيادات للبيع في التجمع الخامس").
    const shopPage = filters.some((g) => g.dir === `${a.en}/shops`);
    addFilter({ dir: `${a.en}/clinics`, list: a.list.filter((p) => kindOf(p).en === 'clinic'), parentSize: a.list.length, kw: `عيادات للبيع في ${a.ar}`, chip: 'عيادات', area: a, parent: shopPage ? { name: `محلات وعيادات للبيع في ${a.ar}`, href: `/${OUT_DIR}/${a.en}/shops/` } : { name: `عقارات للبيع في ${a.ar}`, href: pHref } });
  }
  addFilter({ dir: `${a.en}/finished`, list: a.list.filter((p) => finishingOf(p) === 'متشطبة بالكامل'), parentSize: a.list.length + 1, kw: `عقارات متشطبة بالكامل للبيع في ${a.ar}`, chip: 'متشطبة بالكامل', area: a, parent: { name: `عقارات للبيع في ${a.ar}`, href: pHref } });
  addFilter({ dir: `${a.en}/resale`, list: a.list.filter(isResale), parentSize: a.list.length + 1, kw: `عقارات ريسيل للبيع في ${a.ar}`, chip: 'ريسيل', area: a, parent: { name: `عقارات للبيع في ${a.ar}`, href: pHref } });
  addFilter({ dir: `${a.en}/ready-to-move`, list: a.list.filter(isRTM), parentSize: a.list.length + 1, kw: `عقارات استلام فوري في ${a.ar}`, area: a, pay: 'rtm', parent: { name: `عقارات للبيع في ${a.ar}`, href: pHref } });
  addFilter({ dir: `${a.en}/installments`, list: a.list.filter(isInst), parentSize: a.list.length + 1, kw: `${kindsPhrase(a.list)} للبيع في ${a.ar} بالتقسيط`, area: a, pay: 'inst', parent: { name: `عقارات للبيع في ${a.ar}`, href: pHref } });
}
// Unit type inside one compound ("شقق للبيع في هايد بارك", "شاليهات للبيع في ماونتن فيو رأس الحكمة"):
// the query pattern Nawy, Aqarmap and Bayut rank with. Only when the compound mixes types, so the page is never a copy of the compound page.
for (const c of compounds.values()) {
  for (const fam of FAMILIES) {
    const list = c.list.filter((p) => familyOf(p) === fam);
    addFilter({ dir: `${c.en}/${fam.en}`, list, parentSize: c.list.length, kw: `${fam.pl} للبيع في ${c.ar}`, chip: fam.pl, compound: c, fam, parent: { name: c.ar, href: `/${OUT_DIR}/${c.en}/` } });
  }
}
for (const fam of FAMILIES) {
  addFilter({ dir: fam.en, list: props.filter((p) => familyOf(p) === fam), parentSize: props.length, kw: `${fam.pl} للبيع في مصر`, fam, parent: { name: 'عقارات للبيع', href: `/${OUT_DIR}/` } });
}
addFilter({ dir: 'ready-to-move', list: props.filter(isRTM), parentSize: props.length + 1, kw: 'عقارات استلام فوري للبيع', pay: 'rtm', parent: { name: 'عقارات للبيع', href: `/${OUT_DIR}/` } });
addFilter({ dir: 'installments', list: props.filter(isInst), parentSize: props.length + 1, kw: 'شقق وفيلات للبيع بالتقسيط', pay: 'inst', parent: { name: 'عقارات للبيع', href: `/${OUT_DIR}/` } });
// Sub-areas inside an area hub (pages only when listings mention them).
const SUB_AREAS = [
  { parent: 'north-coast', en: 'ras-el-hekma', ar: 'رأس الحكمة', re: /رأس الحكمة|راس الحكمة|ras el[- ]?hekma|ras al[- ]?hikma/i },
];
for (const sa of SUB_AREAS) {
  const a = areas.get(sa.parent); if (!a) continue;
  addFilter({ dir: `${sa.parent}/${sa.en}`, list: a.list.filter((p) => sa.re.test(textOf(p))), parentSize: a.list.length + 1, kw: `عقارات للبيع في ${sa.ar}`, area: a, sub: sa, guide: sa.en, parent: { name: `عقارات للبيع في ${a.ar}`, href: `/${OUT_DIR}/${a.en}/` } });
}
// Sourced area guides (every number has its source link).
const GUIDES = {
  'ras-el-hekma': {
    h: 'مشروع رأس الحكمة: ليه المنطقة دي عليها طلب استثماري',
    p: [
      'في فبراير 2024 وقّعت الحكومة المصرية مع صندوق ADQ من أبوظبي اتفاق استثمار بإجمالي 35 مليار دولار، منها 24 مليار دولار مقابل حقوق تطوير منطقة رأس الحكمة، والحكومة المصرية محتفظة بحصة 35% في المشروع.',
      'المنطقة على ساحل البحر المتوسط على بعد حوالي 350 كم شمال غرب القاهرة، والمشروع مخطط على مساحة أكبر من 170 مليون متر مربع ويشمل منشآت سياحية ومنطقة حرة ومنطقة استثمارية، والتقديرات الرسمية إنه يجذب استثمارات تصل لحوالي 150 مليار دولار.',
    ],
    src: [['المكتب الإعلامي لحكومة أبوظبي – فبراير 2024', 'https://www.mediaoffice.abudhabi/en/economy/adq-led-consortium-to-invest-usd35bn-in-egypt/'], ['The National – مايو 2024', 'https://www.thenationalnews.com/business/economy/2024/05/15/egypt-receives-14bn-tranche-from-uae-to-develop-ras-al-hekma']],
  },
  'new-capital': {
    h: 'العاصمة الإدارية الجديدة بالأرقام',
    p: [
      'العاصمة الإدارية الجديدة مخطط لها على مساحة 170 ألف فدان (حوالي 700 كم²) تتنفذ على 3 مراحل، والمرحلة الأولى مساحتها 40 ألف فدان، ومن المخطط إنها تستوعب حوالي 6.5 مليون نسمة عند اكتمالها.',
      'المدينة على بعد حوالي 45 كم من وسط القاهرة، وقريبة من مدن شرق القاهرة زي القاهرة الجديدة والشروق وبدر.',
    ],
    src: [['الوطن – تصريحات وزير الإسكان', 'https://www.elwatannews.com/news/details/2353031'], ['سكاي نيوز عربية', 'https://www.skynewsarabia.com/middle-east/1599472'], ['العين الإخبارية', 'https://al-ain.com/video/new-administrative-capital-the-dream-egypt']],
  },
};
GUIDES['north-coast'] = { ...GUIDES['ras-el-hekma'], h: 'الاستثمار في الساحل الشمالي ورأس الحكمة' };
const guideHtml = (key) => {
  const g = GUIDES[key]; if (!g) return '';
  return `<section class="border-t border-white/10 pt-8 mt-10 leading-8">
<h2 class="text-xl font-bold mb-3">${esc(g.h)}</h2>
${g.p.map((x) => `<p class="text-white/80 mb-4">${esc(x)}</p>`).join('\n')}
${/ras-el-hekma|north-coast/.test(key) ? '<p class="mb-3"><a class="g hover:underline" href="/guides/ras-el-hekma-investment-2026/">اقرأ دليل الاستثمار في رأس الحكمة كامل</a></p>' : ''}
<p class="text-sm text-white/50">المصادر: ${g.src.map(([t, u]) => `<a href="${u}" rel="nofollow noopener" target="_blank" class="hover:underline">${esc(t)}</a>`).join(' · ')}</p>
</section>`;
};
const filterByDir = new Map(filters.map((f) => [f.dir, f]));

// ---------- related searches: commercial keywords as internal links (keyword = anchor text, target = the page built for it) ----------
const idxC = (c) => !!C.compounds[c.en]?.ar || c.list.length >= MIN_INDEX;
const fpage = (dir) => { const f = filterByDir.get(dir); return f && !f.noindex ? `/${OUT_DIR}/${dir}/` : ''; };
const famMain = (list) => { const n = new Map(); for (const p of list) { const f = familyOf(p); n.set(f, (n.get(f) || 0) + 1); } return [...n.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || FAMILIES[0]; };
const relAr = ({ c, a, d, fam, beds, self, max = 14 }) => {
  const out = [], add = (href, text) => { if (href && href !== self && !out.some((x) => x.text === text)) out.push({ href, text }); };
  fam = fam || famMain(c ? c.list : a ? a.list : props);
  if (c) {
    add(fpage(`${c.en}/${fam.en}`) || (idxC(c) ? `/${OUT_DIR}/${c.en}/` : ''), `${fam.pl} للبيع في ${c.ar}`);
    for (const g of FAMILIES) if (g !== fam) add(fpage(`${c.en}/${g.en}`), `${g.pl} للبيع في ${c.ar}`);
    if (idxC(c)) { add(`/${OUT_DIR}/${c.en}/`, `أسعار ${c.ar} ${YEAR}`); add(`/${OUT_DIR}/${c.en}/`, `${pre(c)}${c.ar} بالتقسيط`); add(`/${OUT_DIR}/${c.en}/`, `سعر المتر في ${c.ar}`); }
  }
  if (a) {
    add(fpage(`${a.en}/${fam.en}`), `${fam.pl} للبيع في ${a.ar}`);
    add(fpage(`${a.en}/installments`), `عقارات للبيع في ${a.ar} بالتقسيط`);
    add(fpage(`${a.en}/ready-to-move`), `عقارات استلام فوري في ${a.ar}`);
    const nb = Number(beds) >= 4 ? 4 : Number(beds); if (fam.en === 'apartments' && nb > 0) add(fpage(`${a.en}/apartments/${nb}-bedroom`), `${nb === 1 ? 'شقق غرفة واحدة' : nb === 2 ? 'شقق غرفتين' : nb === 3 ? 'شقق 3 غرف' : 'شقق 4 غرف وأكثر'} للبيع في ${a.ar}`);
    add(fpage(`${a.en}/finished`), `عقارات متشطبة بالكامل للبيع في ${a.ar}`);
    add(fpage(`${a.en}/resale`), `عقارات ريسيل للبيع في ${a.ar}`);
  }
  if (d) add(`/${OUT_DIR}/developers/${d.en}/`, `مشروعات ${d.ar} ${YEAR}`);
  if (a) for (const o of [...compounds.values()].filter((o) => o.area.en === a.en && (!c || o.en !== c.en) && idxC(o)).sort((x, y) => y.list.length - x.list.length).slice(0, 6)) {
    const g = famMain(o.list); add(fpage(`${o.en}/${g.en}`) || `/${OUT_DIR}/${o.en}/`, `${g.pl} للبيع في ${o.ar}`);
  }
  return out.slice(0, max);
};
const relHtmlAr = (items) => items.length ? `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-lg font-bold mb-3">عمليات بحث مرتبطة</h2><div class="flex flex-wrap gap-2">${items.map((x) => chip(x.href, x.text)).join('')}</div></section>` : '';
const partnersOf = (cEn) => (C.compounds[cEn]?.partners || []);
const devGroups = (() => { const m = new Map(); const add = (d, p) => { if (!m.has(d.en)) m.set(d.en, { ...d, list: [] }); m.get(d.en).list.push(p); }; for (const p of props) { const d = devOf(p); if (d) add(d, p); const c = compoundOf(p); for (const ps of c ? partnersOf(c.en) : []) add(devMeta(ps), p); } return [...m.values()].sort((x, y) => y.list.length - x.list.length); })();
const devCompounds = (d) => [...compounds.values()].filter((c) => devSlugOfCompound(c.en) === d.en || partnersOf(c.en).includes(d.en));

// ---------- English versions exist only where the listing has a real English description ----------
const EN_DIR = 'en/properties';
const hasEn = (p) => plain(p.descriptionEn).length > 80;
const enAreaSet = new Set([...areas.values()].filter((a) => a.list.some(hasEn)).map((a) => a.en));
const enCompSet = new Set([...compounds.values()].filter((c) => c.list.some(hasEn)).map((c) => c.en));
const enUrlOf = (p) => `${SITE}/${EN_DIR}/${slugOf(p)}.html`;
// An area / compound / developer page has an English version when its content has an "en" block (always indexable),
// or (areas and compounds only) when some of its listings have English descriptions (indexable only in EN_INDEX_AREAS).
const hasArEntity = (kind, slug) => !!C[kind][slug]?.ar;
const EN_ENTITY = {
  areas: (a) => ({ exists: !!C.areas[a.en]?.en || enAreaSet.has(a.en), index: (!!C.areas[a.en]?.en && hasArEntity('areas', a.en)) || (enAreaSet.has(a.en) && EN_INDEX_AREAS.has(a.en)) }),
  compounds: (c) => ({ exists: !!C.compounds[c.en]?.en || enCompSet.has(c.en), index: (!!C.compounds[c.en]?.en && hasArEntity('compounds', c.en)) || (enCompSet.has(c.en) && EN_INDEX_AREAS.has(c.area.en)) }),
  developers: (d) => ({ exists: !!C.developers[d.en]?.en, index: !!C.developers[d.en]?.en && hasArEntity('developers', d.en) }),
};
const enEntityUrl = (kind, x) => `${SITE}/${EN_DIR}/${kind === 'developers' ? 'developers/' : ''}${x.en}/`;

// ---------- unique numbers for each unit: payment example + comparison with the other units in the same project ----------
const pctOf = (dn) => { const s = String(dn || ''); const m = s.match(/(\d+(?:\.\d+)?)\s*%/); return m ? Number(m[1]) : (/بدون مقدم/.test(s) ? 0 : null); };
const downAmountOf = (p) => { const pct = pctOf(downOf(p)); const price = Number(p.price) || 0; return pct !== null && pct > 0 && price ? Math.round(price * pct / 100) : null; };
// Contextual links to key search pages, shown only where they are relevant: units and projects that qualify for a low down payment,
// and pages about the same area, the same developer or the same kind of coast.
const COAST = new Set(['ain-sokhna', 'north-coast', 'ras-el-hekma', 'galala']);
const keyLinks = ({ list = [], areas: as = [], fam = null, self = '' }) => {
  const out = [], add = (dir, text) => { const href = `/${OUT_DIR}/${dir}/`; if (href !== self && !out.some((x) => x.href === href)) out.push({ href, text }); };
  const flats = list.filter((p) => p.type === 'apartment' && kindOf(p).en !== 'chalet').map(downAmountOf).filter((v) => v !== null);
  if (flats.some((v) => v <= 300000)) add('apartments/down-payment-under-300k', 'شقق بمقدم 300 ألف');
  if (flats.some((v) => v <= 500000)) add('apartments/down-payment-under-500k', 'شقق بمقدم 500 ألف');
  if (as.some((a) => COAST.has(a)) && (!fam || fam === 'chalets') && fpage('ain-sokhna/chalets')) add('ain-sokhna/chalets', 'شاليهات للبيع في العين السخنة');
  if (as.some((a) => ['sheikh-zayed', '6th-of-october'].includes(a))) {
    if ((!fam || fam === 'apartments') && fpage('sheikh-zayed/apartments')) add('sheikh-zayed/apartments', 'شقق للبيع في الشيخ زايد');
    if ((!fam || fam === 'villas') && fpage('sheikh-zayed/villas')) add('sheikh-zayed/villas', 'فيلات للبيع في الشيخ زايد');
  }
  if (as.includes('new-cairo')) {
    if ((!fam || ['shops', 'offices'].includes(fam)) && list.some((p) => ['clinic', 'shop', 'office'].includes(kindOf(p).en)) && fpage('new-cairo/clinics')) add('new-cairo/clinics', 'عيادات للبيع في التجمع الخامس');
    if (list.some(isRTM) && fpage('new-cairo/ready-to-move')) add('new-cairo/ready-to-move', 'شقق استلام فوري في التجمع الخامس');
  }
  return out;
};
const withKey = (items, o) => [...items, ...keyLinks(o).filter((x) => !items.some((y) => y.href === x.href))];
// Budget table: how many of our units fall in each price (or monthly installment) band, and the cheapest one in it.
const bandsHtml = ({ h, note = '', list, valOf, edges, unit, fmt }) => {
  const bands = [...edges, Infinity].map((hi, i) => ({ lo: i ? edges[i - 1] : 0, hi, l: [] }));
  for (const p of list) { const v = valOf(p); if (v) bands.find((b) => v <= b.hi).l.push(p); }
  const rows = bands.filter((b) => b.l.length); if (rows.length < 2) return '';
  return `<section class="leading-8 mt-10"><h2 class="text-xl font-bold mb-3">${esc(h)}</h2>${note ? `<p class="text-white/85 mb-4">${esc(note)}</p>` : ''}<div class="overflow-x-auto"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="text-right p-3">${esc(unit)}</th><th class="text-right p-3">عدد الوحدات</th><th class="text-right p-3">أقل وحدة في الفئة دي</th></tr></thead><tbody>${rows.map((b) => { const m = [...b.l].sort((x, y) => valOf(x) - valOf(y))[0]; return `<tr class="border-b border-white/10"><td class="p-3 whitespace-nowrap">${b.hi === Infinity ? `أكتر من ${fmt(b.lo)}` : b.lo ? `من ${fmt(b.lo)} لـ ${fmt(b.hi)}` : `لحد ${fmt(b.hi)}`}</td><td class="p-3">${b.l.length}</td><td class="p-3"><a class="g hover:underline" href="/${OUT_DIR}/${slugOf(m)}.html">${esc(unitLabel(m))}${Number(m.area) > 0 ? ` ${m.area} م²` : ''} – ${esc(compoundOf(m)?.ar || areaOf(m).ar)}</a>: ${valOf(m) === Number(m.price) ? '' : 'حوالي '}${money(valOf(m))} جنيه</td></tr>`; }).join('')}</tbody></table></div></section>`;
};
// Price per m² by unit type: median of our own listings, so one outlier does not move it.
const medianOf = (v) => { const a = [...v].sort((x, y) => x - y), m = a.length >> 1; return a.length ? Math.round(a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : 0; };
const ppmRows = (list, keyOf) => { const m = new Map(); for (const p of list) { const v = ppmOf(p); if (v) (m.get(keyOf(p)) || m.set(keyOf(p), []).get(keyOf(p))).push(v); } return [...m.entries()].filter(([, v]) => v.length >= 2).map(([k, v]) => ({ k, n: v.length, med: medianOf(v), lo: Math.min(...v), hi: Math.max(...v) })).sort((x, y) => x.med - y.med); };
// Unit types people search for by name inside a wider page (townhouse, twin house, duplex, penthouse, studio, serviced).
const TYPE_BLOCKS = [
  { ar: 'تاون هاوس', en: 'Townhouses', ok: (p) => kindOf(p).en === 'townhouse' }, { ar: 'توين هاوس', en: 'Twin houses', ok: (p) => kindOf(p).en === 'twin-house' },
  { ar: 'دوبلكس', en: 'Duplexes', ok: (p) => kindOf(p).en === 'duplex' }, { ar: 'بنتهاوس', en: 'Penthouses', ok: (p) => kindOf(p).en === 'penthouse' },
  { ar: 'شقق فندقية', en: 'Serviced apartments', ok: (p) => /فندقي/.test(String(p.title || '')) && familyOf(p).en === 'apartments' },
];
const typeBlocks = (list, max = 6) => TYPE_BLOCKS.map((t) => ({ t, l: list.filter(t.ok).sort((x, y) => (Number(x.price) || 9e12) - (Number(y.price) || 9e12)) })).filter((x) => x.l.length >= 2 && x.l.length < list.length).map((x) => ({ ...x, top: x.l.slice(0, max) }));
const peersOf = (c, a) => (c ? compounds.get(c.en).list : areas.get(a.en).list);
const payPlanOf = (p, dn, yrs) => {
  const price = Number(p.price) || 0, pct = pctOf(dn), y = Number(yrs) || 0;
  if (!price || pct === null || !y) return null;
  const fixed = planOf(p).downAmt, down = fixed && dn === planOf(p).d ? fixed : Math.round(price * pct / 100), rest = price - down;
  return { pct, down, rest, y, monthly: Math.round(rest / (y * 12)), quarterly: Math.round(rest / (y * 4)) };
};
const unitStats = (p, c, a) => {
  const peers = peersOf(c, a), same = peers.filter((x) => kindOf(x).en === kindOf(p).en);
  const ppm = ppmOf(p), ppms = (same.length > 2 ? same : peers).map(ppmOf).filter(Boolean);
  const avgPpm = ppms.length > 2 ? Math.round(ppms.reduce((s, v) => s + v, 0) / ppms.length) : 0;
  const prices = same.map((x) => Number(x.price) || 0).filter(Boolean).sort((x, y) => x - y);
  const areasL = same.map((x) => Number(x.area) || 0).filter(Boolean).sort((x, y) => x - y);
  return { same, ppm, avgPpm, avgSame: same.length > 2, n: same.length, rank: prices.indexOf(Number(p.price)) + 1, minP: prices[0] || 0, maxP: prices[prices.length - 1] || 0, minA: areasL[0] || 0, maxA: areasL[areasL.length - 1] || 0 };
};
const unitLabel = (x) => (Number(x.beds) > 0 && !NO_ROOMS.includes(kindOf(x).en) ? `${kindOf(x).ar} ${bedsTxt(x.beds)}` : kindOf(x).ar);
const unitFaq = (p, c, a, dn, yrs) => {
  const place = c ? c.ar : a.ar, st = unitStats(p, c, a), plan = payPlanOf(p, dn, yrs), out = [];
  if (st.ppm) out.push({ q: 'سعر المتر في الوحدة دي كام؟', a: `حوالي ${money(st.ppm)} جنيه للمتر (${money(p.price)} جنيه ÷ ${p.area} م²)${st.avgPpm ? `، ومتوسط سعر المتر في ${st.avgSame ? 'الوحدات من نفس النوع في' : 'وحدات'} ${place} المعروضة عندنا حوالي ${money(st.avgPpm)} جنيه` : ''}.` });
  if (plan) out.push({ q: 'القسط هيبقى كام تقريبًا؟', a: `بعد مقدم ${plan.pct}% (${money(plan.down)} جنيه)، الباقي ${money(plan.rest)} جنيه على ${yrsTxt(plan.y)}، يعني حوالي ${money(plan.monthly)} جنيه في الشهر أو ${money(plan.quarterly)} جنيه كل 3 شهور لو الأقساط متساوية. دي حسبة تقريبية، والخطة الفعلية بتتأكد مع المطور وقت الحجز.` });
  if (st.n > 1) out.push({ q: `فيه مساحات تانية من نفس النوع في ${place}؟`, a: `أيوه، معروض عندنا ${nUnits(st.n)} من نفس النوع في ${place}${st.minA && st.maxA > st.minA ? ` بمساحات من ${st.minA} لـ ${st.maxA} م²` : ''}، وأسعارها بتبدأ من ${money(st.minP)} لحد ${money(st.maxP)} جنيه.` });
  return out;
};
const unitExtra = (p, c, a, dn, yrs) => {
  const k = kindOf(p).ar, place = c ? c.ar : a.ar, st = unitStats(p, c, a), plan = payPlanOf(p, dn, yrs), lines = [], parts = [];
  if (Number(p.area) > 0) lines.push(`ال${k} دي مساحتها ${p.area} م²${st.ppm ? `، وسعر المتر فيها حوالي ${money(st.ppm)} جنيه` : ''}.`);
  if (st.ppm && st.avgPpm) { const d = Math.round((st.ppm - st.avgPpm) / st.avgPpm * 100); lines.push(Math.abs(d) < 1 ? `سعر المتر ده قريب من متوسط سعر المتر في ${st.avgSame ? 'الوحدات من نفس النوع في' : 'وحدات'} ${place} المعروضة عندنا (${money(st.avgPpm)} جنيه).` : `سعر المتر ده ${d < 0 ? 'أقل' : 'أعلى'} بحوالي ${Math.abs(d)}% من متوسط سعر المتر في ${st.avgSame ? 'الوحدات من نفس النوع في' : 'وحدات'} ${place} المعروضة عندنا (${money(st.avgPpm)} جنيه).`); }
  if (st.n > 1 && st.rank > 0) lines.push(st.rank === 1 ? `دي أقل سعر بين ${nUnits(st.n)} من نفس النوع معروضة عندنا في ${place}، والأسعار هناك بتوصل لحد ${money(st.maxP)} جنيه.` : `ترتيبها رقم ${st.rank} من حيث السعر بين ${nUnits(st.n)} من نفس النوع في ${place}، والأسعار بتبدأ من ${money(st.minP)} لحد ${money(st.maxP)} جنيه.`);
  if (plan) lines.push(`بمقدم ${plan.pct}% القسط الشهري التقريبي حوالي ${money(plan.monthly)} جنيه على ${yrsTxt(plan.y)}.`);
  if (lines.length) parts.push(`<section class="mb-10"><h2 class="text-xl font-bold mb-3">الوحدة دي بالأرقام</h2><ul class="list-disc pr-5 leading-8 text-white/90">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></section>`);
  if (plan) {
    const row = (th, td) => `<tr class="border-b border-white/10"><th class="text-right p-3 w-48 bg-white/5">${esc(th)}</th><td class="p-3">${esc(td)}</td></tr>`;
    parts.push(`<section class="mb-10"><h2 class="text-xl font-bold mb-3">مثال لخطة السداد للوحدة دي</h2><table class="w-full text-sm border border-white/10"><tbody>${row('سعر الوحدة', `${money(p.price)} جنيه`)}${row(`المقدم (${plan.pct}%)`, `${money(plan.down)} جنيه`)}${row(`الباقي على ${yrsTxt(plan.y)}`, `${money(plan.rest)} جنيه`)}${row('القسط الشهري التقريبي', `${money(plan.monthly)} جنيه`)}${row('القسط كل 3 شهور تقريبًا', `${money(plan.quarterly)} جنيه`)}</tbody></table><p class="text-xs text-white/50 mt-2">حسبة تقريبية بأقساط متساوية من غير فوايد ولا وديعة صيانة، والخطة الفعلية بتتأكد مع المطور وقت الحجز.</p></section>`);
  }
  const sorted = [...st.same].sort((x, y) => (Number(x.area) || 0) - (Number(y.area) || 0) || (Number(x.price) || 0) - (Number(y.price) || 0));
  if (sorted.length > 1) {
    const i = sorted.findIndex((x) => x.id === p.id), from = Math.max(0, Math.min(i - 4, sorted.length - 10)), rows = sorted.slice(from, from + 10);
    parts.push(`<section class="mb-10"><h2 class="text-xl font-bold mb-3">مقارنة بباقي الوحدات من نفس النوع في ${esc(place)}</h2><div class="overflow-x-auto"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="text-right p-3">الوحدة</th><th class="text-right p-3">المساحة</th><th class="text-right p-3">السعر يبدأ من</th><th class="text-right p-3">سعر المتر</th></tr></thead><tbody>${rows.map((x) => `<tr class="border-b border-white/10${x.id === p.id ? ' bg-white/10 font-bold' : ''}"><td class="p-3">${x.id === p.id ? 'الوحدة دي' : `<a class="g hover:underline" href="/${OUT_DIR}/${slugOf(x)}.html">${esc(unitLabel(x))}</a>`}</td><td class="p-3">${Number(x.area) > 0 ? `${x.area} م²` : '–'}</td><td class="p-3">${money(x.price)} جنيه</td><td class="p-3">${ppmOf(x) ? money(ppmOf(x)) : '–'}</td></tr>`).join('')}</tbody></table></div></section>`);
  }
  return parts.join('\n');
};

const pre = (c) => /mall|business-park|hacienda/.test(c.en) ? '' : 'كمبوند ';
// ---------- property pages ----------
for (const p of props) {
  const images = (Array.isArray(p.images) && p.images.length ? p.images : [p.img]).filter(Boolean).map(img);
  const seo = seoTitleOf(p);
  const a = areaOf(p), c = compoundOf(p);
  const title = `${seo} | ${BRAND}`;
  const fin = finishingOf(p), dlv = deliveryOf(p), dn = downOf(p), yrs = yearsOf(p), sd = srcDateOf(p), src = srcLineOf(p), d0 = devOf(p);
  const facts = [Number(p.beds) > 0 && !NO_ROOMS.includes(kindOf(p).en) ? bedsTxt(p.beds) : '', fin, dlv, dn ? `مقدم ${dn}` : '', yrs ? `تقسيط ${yrsTxt(yrs)}` : ''].filter(Boolean);
  const desc = cut(`${seo}${facts.length ? ' – ' + facts.join('، ') : ''}. يبدأ من ${money(p.price)} جنيه${sd ? ` (حسب قائمة ${dayAr(sd)})` : ''}. ${p.description || ''}`, 158);
  const canonical = urlOf(p);
  const factRows = [
    ['نوع الوحدة', kindOf(p).ar], ['المنطقة', a.ar], ['الكمبوند / المشروع', c ? c.ar : ''], ['المطور', d0 ? d0.ar : ''],
    ['عدد الغرف', Number(p.beds) > 0 ? String(p.beds) : Number(p.bedsEst) > 0 ? `${p.bedsEst} تقريبًا (حسب النموذج المعتاد – أكّد معانا)` : ''], ['الحمامات', Number(p.baths) > 0 ? String(p.baths) : ''], ['المساحة', Number(p.area) > 0 ? `${p.area} م²` : ''],
    ['التشطيب', fin], ['الاستلام', dlv], ['المقدم', dn], ['مدة التقسيط', yrs ? `حتى ${yrsTxt(yrs)}` : ''], ['حالة البيع', isResale(p) ? 'ريسيل (إعادة بيع)' : ''],
    ['السعر', `يبدأ من ${money(p.price)} جنيه`], ['مصدر السعر', src],
  ].filter((r) => r[1]);
  const lfaq = [
    { q: `ال${kindOf(p).ar} دي سعرها كام؟`, a: `السعر يبدأ من ${money(p.price)} جنيه${src ? ` – ${src}` : ''}، والسعر النهائي بيتأكد وقت الحجز حسب المتاح.` },
    dlv ? { q: 'الاستلام إمتى؟', a: dlv === 'استلام فوري' ? 'الوحدة استلام فوري حسب عرض المطور.' : `${dlv} حسب عرض المطور.` } : null,
    fin ? { q: 'التشطيب إيه؟', a: `${fin} حسب بيانات العرض.` } : null,
    dn || yrs ? { q: 'المقدم والتقسيط كام؟', a: [dn ? `المقدم ${dn}` : '', yrs ? `والتقسيط لحد ${yrsTxt(yrs)}` : ''].filter(Boolean).join(' ') + '، وخطة السداد بالتفصيل مكتوبة في وصف الإعلان.' } : null,
    c ? { q: `فين ${c.ar}؟`, a: `${c.ar} في ${a.ar}${d0 ? (/^تطوير/.test(d0.ar) ? ` ومن شركة ${d0.ar}` : ` ومن تطوير ${d0.ar}`) : ''}.` } : null,
  ].filter(Boolean);
  // A message that ends with a question gets sent (and answered) far more often than a bare link.
  const wa = `https://wa.me/${PHONE}?text=${encodeURIComponent(`مرحبًا Ascend، مهتم بـ ${seo} (كود ${p.id}) – السعر يبدأ من ${money(p.price)} جنيه.\nممكن آخر سعر وخطة السداد المتاحة دلوقتي؟\n${canonical}`)}`;
  const listing = {
    '@context': 'https://schema.org', '@type': 'RealEstateListing',
    name: seo, alternateName: plain(p.titleEn) || undefined, description: plain(p.description),
    url: canonical, image: images, datePosted: firstSeenOf(p),
    offers: { '@type': 'Offer', price: Number(p.price) || undefined, priceCurrency: 'EGP', availability: 'https://schema.org/InStock' },
    address: { '@type': 'PostalAddress', addressLocality: plain(p.locationEn || p.location), addressCountry: 'EG' },
    floorSize: p.area ? { '@type': 'QuantitativeValue', value: Number(p.area), unitCode: 'MTK' } : undefined,
    numberOfRooms: p.beds || undefined, numberOfBathroomsTotal: p.baths || undefined,
  };
  lfaq.push(...unitFaq(p, c, a, dn, yrs));
  const trail = [{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }, { name: `عقارات للبيع في ${a.ar}`, href: `/${OUT_DIR}/${a.en}/` }];
  if (c) trail.push({ name: c.ar, href: `/${OUT_DIR}/${c.en}/` });
  trail.push({ name: seo, href: `/${OUT_DIR}/${slugOf(p)}.html` });
  const related = (c ? compounds.get(c.en).list : areas.get(a.en).list).filter((x) => x.id !== p.id).slice(0, 6);
  const html = `${head(title, desc, canonical, images[0], alt(canonical, hasEn(p) && EN_INDEX_AREAS.has(a.en) ? enUrlOf(p) : ''))}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-8">
${crumbs(trail)}
<h1 class="text-2xl md:text-3xl font-bold mb-2">${esc(seo)}</h1>
<p class="text-white/70 mb-4">${esc(p.title)}</p>
<p class="text-2xl font-bold g mb-1">يبدأ من ${money(p.price)} جنيه</p>
${(() => { const pl = payPlanOf(p, dn, yrs); return pl ? `<p class="text-white/80 mb-4">مقدم ${pl.pct}% (${money(pl.down)} جنيه) وقسط شهري حوالي ${money(pl.monthly)} جنيه على ${esc(yrsTxt(pl.y))}</p>` : '<div class="mb-4"></div>'; })()}
<div class="flex flex-wrap gap-3 mb-6">
<a href="${wa}" data-asc="listing-top" class="bg-g text-black font-bold px-6 py-3 rounded-xl">اعرف آخر سعر على واتساب</a>
<a href="tel:+${PHONE}" data-asc="listing-top" class="border border-white/20 font-bold px-6 py-3 rounded-xl">اتصل الآن 01004104887</a>
<button type="button" data-asc-plan="خطة السداد" class="border border-[#22e584] g font-bold px-6 py-3 rounded-xl">اطلب خطة السداد</button>
</div>
<div class="grid gap-3 ${images.length > 1 ? 'md:grid-cols-2' : ''} mb-6">
${images.map((src, i) => `<img src="${esc(src)}" alt="${esc(seo)} - صورة ${i + 1}" width="800" height="533" class="w-full rounded-xl object-cover max-h-[420px]" loading="${i ? 'lazy' : 'eager'}"${i ? ' decoding="async"' : ' fetchpriority="high"'}>`).join('\n')}
</div>
<ul class="flex flex-wrap gap-4 mb-6 text-white/80">
${Number(p.beds) > 0 ? `<li>${esc(bedsTxt(p.beds))}</li>` : Number(p.bedsEst) > 0 ? `<li>${esc(bedsTxt(p.bedsEst))} تقريبًا</li>` : ''}${p.baths ? `<li>${bathsTxt(p.baths)}</li>` : ''}${p.area ? `<li>${esc(p.area)} م²</li>` : ''}
</ul>
<div class="flex flex-wrap gap-3 mb-8">
<a href="${wa}" data-asc="listing" class="bg-g text-black font-bold px-6 py-3 rounded-xl">استفسر على واتساب</a>
<button type="button" data-asc-plan="أحجز معاينة" class="border border-white/20 px-6 py-3 rounded-xl">احجز معاينة</button>
<a href="/property.html?id=${encodeURIComponent(p.id)}" rel="nofollow" class="border border-white/20 px-6 py-3 rounded-xl">كل التفاصيل والصور</a>
<p class="w-full text-xs text-white/60">Ascend وسيط عقاري مسجل في مصر · سجل تجاري ${BIZ.cr}</p>
</div>
<section class="mb-10">
<h2 class="text-xl font-bold mb-3">بيانات الوحدة</h2>
<table class="w-full text-sm border border-white/10"><tbody>
${factRows.map(([k, v]) => `<tr class="border-b border-white/10"><th class="text-right p-3 w-48 bg-white/5">${esc(k)}</th><td class="p-3">${esc(v)}</td></tr>`).join('\n')}
</tbody></table>
${sd ? `<p class="text-xs text-white/50 mt-2">آخر تحديث للسعر: ${esc(dayAr(sd))} حسب مصدر العرض.</p>` : ''}
<p class="text-sm mt-3"><a class="g hover:underline" href="/guides/installment-calculator/">احسب المقدم والقسط ووديعة الصيانة للوحدة دي</a></p>
</section>
${unitExtra(p, c, a, dn, yrs)}
<section class="leading-8 mb-10">
<h2 class="text-xl font-bold mb-3">تفاصيل ${esc(kindOf(p).ar)} للبيع في ${esc(a.ar)}${c ? ' – ' + esc(c.ar) : ''}</h2>
<p>${esc(p.description).replace(/\n/g, '<br>')}</p>
</section>
${p.titleEn || p.descriptionEn ? `<section lang="en" dir="ltr" class="leading-7 border-t border-white/10 pt-8 mb-10">
<h2 class="text-xl font-bold mb-2">${esc(p.titleEn || '')}</h2>
<p class="text-sm text-white/60 mb-3">${esc(p.locationEn || '')} · Starting from EGP ${money(p.price)}</p>
<p>${esc(p.descriptionEn || '').replace(/\n/g, '<br>')}</p>
</section>` : ''}
<section class="border-t border-white/10 pt-8 mb-10">
<h2 class="text-xl font-bold mb-4">أسئلة عن الوحدة</h2>
${lfaq.map((f) => `<details class="border border-white/10 rounded-xl p-4 mb-3"><summary class="font-bold cursor-pointer">${esc(f.q)}</summary><p class="mt-3 text-white/80 leading-8">${esc(f.a)}</p></details>`).join('\n')}
</section>
<section class="border border-[#22e584]/40 bg-white/5 rounded-2xl p-6 mb-10">
<h2 class="text-xl font-bold mb-2">مهتم بال${esc(kindOf(p).ar)} دي؟</h2>
<p class="text-white/80 leading-8 mb-4">ابعت رسالة واتساب وإحنا نأكدلك المتاح والسعر النهائي وخطة السداد${c ? ` في ${esc(c.ar)}` : ''}، ونرتب معاك معاينة لو حابب.</p>
<div class="flex flex-wrap gap-3"><a href="${wa}" data-asc="listing-bottom" class="bg-g text-black font-bold px-6 py-3 rounded-xl">كلمنا على واتساب</a><a href="tel:+${PHONE}" data-asc="listing-bottom" class="border border-white/20 font-bold px-6 py-3 rounded-xl">اتصال</a><button type="button" data-asc-plan="أحجز معاينة" class="border border-white/20 px-6 py-3 rounded-xl">احجز معاينة</button></div>
</section>
${(() => {
  const short = (kind, slug) => C[kind][slug]?.ar?.short ? ' – ' + esc(textOnly(C[kind][slug].ar.short)) : '';
  const items = [
    c ? `<li><a class="g hover:underline font-bold" href="/${OUT_DIR}/${c.en}/">${esc(pre(c) + c.ar)}</a>${short('compounds', c.en)}</li>` : '',
    d0 ? `<li><a class="g hover:underline font-bold" href="/${OUT_DIR}/developers/${d0.en}/">شركة ${esc(d0.ar)}</a>${short('developers', d0.en)}</li>` : '',
    `<li><a class="g hover:underline font-bold" href="/${OUT_DIR}/${a.en}/">منطقة ${esc(a.ar)}</a>${short('areas', a.en)}</li>`,
  ].filter(Boolean);
  return `<section class="border-t border-white/10 pt-8 mb-10"><h2 class="text-xl font-bold mb-3">اعرف أكتر عن المشروع والمطور والمنطقة</h2><ul class="list-disc pr-6 leading-8 text-white/85">${items.join('')}</ul></section>`;
})()}
${hasEn(p) ? `<p class="mb-8 text-sm"><a href="${enUrlOf(p)}" lang="en" class="g hover:underline">Read this listing in English</a></p>` : ''}
${related.length ? `<section class="border-t border-white/10 pt-8">
<h2 class="text-xl font-bold mb-4">${c ? `وحدات تانية للبيع في ${esc(c.ar)}` : `عقارات تانية للبيع في ${esc(a.ar)}`}</h2>
<div class="grid gap-4 md:grid-cols-3">
${related.map(card).join('\n')}
</div>
<p class="mt-4"><a href="/${OUT_DIR}/${a.en}/" class="g hover:underline">كل ${esc(kindsPhrase(areas.get(a.en).list))} للبيع في ${esc(a.ar)}</a></p>
</section>` : ''}
${(() => {
  const fam = familyOf(p), d = devOf(p);
  const ls = [];
  const cf = c && filterByDir.get(`${c.en}/${fam.en}`); if (cf) ls.push(chip(`/${OUT_DIR}/${cf.dir}/`, cf.kw));
  const ff = filterByDir.get(`${a.en}/${fam.en}`); if (ff) ls.push(chip(`/${OUT_DIR}/${ff.dir}/`, ff.kw));
  if (isRTM(p) && filterByDir.get(`${a.en}/ready-to-move`)) ls.push(chip(`/${OUT_DIR}/${a.en}/ready-to-move/`, `استلام فوري في ${a.ar}`));
  if (d) ls.push(chip(`/${OUT_DIR}/developers/${d.en}/`, `مشروعات ${d.ar}`));
  return ls.length ? `<div class="flex flex-wrap gap-2 mt-6">${ls.join('')}</div>` : '';
})()}
${relHtmlAr(withKey(relAr({ c, a, d: d0, fam: familyOf(p), beds: p.beds, self: `/${OUT_DIR}/${slugOf(p)}.html` }), { list: [p], areas: [a.en], fam: familyOf(p).en }))}
</main>
${footerCompact()}
${ld(listing)}
</body>
</html>
`;
  fs.writeFileSync(path.join(OUT_DIR, slugOf(p) + '.html'), html);

  // Redirect the previous URL of this listing to the new one.
  const old = oldSlugOf(p);
  if (old !== slugOf(p) && !fs.existsSync(path.join(OUT_DIR, old + '.html'))) {
    fs.writeFileSync(path.join(OUT_DIR, old + '.html'), `<!DOCTYPE html><html lang="ar"><head><meta charset="UTF-8"><title>${esc(title)}</title><link rel="canonical" href="${canonical}"><meta name="robots" content="noindex,follow"><meta http-equiv="refresh" content="0; url=${canonical}"></head><body><a href="${canonical}">${esc(seo)}</a></body></html>\n`);
  }
}

// ---------- extra data-driven sections for compound pages: full unit table, payment, comparison with nearby compounds ----------
const unitRowsOf = (list) => [...list].sort((x, y) => (Number(x.price) || 0) - (Number(y.price) || 0));
const compoundStats = (list) => {
  const ppms = list.map(ppmOf).filter(Boolean), prices = list.map((p) => Number(p.price) || 0).filter(Boolean);
  return { n: list.length, minP: prices.length ? Math.min(...prices) : 0, maxP: prices.length ? Math.max(...prices) : 0, avgPpm: ppms.length ? Math.round(ppms.reduce((s, v) => s + v, 0) / ppms.length) : 0 };
};
const nearOf = (c) => [...compounds.values()].filter((o) => o.en !== c.en && o.area.en === c.area.en).map((o) => ({ o, s: compoundStats(o.list) })).filter((x) => x.s.n);
const plansOf = (list) => list.map((p) => ({ p, plan: payPlanOf(p, downOf(p), yearsOf(p)) })).filter((x) => x.plan);
const unitLink = (p) => `<a class="g hover:underline" href="/${OUT_DIR}/${slugOf(p)}.html">${esc(unitLabel(p))}${Number(p.area) > 0 ? ` ${p.area} م²` : ''}</a>`;
// Search phrases people use for a compound, one line per real unit type we list (type + bedrooms), so every keyword carries its own facts.
const phraseGroups = (list, labelOf) => { const m = new Map(); for (const p of list) { const k = labelOf(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); } return [...m.entries()].map(([k, l]) => { const ar = l.map((p) => Number(p.area)).filter((n) => n > 0), pr = l.map((p) => Number(p.price)).filter((n) => n > 0), pc = l.map((p) => Number((String(downOf(p) || '').match(/([\d.]+)\s*%/) || [])[1])).filter((n) => n > 0), ys = l.map((p) => Math.max(Number(yearsOf(p)) || 0, Number((String(p.title).match(/(?:تقسيط|بالتقسيط)[^\d–]{0,12}(\d{1,2})\s*سن/) || [])[1]) || 0)).filter((n) => n > 0); return { k, l, amin: Math.min(...ar), amax: Math.max(...ar), hasArea: ar.length > 0, price: Math.min(...pr), hasPrice: pr.length > 0, pct: pc.length ? Math.min(...pc) : 0, y: ys.length ? Math.max(...ys) : 0 }; }).sort((x, y) => y.l.length - x.l.length || x.price - y.price).slice(0, 8); };
const phrasesAr = (c) => {
  const gs = phraseGroups(c.list, unitLabel); if (!gs.length) return '';
  const ready = c.list.filter((p) => deliveryOf(p) === 'استلام فوري');
  const li = gs.map((g) => `<li><b>${esc(g.k)} للبيع في ${esc(c.ar)}</b>: ${[g.l.length > 1 ? nUnits(g.l.length) : '', g.hasArea ? (g.amin === g.amax ? `مساحة ${g.amin} م²` : `مساحات من ${g.amin} لـ ${g.amax} م²`) : '', g.hasPrice ? `بسعر يبدأ من ${money(g.price)} جنيه` : '', g.pct ? `بمقدم ${g.pct}%` : '', g.y ? `وتقسيط لحد ${yrsTxt(g.y)}` : ''].filter(Boolean).join('، ').replace('، وتقسيط', ' وتقسيط')}.</li>`);
  if (ready.length) li.push(`<li><b>وحدات استلام فوري في ${esc(c.ar)}</b>: ${ready.slice(0, 3).map(unitLink).join('، ')}.</li>`);
  return `<section class="leading-8 mt-10"><h2 class="text-xl font-bold mb-3">بتدور على إيه في ${esc(c.ar)}؟</h2><ul class="list-disc pr-5 text-white/90 mb-6">${li.join('')}</ul></section>`;
};
const compoundExtra = (c) => {
  const name = c.ar, list = unitRowsOf(c.list), st = compoundStats(c.list), sd = latestSrc(c.list), when = sd ? monthAr(sd) : String(YEAR), parts = [];
  const cell = (s) => `<td class="p-3 whitespace-nowrap">${s}</td>`;
  const rows = list.map((p) => { const dn = downOf(p), y = yearsOf(p); return `<tr class="border-b border-white/10">${cell(`<a class="g hover:underline" href="/${OUT_DIR}/${slugOf(p)}.html">${esc(unitLabel(p))}</a>`)}${cell(Number(p.area) > 0 ? `${p.area} م²` : '–')}${cell(`${money(p.price)} جنيه`)}${cell(ppmOf(p) ? money(ppmOf(p)) : '–')}${cell(esc(dn || '–'))}${cell(y ? esc(yrsTxt(y)) : '–')}${cell(esc(deliveryOf(p) || '–'))}</tr>`; }).join('');
  parts.push(`<h2 class="text-xl font-bold mb-3 mt-10">كل الوحدات المتاحة للبيع في ${esc(name)} – أسعار ${esc(when)}</h2><p class="text-white/80 mb-4">${nUnits(st.n)} متاحة عندنا في ${esc(name)} بأسعار من ${money(st.minP)} لحد ${money(st.maxP)} جنيه${st.avgPpm ? `، ومتوسط سعر المتر حوالي ${money(st.avgPpm)} جنيه` : ''}. الجدول مترتب من الأرخص للأغلى.</p><div class="overflow-x-auto mb-8"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="text-right p-3">الوحدة</th><th class="text-right p-3">المساحة</th><th class="text-right p-3">السعر يبدأ من</th><th class="text-right p-3">سعر المتر</th><th class="text-right p-3">المقدم</th><th class="text-right p-3">التقسيط</th><th class="text-right p-3">الاستلام</th></tr></thead><tbody>${rows}</tbody></table></div>`);
  const plans = plansOf(list);
  if (plans.length) {
    const lowDown = [...plans].sort((a, b) => a.plan.down - b.plan.down)[0], lowMonth = [...plans].sort((a, b) => a.plan.monthly - b.plan.monthly)[0];
    const longest = Math.max(...plans.map((x) => x.plan.y)), minPct = Math.min(...plans.map((x) => x.plan.pct));
    parts.push(`<h2 class="text-xl font-bold mb-3">أقل مقدم وأقل قسط في ${esc(name)}</h2><ul class="list-disc pr-5 leading-8 text-white/90 mb-2"><li>أقل نسبة مقدم في العروض المتاحة: ${minPct}%، والتقسيط بيوصل لحد ${esc(yrsTxt(longest))}.</li><li>أقل مقدم بالجنيه: حوالي ${money(lowDown.plan.down)} جنيه في ${unitLink(lowDown.p)}.</li><li>أقل قسط شهري تقريبي: حوالي ${money(lowMonth.plan.monthly)} جنيه في ${unitLink(lowMonth.p)} (بعد مقدم ${lowMonth.plan.pct}% على ${esc(yrsTxt(lowMonth.plan.y))}).</li></ul><p class="text-xs text-white/50 mb-8">الأقساط حسبة تقريبية بأقساط متساوية من غير فوايد ولا وديعة صيانة.</p>`);
  }
  const near = nearOf(c).sort((a, b) => a.s.minP - b.s.minP).slice(0, 8);
  if (near.length) {
    const all = [{ o: c, s: st }, ...near].sort((a, b) => a.s.minP - b.s.minP);
    parts.push(`<h2 class="text-xl font-bold mb-3">${esc(name)} مقارنة بكمبوندات تانية في ${esc(c.area.ar)}</h2><div class="overflow-x-auto mb-8"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="text-right p-3">الكمبوند</th><th class="text-right p-3">عدد العروض</th><th class="text-right p-3">أسعار تبدأ من</th><th class="text-right p-3">متوسط سعر المتر</th></tr></thead><tbody>${all.map(({ o, s }) => `<tr class="border-b border-white/10${o.en === c.en ? ' bg-white/10 font-bold' : ''}"><td class="p-3">${o.en === c.en ? esc(o.ar) : `<a class="g hover:underline" href="/${OUT_DIR}/${o.en}/">${esc(o.ar)}</a>`}</td><td class="p-3">${s.n}</td><td class="p-3">${money(s.minP)} جنيه</td><td class="p-3">${s.avgPpm ? money(s.avgPpm) : '–'}</td></tr>`).join('')}</tbody></table></div>`);
  }
  {
    const seen = new Set(), pics = [];
    for (const p of c.list) for (const u of [p.img, ...(p.images || [])]) { if (u && !seen.has(u) && pics.length < 8) { seen.add(u); pics.push({ u, p }); } }
    if (pics.length >= 2) parts.push(`<h2 class="text-xl font-bold mb-3 mt-10">صور ${esc(name)} من الوحدات المتاحة</h2><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;margin-bottom:2rem">${pics.map(({ u, p }) => `<a href="/${OUT_DIR}/${slugOf(p)}.html"><img src="${esc(img(u))}" alt="${esc(seoTitleOf(p))} – صور ${esc(name)}" loading="lazy" width="400" height="267" style="width:100%;height:130px;object-fit:cover;border-radius:10px;display:block"></a>`).join('')}</div>`);
  }
  return `<section class="leading-8">${parts.join('\n')}</section>`;
};
const compoundFaq = (c) => {
  const name = c.ar, st = compoundStats(c.list), out = [], plans = plansOf(c.list);
  if (plans.length) { const m = [...plans].sort((a, b) => a.plan.monthly - b.plan.monthly)[0]; out.push({ q: `أقل قسط شهري في ${name} كام؟`, a: `حوالي ${money(m.plan.monthly)} جنيه في الشهر لـ${unitLabel(m.p)}${Number(m.p.area) > 0 ? ` ${m.p.area} م²` : ''} بعد مقدم ${m.plan.pct}% (${money(m.plan.down)} جنيه) على ${yrsTxt(m.plan.y)}، والحسبة تقريبية بأقساط متساوية.` }); }
  const near = nearOf(c).filter((x) => x.s.avgPpm);
  if (near.length && st.avgPpm) { const cheaper = near.filter((x) => x.s.avgPpm < st.avgPpm).length; out.push({ q: `${name} أغلى ولا أرخص من الكمبوندات اللي حواليه؟`, a: `متوسط سعر المتر في عروض ${name} عندنا حوالي ${money(st.avgPpm)} جنيه، و${cheaper ? `فيه ${cheaper} من ${nComp(near.length)} تانية في ${c.area.ar} متوسطها أقل` : `ده أقل من متوسط باقي الكمبوندات المعروضة عندنا في ${c.area.ar}`} حسب العروض المتاحة حاليًا.` }); }
  return out;
};

// Approximate map points (project or area centre), used by Place schema and the Meta catalog feed.
const GEO = {
  'the-novelist': [30.0170, 31.3010], 'the-one-mall-mokattam': [30.0150, 31.3060], 'hyde-park-new-cairo': [30.0045, 31.4870], 'hyde-park-one': [30.0045, 31.4870],
  'mountain-view-1-1': [30.0170, 31.4740], 'mountain-view-creek-view': [30.0160, 31.4800], 'mountain-view-icity': [30.0280, 31.5130], 'mountain-view': [30.0170, 31.4740],
  'palm-hills-new-cairo': [30.0233, 31.4975], 'cairo-business-park': [30.0287, 31.4330], '97-hills': [30.0009, 31.5600], 'el-patio-town': [30.0336, 31.5076],
  'mivida-the-place': [30.0081, 31.5133], 'aliva-mountain-view': [30.1216, 31.6250], 'capital-gardens': [30.1050, 31.6600], 'privado-madinaty': [30.1060, 31.6420],
  'grand-valleys-mountain-view': [29.9900, 31.7200], 'village-de-la-capitale': [30.0100, 31.7400], 'badya-palm-hills': [29.9480, 30.8900], 'px-palm-hills': [29.9900, 30.9360],
  'mountain-view-4': [29.9710, 30.9480], 'mountain-view-icity-october': [29.9710, 30.9480], 'chillout-park-mountain-view': [29.9960, 31.0100],
  'jirian-palm-hills': [30.0900, 30.9700], 'jirian-mountain-view': [30.0900, 30.9700], 'wadi-yemm-modon-ras-el-hekma': [31.2050, 27.8700],
  'mountain-view-ras-el-hekma': [31.2000, 27.8900], 'hotel-indigo-mountain-view': [31.2000, 27.8900], 'hacienda-ras-el-hekma': [31.1900, 27.9300],
  'hacienda-waters': [31.1900, 27.9300], 'hacienda-blue': [30.9800, 28.6500], 'crysta-mountain-view': [30.9750, 28.7200], 'palm-hills-alexandria': [31.1800, 29.9900],
};
const AREA_GEO = {
  'mokattam': [30.0131, 31.3119], 'new-cairo': [30.0300, 31.4700], 'mostakbal-city': [30.1200, 31.6300], 'madinaty': [30.1060, 31.6420], 'new-capital': [30.0080, 31.7300],
  'sheikh-zayed': [30.0500, 30.9800], '6th-of-october': [29.9700, 30.9500], 'north-coast': [31.0500, 28.4000], 'alexandria': [31.2050, 29.9650], 'egypt': [30.0444, 31.2357],
};
const geoLd = (pt) => pt ? { '@type': 'GeoCoordinates', latitude: pt[0], longitude: pt[1] } : undefined;

// ---------- hub pages ----------
const hub = ({ dir, h1, title, desc, intro, list, trail, links, extra = '', faq = [], noindex = false, en = '', top = '', gridTitle = '', bottom = '', ldExtra = [], note = '' }) => {
  title = titleOf(dir, title, list);
  fs.mkdirSync(path.join(OUT_DIR, dir), { recursive: true });
  const canonical = `${SITE}/${OUT_DIR}/${dir}/`;
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: gridTitle || h1, numberOfItems: list.length, itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: urlOf(p), name: seoTitleOf(p) })) };
  fs.writeFileSync(path.join(OUT_DIR, dir, 'index.html'), `${head(title, desc, canonical, img(list[0]?.img), (noindex ? '<meta name="robots" content="noindex,follow">\n' : '') + alt(canonical, en))}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-8">
${crumbs(trail)}
<h1 class="text-2xl md:text-3xl font-bold mb-3">${esc(h1)}</h1>
<p class="text-white/80 leading-8 mb-6">${intro}</p>
${links ? `<div class="flex flex-wrap gap-2 mb-6">${links}</div>` : ''}
${top}
${gridTitle ? `<h2 class="text-xl font-bold mb-4 mt-10">${esc(gridTitle)}</h2>` : ''}
<div class="grid gap-4 md:grid-cols-3">
${list.map(card).join('\n')}
</div>
<section class="border border-[#22e584]/40 bg-white/5 rounded-2xl p-6 mt-8">
<h2 class="text-lg font-bold mb-2">مش لاقي الوحدة المناسبة؟</h2>
<p class="text-white/80 leading-8 mb-4">قولنا ميزانيتك والمساحة اللي محتاجها، ونبعتلك على واتساب المتاح في ${esc(trail[trail.length - 1]?.name || h1)} بالأسعار وخطط السداد.</p>
<div class="flex flex-wrap gap-3"><a href="https://wa.me/${PHONE}?text=${encodeURIComponent(`مرحبًا Ascend، بدوّر على ${h1}.\nميزانيتي حوالي: \nالمساحة اللي محتاجها: \nممكن تبعتلي المتاح وخطط السداد؟\n${canonical}`)}" data-asc="hub" class="bg-g text-black font-bold px-6 py-3 rounded-xl">ابعت طلبك على واتساب</a><a href="tel:+${PHONE}" data-asc="hub" class="border border-white/20 font-bold px-6 py-3 rounded-xl">اتصال 01004104887</a></div>
</section>
${extra}
${note ? `<p class="text-sm text-white/60 border border-white/10 rounded-xl p-4 mt-8">${esc(note)}</p>` : ''}
${faq.length ? `<section class="border-t border-white/10 pt-8 mt-10">
<h2 class="text-xl font-bold mb-4">أسئلة شائعة</h2>
${faq.map((f) => `<details class="border border-white/10 rounded-xl p-4 mb-3"><summary class="font-bold cursor-pointer">${esc(f.q)}</summary><p class="mt-3 text-white/80 leading-8">${esc(f.a)}</p></details>`).join('\n')}
</section>` : ''}
${bottom}
</main>
${footer()}
${ld(itemList)}
${faq.length ? ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }) : ''}
${ldExtra.filter(Boolean).map(ld).join('\n')}
</body>
</html>
`);
  return canonical;
};


// ---------- keyword content for hub pages ----------
const linesWith = (list, mark) => {
  const out = [];
  for (const p of list) for (const l of String(p.description || '').split('\n')) {
    const t = plain(l).replace(/^•\s*/, '');
    if (t.startsWith(mark)) { const v = plain(t.slice(mark.length)); if (v && !out.includes(v)) out.push(v); }
  }
  return out;
};
const priceRows = (list, keyOf) => {
  const m = new Map();
  for (const p of list) {
    const k = keyOf(p); if (!m.has(k)) m.set(k, { n: 0, min: Infinity, amin: Infinity, amax: 0 });
    const r = m.get(k); r.n++; r.min = Math.min(r.min, Number(p.price) || Infinity);
    if (p.area) { r.amin = Math.min(r.amin, Number(p.area)); r.amax = Math.max(r.amax, Number(p.area)); }
  }
  return [...m.entries()].sort((x, y) => x[1].min - y[1].min);
};
const sizeTxt = (r) => r.amax ? (r.amin === r.amax ? `${r.amin} م²` : `${r.amin}–${r.amax} م²`) : '—';
const table = (head1, rows) => `<div class="overflow-x-auto"><table class="w-full text-sm border border-white/10 rounded-xl">
<thead><tr class="bg-white/5"><th class="p-3 text-right">${esc(head1)}</th><th class="p-3 text-right">المساحات</th><th class="p-3 text-right">عدد العروض</th><th class="p-3 text-right">السعر يبدأ من</th></tr></thead>
<tbody>${rows.map(([k, r]) => `<tr class="border-t border-white/10"><td class="p-3">${k}</td><td class="p-3">${sizeTxt(r)}</td><td class="p-3">${r.n}</td><td class="p-3 g font-bold">${money(r.min)} جنيه</td></tr>`).join('')}</tbody></table></div>`;
const tags = (arr) => `<div class="flex flex-wrap gap-2">${[...new Set(arr)].map((t) => `<span class="bg-white/5 rounded-full px-3 py-1 text-xs text-white/70">${esc(t)}</span>`).join('')}</div>`;
const strip = (t) => t.replace(/^ليه [^؟]*؟\s*/, '').replace(/^الموقع:\s*/, '');

const compoundContent = (c, kp, hasContent = false) => {
  const about = linesWith(c.list, '🏡').map(strip);
  const loc = linesWith(c.list, '📍').map(strip);
  const pay = linesWith(c.list, '💳');
  const rows = priceRows(c.list, (p) => kindOf(p).ar);
  const name = c.ar;
  const rtm = c.list.some((p) => payOf(p) === 'استلام فوري');
  const min = Math.min(...c.list.map((p) => Number(p.price) || Infinity));
  const sd = latestSrc(c.list), ppm = minPpm(c.list.filter((p) => !['offices', 'shops'].includes(familyOf(p).en)));
  const rowsB = priceRows(c.list.filter((p) => Number(p.beds) > 0 && !NO_ROOMS.includes(kindOf(p).en)), (p) => `${kindOf(p).ar} ${bedsTxt(p.beds)}`);
  const resale = c.list.filter(isResale).length;
  const faq0 = [
    ppm ? { q: `سعر المتر في ${name} كام؟`, a: `أقل سعر متر في العروض المتاحة عندنا في ${name} حوالي ${money(ppm)} جنيه (محسوب من السعر ÷ المساحة لكل وحدة)، وبيختلف حسب نوع الوحدة والدور والفيو.` } : null,
    sd ? { q: `أسعار ${name} محدثة لإمتى؟`, a: `آخر قائمة أسعار اعتمدنا عليها في ${name} بتاريخ ${dayAr(sd)}، ومصدر كل سعر مكتوب في الإعلان بتاعه.` } : null,
    resale ? { q: `فيه وحدات ريسيل في ${name}؟`, a: `أيوه، فيه ${nOffers(resale)} ريسيل حاليًا في ${name}.` } : null,
  ].filter(Boolean);
  const faq = [
    { q: `كام أسعار ${kp} في ${name} ${YEAR}؟`, a: rows.map(([k, r]) => `${k} ${sizeTxt(r) !== '—' ? sizeTxt(r) + ' ' : ''}يبدأ من ${money(r.min)} جنيه`).join('، ') + '. الأسعار قابلة للتغيير حسب المتاح وقت الحجز.' },
    hasContent ? null : { q: `فين موقع ${name}؟ (${name} لوكيشن)`, a: loc[0] || `${name} في ${c.area.ar}.` },
    pay.length ? { q: `إيه أنظمة السداد في ${name}؟`, a: pay.slice(0, 3).join(' — ') } : null,
    { q: `إيه أنواع الوحدات المتاحة للبيع في ${name}؟`, a: rows.map(([k, r]) => `${k} (${nOffers(r.n)})`).join('، ') + '.' },
    { q: `هل فيه وحدات استلام فوري في ${name}؟`, a: rtm ? `أيوه، فيه وحدات استلام فوري متاحة في ${name}.` : `العروض المتاحة حاليًا في ${name} تحت الإنشاء بأنظمة تقسيط؛ تواصل معنا لمعرفة أقرب ميعاد استلام.` },
    { q: `أرخص وحدة للبيع في ${name} بكام؟`, a: `أقل سعر متاح حاليًا في ${name} يبدأ من ${money(min)} جنيه.` },
    ...faq0,
  ].filter(Boolean);
  const kws = [`${pre(c)}${name}`, `أسعار ${name} ${YEAR}`, `${kp} للبيع في ${name}`, `${name} لوكيشن`, `موقع ${name}`, `${name} ${c.area.ar}`, `${name} بالتقسيط`, `مساحات ${name}`, `أنظمة سداد ${name}`, ...rows.map(([k]) => `${k} للبيع في ${name}`), rtm ? `${name} استلام فوري` : `${name} تحت الإنشاء`];
  const extra = `<section class="border-t border-white/10 pt-8 mt-10 leading-8">
${about.length && !hasContent ? `<h2 class="text-xl font-bold mb-3">عن ${esc(pre(c) + name)}</h2><p class="text-white/80 mb-6">${esc(about[0])}</p>` : ''}
${loc.length && !hasContent ? `<h2 class="text-xl font-bold mb-3">موقع ${esc(name)}</h2><p class="text-white/80 mb-6">${esc(loc[0])}</p>` : ''}
<h2 class="text-xl font-bold mb-3">أسعار ${esc(kp)} في ${esc(name)} ${YEAR}</h2>
${table('نوع الوحدة', rows)}
${rowsB.length > 1 ? `<h2 class="text-xl font-bold mt-8 mb-3">أسعار ${esc(name)} حسب عدد الغرف</h2>${table('الوحدة', rowsB)}` : ''}
${ppm ? `<h2 class="text-xl font-bold mt-8 mb-3">سعر المتر في ${esc(name)}</h2><p class="text-white/80">أقل سعر متر في العروض المتاحة عندنا حوالي <b class="g">${money(ppm)} جنيه</b> (السعر ÷ المساحة لكل وحدة).</p>` : ''}
${sd ? `<p class="text-xs text-white/50 mt-4">الأسعار حسب قوائم المطور، وآخرها بتاريخ ${esc(dayAr(sd))}. الأسعار "تبدأ من" وبتتأكد وقت الحجز.</p>` : ''}
${pay.length ? `<h2 class="text-xl font-bold mt-8 mb-3">أنظمة السداد في ${esc(name)}</h2><ul class="list-disc pr-6 text-white/80">${pay.slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
</section>`;
  return { extra, faq };
};

const areaContent = (a, kp, cs) => {
  const rowsK = priceRows(a.list, (p) => kindOf(p).ar);
  const rowsC = priceRows(a.list, (p) => { const c = compoundOf(p); return c ? `<a class="g hover:underline" href="/${OUT_DIR}/${c.en}/">${esc(c.ar)}</a>` : 'وحدات أخرى'; });
  const min = Math.min(...a.list.map((p) => Number(p.price) || Infinity));
  const cheapest = a.list.find((p) => Number(p.price) === min);
  const faq = [
    { q: `كام أسعار ${kp} للبيع في ${a.ar} ${YEAR}؟`, a: rowsK.map(([k, r]) => `${k} يبدأ من ${money(r.min)} جنيه`).join('، ') + '.' },
    { q: `إيه أرخص عقار للبيع في ${a.ar} دلوقتي؟`, a: cheapest ? `${seoTitleOf(cheapest)} بسعر يبدأ من ${money(min)} جنيه.` : '' },
    cs.length ? { q: `إيه أشهر الكمبوندات اللي فيها وحدات للبيع في ${a.ar}؟`, a: cs.map((c) => `${c.ar} (${nOffers(c.list.length)})`).join('، ') + '.' } : null,
    { q: `هل فيه ${kp} بالتقسيط في ${a.ar}؟`, a: `أيوه، أغلب العروض في ${a.ar} بمقدمات تبدأ من نسب بسيطة وأقساط على سنين طويلة حسب خطة كل مطور.` },
  ].filter((f) => f && f.a);
  const kws = [`${kp} للبيع في ${a.ar}`, `شقق للبيع في ${a.ar} بالتقسيط`, `عقارات للبيع في ${a.ar}`, `أسعار العقارات في ${a.ar} ${YEAR}`, `كمبوندات ${a.ar}`, ...rowsK.map(([k]) => `${k} للبيع في ${a.ar}`), ...cs.map((c) => `${c.ar} ${a.ar}`)];
  const extra = `<section class="border-t border-white/10 pt-8 mt-10 leading-8">
<h2 class="text-xl font-bold mb-3">أسعار العقارات في ${esc(a.ar)} ${YEAR} حسب نوع الوحدة</h2>
${table('نوع الوحدة', rowsK)}
${cs.length ? `<h2 class="text-xl font-bold mt-8 mb-3">أسعار الكمبوندات في ${esc(a.ar)}</h2>${table('الكمبوند', rowsC)}` : ''}
</section>`;
  return { extra, faq };
};

const hubUrls = [];

// ---------- area / compound / developer pages: editorial content (content/*.json) + live numbers from our listings ----------
const devHref = (d) => `/${OUT_DIR}/developers/${d.en}/`;
const lstats = (list) => {
  const prices = list.map((p) => Number(p.price) || 0).filter(Boolean), sizes = list.map((p) => Number(p.area) || 0).filter(Boolean);
  const downs = list.map((p) => pctOf(downOf(p))).filter((v) => v !== null), years = list.map(yearsOf).filter(Boolean);
  return { n: list.length, minP: prices.length ? Math.min(...prices) : 0, maxP: prices.length ? Math.max(...prices) : 0, minA: sizes.length ? Math.min(...sizes) : 0, maxA: sizes.length ? Math.max(...sizes) : 0, minDown: downs.length ? Math.min(...downs) : null, maxYears: years.length ? Math.max(...years) : 0, rtm: list.filter(isRTM).length };
};
const ctxOf = (list) => { const s = lstats(list); return { year: YEAR, count: s.n, min: money(s.minP), max: money(s.maxP), kinds: kindsPhrase(list) }; };
const rangeAr = (a, b, u = '') => (a && b ? (a === b ? `${money(a)}${u}` : `من ${money(a)} لحد ${money(b)}${u}`) : '');
const typesOf = (list) => priceRows(list, (p) => kindOf(p).ar).map(([k, r]) => `${k} (${r.n})`).join('، ');
const deliveriesOf = (list) => [...new Set(list.map(deliveryOf).filter(Boolean))].slice(0, 4).join('، ');
const statRowsAr = (list) => { const s = lstats(list); return [
  ['أنواع الوحدات المتاحة عندنا', esc(typesOf(list))], ['نطاق المساحات', esc(rangeAr(s.minA, s.maxA, ' م²'))], ['نطاق الأسعار', esc(rangeAr(s.minP, s.maxP, ' جنيه'))],
  ['أقل مقدم في عروضنا', s.minDown !== null ? `${s.minDown}%` : ''], ['أطول مدة تقسيط', s.maxYears ? esc(yrsTxt(s.maxYears)) : ''],
]; };
const linkList = (items) => items.map(([href, t]) => `<a class="g hover:underline" href="${href}">${esc(t)}</a>`).join('، ');

const ppmHtmlAr = (list, name) => { const rows = ppmRows(list, (p) => kindOf(p).ar); return rows.length < 2 ? '' : `<section class="leading-8 mt-10"><h2 class="text-xl font-bold mb-3">سعر المتر في ${esc(name)} ${YEAR} حسب نوع الوحدة</h2><p class="text-white/85 mb-4">الأرقام محسوبة من الوحدات المعروضة عندنا بس، مش متوسط السوق كله. الوسيط يعني نص الوحدات سعر مترها أقل من الرقم ده ونصها أعلى.</p><div class="overflow-x-auto"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="text-right p-3">نوع الوحدة</th><th class="text-right p-3">وسيط سعر المتر</th><th class="text-right p-3">أقل وأعلى سعر متر</th><th class="text-right p-3">عدد الوحدات</th></tr></thead><tbody>${rows.map((x) => `<tr class="border-t border-white/10"><td class="p-3">${esc(x.k)}</td><td class="p-3 g font-bold whitespace-nowrap">${money(x.med)} جنيه</td><td class="p-3 whitespace-nowrap">${x.lo === x.hi ? money(x.lo) : `${money(x.lo)} – ${money(x.hi)}`}</td><td class="p-3">${x.n}</td></tr>`).join('')}</tbody></table></div><p class="text-sm text-white/60 mt-3">سعر المتر بيختلف حسب التشطيب والموقع وميعاد الاستلام ونظام السداد، فقارن وحدات شبه بعض.</p></section>`; };
const typesHtmlAr = (list, where) => typeBlocks(list).map(({ t, l, top }) => { const s = lstats(l); return `<section class="leading-8 mt-10"><h2 class="text-xl font-bold mb-3">${t.ar} للبيع في ${esc(where)}</h2><p class="text-white/85 mb-3">عندنا ${nUnits(l.length)}، المساحات ${esc(rangeAr(s.minA, s.maxA, ' م²'))} والأسعار ${esc(rangeAr(s.minP, s.maxP, ' جنيه'))}.${l.length > top.length ? ` دي أقل ${top.length} وحدات سعر:` : ''}</p><ul class="list-disc pr-6 text-white/85">${top.map((p) => `<li><a class="g hover:underline" href="/${OUT_DIR}/${slugOf(p)}.html">${esc(unitLabel(p))}${Number(p.area) > 0 ? ` ${p.area} م²` : ''} – ${esc(compoundOf(p)?.ar || areaOf(p).ar)}</a>: ${money(p.price)} جنيه${downOf(p) && pctOf(downOf(p)) ? `، مقدم ${pctOf(downOf(p))}%` : ''}${yearsOf(p) ? ` وتقسيط ${esc(yrsTxt(yearsOf(p)))}` : ''}</li>`).join('')}</ul></section>`; }).join('');

for (const a of areas.values()) {
  const kp = kindsPhrase(a.list);
  const cs = [...compounds.values()].filter((c) => c.area.en === a.en);
  const min = Math.min(...a.list.map((p) => Number(p.price) || Infinity));
  const ac = areaContent(a, kp, cs);
  const K = C.areas[a.en], A = K?.ar, ctx = ctxOf(a.list);
  if (!A) warnMissing('areas', a.en, a.ar);
  const arIndex = !!A || a.list.length >= MIN_INDEX, enI = EN_ENTITY.areas(a);
  const devs = [...new Map(a.list.map(devOf).filter(Boolean).map((d) => [d.en, d])).values()];
  const top = A ? factsHtml([
    ['المحافظة', esc(A.governorate || '')], ['الكمبوندات اللي فيها وحدات عندنا', linkList(cs.map((c) => [`/${OUT_DIR}/${c.en}/`, c.ar]))],
    ['المطورين', linkList(devs.map((d) => [devHref(d), d.ar]))], aliasRow(K, 'ar'), ...statRowsAr(a.list),
  ]) + sectionsHtml(A.sections, ctx) : '';
  hubUrls.push(hub({
    extra: ppmHtmlAr(a.list, a.ar) + (cs.filter((c) => c.list.length).length >= 3 ? `<p class="mt-8"><a class="g hover:underline font-bold" href="/guides/best-compounds-${a.en}/">قارن كمبوندات ${esc(a.ar)}: الأسعار وسعر المتر والمقدم والتقسيط في جدول واحد ←</a></p>` : '') + guideHtml(a.en) + ac.extra + (K ? sourcesHtml(K.sources) : ''), faq: mergeFaq(faqOf(A, ctx), ac.faq),
    bottom: relHtmlAr(withKey([...FAMILIES.map((g) => ({ href: fpage(`${a.en}/${g.en}`), text: `${g.pl} للبيع في ${a.ar}` })).filter((x) => x.href), ...relAr({ a, self: `/${OUT_DIR}/${a.en}/`, max: 14 })].filter((x, i, arr) => arr.findIndex((y) => y.text === x.text) === i).slice(0, 16), { list: a.list, areas: [a.en] })),
    en: enI.index && arIndex ? enEntityUrl('areas', a) : '', noindex: !arIndex, top, note: PRICE_NOTE_AR,
    gridTitle: A ? `${kp} متاحة للبيع في ${a.ar} (${a.list.length})` : '',
    dir: a.en,
    h1: A?.h1 ? fill(A.h1, ctx) : `${kp} للبيع في ${a.ar} بالتقسيط`,
    title: (A?.title ? cut(fill(A.title, ctx), 64) : cut(`${kp} للبيع في ${a.ar} بالتقسيط`, 64)) + ` | ${BRAND}`,
    desc: A?.desc ? cut(textOnly(A.desc, ctx), 158) : cut(`${nOffers(a.list.length)} ${kp} للبيع في ${a.ar} بالتقسيط${a.list.some((p) => payOf(p) === 'استلام فوري') ? ' واستلام فوري' : ''}${cs.length ? ' في ' + cs.map((c) => c.ar).join(' و') : ''}، تبدأ من ${money(min)} جنيه. أسعار وخطط سداد رسمية من المطورين.`, 158),
    intro: A?.intro ? inline(A.intro, ctx) : `${nOffers(a.list.length)} ${esc(kp)} للبيع في ${esc(a.ar)}${cs.length ? ' داخل ' + cs.map((c) => `<a class="g hover:underline" href="/${OUT_DIR}/${c.en}/">${esc(c.ar)}</a>`).join(' و') : ''}، الأسعار تبدأ من ${money(min)} جنيه بمقدمات وأقساط مباشرة من المطور. كل عرض فيه المساحة والسعر وخطة السداد وصور الوحدة.`,
    list: a.list,
    trail: [{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }, { name: `عقارات للبيع في ${a.ar}`, href: `/${OUT_DIR}/${a.en}/` }],
    links: [...filters.filter((f) => f.area && f.area.en === a.en).map((f) => chip(`/${OUT_DIR}/${f.dir}/`, `${f.chip || (f.fam ? f.fam.pl : f.sub ? f.sub.ar : f.pay === 'rtm' ? 'استلام فوري' : 'بالتقسيط')} (${f.list.length})`)), ...cs.map((c) => chip(`/${OUT_DIR}/${c.en}/`, `${c.ar} (${c.list.length})`)), ...devs.map((d) => chip(devHref(d), `مشروعات ${d.ar}`))].join(''),
    ldExtra: [{ '@context': 'https://schema.org', '@type': 'Place', '@id': `${SITE}/${OUT_DIR}/${a.en}/#place`, name: a.ar, alternateName: altNames(K, K?.nameEn), description: A?.desc ? cut(textOnly(A.desc, ctx), 300) : undefined, url: `${SITE}/${OUT_DIR}/${a.en}/`, geo: geoLd(AREA_GEO[a.en]), address: { '@type': 'PostalAddress', addressLocality: a.ar, addressRegion: A?.governorate || undefined, addressCountry: 'EG' }, containedInPlace: { '@type': 'Country', name: 'Egypt' } }],
  }));
}

for (const c of compounds.values()) {
  const kp = kindsPhrase(c.list);
  const min = Math.min(...c.list.map((p) => Number(p.price) || Infinity));
  const K = C.compounds[c.en], A = K?.ar, ctx = ctxOf(c.list);
  if (!A) warnMissing('compounds', c.en, c.ar);
  const cc = compoundContent(c, kp, !!A);
  const d = devOf(c.list[0]);
  if (!d) console.log(`::warning::Compound "${c.en}" (${c.ar}) has no developer: add "developer" to content/compounds.json.`);
  const arIndex = !!A || c.list.length >= MIN_INDEX, enI = EN_ENTITY.compounds(c);
  const sameDev = d ? [...compounds.values()].filter((o) => o.en !== c.en && devSlugOfCompound(o.en) === d.en) : [];
  const top = A ? factsHtml([
    ['المطور', d ? `<a class="g hover:underline" href="${devHref(d)}">${esc(d.ar)}</a>` : ''], ['المنطقة', `<a class="g hover:underline" href="/${OUT_DIR}/${c.area.en}/">${esc(c.area.ar)}</a>`],
    ['شركاء التطوير', linkList(partnersOf(c.en).map((s2) => [devHref(devMeta(s2)), devMeta(s2).ar]))], ['الموقع', esc(A.where || '')], ['مساحة المشروع', esc(A.size || '')], ['الاستلام', esc(A.delivery || deliveriesOf(c.list))], aliasRow(K, 'ar'), ...statRowsAr(c.list),
  ]) + sectionsHtml(A.sections, ctx) : '';
  const bottom = (sameDev.length || A) ? `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-lg font-bold mb-3">روابط مهمة عن ${esc(c.ar)}</h2><div class="flex flex-wrap gap-2">${[d ? chip(devHref(d), `كل مشروعات ${d.ar}`) : '', chip(`/${OUT_DIR}/${c.area.en}/`, `عقارات للبيع في ${c.area.ar}`), ...sameDev.map((o) => chip(`/${OUT_DIR}/${o.en}/`, o.ar))].join('')}</div></section>` : '';
  hubUrls.push(hub({
    extra: (['sarai-mnhd', 'taj-city-mnhd'].includes(c.en) ? `<p class="mt-8"><a class="g hover:underline font-bold" href="/guides/sarai-vs-taj-city/">سراي ولا تاج سيتي؟ شوف المقارنة الكاملة بالأسعار والموقع ←</a></p>` : '') + cc.extra + phrasesAr(c) + compoundExtra(c) + (K ? sourcesHtml(K.sources) : ''), faq: mergeFaq(faqOf(A, ctx), cc.faq, compoundFaq(c)),
    top, bottom: bottom + relHtmlAr(withKey(relAr({ c, a: c.area, d, self: `/${OUT_DIR}/${c.en}/` }), { list: c.list, areas: [c.area.en] })), note: PRICE_NOTE_AR, noindex: !arIndex, gridTitle: A ? `الوحدات المتاحة للبيع في ${c.ar} (${c.list.length})` : '',
    links: filters.filter((f) => f.compound && f.compound.en === c.en).map((f) => chip(`/${OUT_DIR}/${f.dir}/`, `${f.kw} (${f.list.length})`)).join(''),
    dir: c.en,
    h1: A?.h1 ? fill(A.h1, ctx) : `${kp} للبيع في ${pre(c)}${c.ar} – ${c.area.ar}`,
    en: enI.index && arIndex ? enEntityUrl('compounds', c) : '',
    title: (A?.title ? cut(fill(A.title, ctx), 64) : (((sd) => [sd ? `${kp} للبيع في ${c.ar} – أسعار ${monthAr(sd)} بالتقسيط` : '', sd ? `${kp} للبيع في ${c.ar} – أسعار ${monthAr(sd)}` : '', sd ? `${pre(c)}${c.ar} ${c.area.ar} – أسعار ${monthAr(sd)} (${c.list.length} عرض)` : '', sd ? `${pre(c)}${c.ar} – أسعار ${monthAr(sd)} (${c.list.length} عرض)` : '', `${kp} للبيع في ${pre(c)}${c.ar} – ${c.area.ar}`, `${kp} للبيع في ${pre(c)}${c.ar}`].find((t) => t && t.length <= 64) || `${pre(c)}${c.ar}`)(latestSrc(c.list)))) + ` | ${BRAND}`,
    desc: A?.desc ? cut(textOnly(A.desc, ctx), 158) : cut(`أسعار ${kp} للبيع في ${c.ar} ${c.area.ar}${latestSrc(c.list) ? ` (${monthAr(latestSrc(c.list))})` : ''} تبدأ من ${money(min)} جنيه${minPpm(c.list) ? `، وسعر المتر من حوالي ${money(minPpm(c.list))} جنيه` : ''}. ${nUnits(c.list.length)} متاحة بالمساحات وخطط السداد والصور الرسمية.`, 158),
    intro: A?.intro ? inline(A.intro, ctx) : `${esc(kp)} للبيع في ${esc(c.ar)} (${nOffers(c.list.length, 1)}) في <a class="g hover:underline" href="/${OUT_DIR}/${c.area.en}/">${esc(c.area.ar)}</a>${d ? ` من <a class="g hover:underline" href="${devHref(d)}">${esc(d.ar)}</a>` : ''}، الأسعار تبدأ من ${money(min)} جنيه. اختار الوحدة المناسبة واطلب عرض السعر الرسمي على واتساب.`,
    list: c.list,
    trail: [{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }, { name: `عقارات للبيع في ${c.area.ar}`, href: `/${OUT_DIR}/${c.area.en}/` }, { name: c.ar, href: `/${OUT_DIR}/${c.en}/` }],
    ldExtra: [{ '@context': 'https://schema.org', '@type': 'Place', '@id': `${SITE}/${OUT_DIR}/${c.en}/#place`, name: c.ar, alternateName: altNames(K, K?.nameEn), description: A?.desc ? cut(textOnly(A.desc, ctx), 300) : undefined, url: `${SITE}/${OUT_DIR}/${c.en}/`, geo: geoLd(GEO[c.en] || AREA_GEO[c.area.en]), address: { '@type': 'PostalAddress', addressLocality: c.area.ar, addressCountry: 'EG' }, containedInPlace: { '@type': 'Place', name: c.area.ar, url: `${SITE}/${OUT_DIR}/${c.area.en}/` } }, ...(((st) => st.minP ? [{ '@context': 'https://schema.org', '@type': 'Product', name: `${kp} للبيع في ${c.ar}`, description: A?.desc ? cut(textOnly(A.desc, ctx), 300) : undefined, url: `${SITE}/${OUT_DIR}/${c.en}/`, image: img(c.list[0]?.img || (c.list[0]?.images || [])[0] || '') || undefined, brand: d ? { '@type': 'Brand', name: d.ar } : undefined, category: 'Real estate', offers: { '@type': 'AggregateOffer', priceCurrency: 'EGP', lowPrice: st.minP, highPrice: st.maxP, offerCount: st.n, availability: 'https://schema.org/InStock', seller: { '@id': `${SITE}/#org` } } }] : [])(compoundStats(c.list)))],
  }));
}

// ---------- filter pages ----------
const filterContent = (f) => {
  const rowsC = priceRows(f.list, (p) => { const c = compoundOf(p); return c ? `<a class="g hover:underline" href="/${OUT_DIR}/${c.en}/">${esc(c.ar)}</a>` : esc(areaOf(p).ar); });
  const rowsK = priceRows(f.list, (p) => kindOf(p).ar);
  const min = Math.min(...f.list.map((p) => Number(p.price) || Infinity));
  const cheapest = f.list.find((p) => Number(p.price) === min);
  const cs = [...new Set(f.list.map((p) => compoundOf(p)?.ar).filter(Boolean))];
  const where = f.compound ? f.compound.ar : f.area ? f.area.ar : 'مصر';
  const faq = [
    { q: `كام أسعار ${f.kw} ${YEAR}؟`, a: rowsK.map(([k, r]) => `${k} ${sizeTxt(r) !== '—' ? sizeTxt(r) + ' ' : ''}يبدأ من ${money(r.min)} جنيه`).join('، ') + '. الأسعار بتتأكد وقت الحجز حسب المتاح.' },
    cheapest ? { q: `إيه أرخص ${f.fam ? f.fam.pl.split(' ')[0] : 'وحدة'} متاحة في ${where} دلوقتي؟`, a: `${seoTitleOf(cheapest)} بسعر يبدأ من ${money(min)} جنيه.` } : null,
    cs.length && !f.compound ? { q: `في أنهي كمبوندات فيه ${f.kw.replace(/ في .*$/, '')}${f.area ? ' في ' + f.area.ar : ''}؟`, a: cs.join('، ') + '.' } : null,
    f.pay === 'rtm' ? { q: 'يعني إيه استلام فوري؟', a: 'الوحدة مبنية وجاهزة للتسليم بعد التعاقد، من غير فترة انتظار إنشاء. الحالة والتشطيب مكتوبين في تفاصيل كل عرض.' } : null,
    f.pay === 'inst' ? { q: 'أنظمة التقسيط بتكون إزاي؟', a: 'كل مطور له خطة سداد مختلفة: نسبة مقدم وعدد سنين أقساط. خطة كل وحدة مكتوبة في صفحتها بالأرقام من عرض المطور الرسمي.' } : null,
  ].filter(Boolean);
  const kws = [f.kw, `${f.kw} ${YEAR}`, `أسعار ${f.kw.replace(/ للبيع/, '')}`, ...(f.area ? [`${f.kw.replace(/ في .*$/, '')} في ${f.area.ar} بالتقسيط`, `${f.kw.replace(/ في .*$/, '')} في ${f.area.ar} استلام فوري`] : []), ...cs.slice(0, 6).map((c) => `${f.fam ? f.fam.pl : 'وحدات'} ${c}`)];
  const sib = filters.filter((g) => g !== f && (f.compound ? g.compound && g.compound.en === f.compound.en : (f.area && g.area && g.area.en === f.area.en) || (!f.area && !g.area && !g.compound)));
  const extra = `<section class="border-t border-white/10 pt-8 mt-10 leading-8">
${f.compound ? `<h2 class="text-xl font-bold mb-3">أسعار ${esc(f.kw.replace(/ للبيع/, ''))} ${YEAR} حسب نوع الوحدة وعدد الغرف</h2>
${table('الوحدة', priceRows(f.list, unitLabel))}
<p class="mt-4"><a class="g hover:underline" href="/${OUT_DIR}/${f.compound.en}/">كل الوحدات وأسعار ${esc(f.compound.ar)} وخطط السداد</a> · <a class="g hover:underline" href="/${OUT_DIR}/${f.compound.area.en}/">عقارات للبيع في ${esc(f.compound.area.ar)}</a></p>` : `<h2 class="text-xl font-bold mb-3">أسعار ${esc(f.kw.replace(/ للبيع/, ''))} ${YEAR} حسب ${f.area ? 'الكمبوند' : 'المكان'}</h2>
${table(f.area ? 'الكمبوند' : 'الكمبوند / المنطقة', rowsC)}
${rowsK.length > 1 ? `<h2 class="text-xl font-bold mt-8 mb-3">حسب نوع الوحدة</h2>${table('نوع الوحدة', rowsK)}` : ''}`}
${sib.length ? `<h2 class="text-lg font-bold mt-8 mb-3">تصفح كمان</h2><div class="flex flex-wrap gap-2">${sib.map((g) => chip(`/${OUT_DIR}/${g.dir}/`, g.kw)).join('')}</div>` : ''}
</section>`;
  return { extra, faq, min, cs };
};
for (const f of filters) {
  const fc = filterContent(f), PG = C.pages[f.dir], pctx = ctxOf(f.list);
  const trail = [{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }];
  if (f.compound) trail.push({ name: `عقارات للبيع في ${f.compound.area.ar}`, href: `/${OUT_DIR}/${f.compound.area.en}/` }, f.parent);
  else if (f.area) trail.push(f.parent);
  trail.push({ name: f.kw, href: `/${OUT_DIR}/${f.dir}/` });
  const payTxt = f.pay === 'rtm' ? 'جاهزة للاستلام' : f.pay === 'inst' ? 'بمقدم وأقساط من المطور' : '';
  const enTwin = f.compound && !f.noindex && EN_ENTITY.compounds(f.compound).index && (C.compounds[f.compound.en]?.en ? f.list : f.list.filter(hasEn)).length >= MIN_INDEX ? `${SITE}/${EN_DIR}/${f.dir}/` : '';
  const fu = (hub({
    noindex: f.noindex, en: enTwin,
    extra: (f.fam && !f.compound && !f.beds ? typesHtmlAr(f.list, f.area ? f.area.ar : 'مصر') : '') + (PG ? sectionsHtml(PG.ar.sections, pctx) + bandsHtml({ h: `${f.kw} حسب ميزانيتك`, list: f.list, valOf: (p) => Number(p.price) || 0, edges: PG.tiers.map((x) => x * 1e6), unit: 'السعر', fmt: (v) => `${v / 1e6} مليون` }) : '') + (f.guide ? guideHtml(f.guide) : '') + fc.extra + ((f.compound || f.area) ? relHtmlAr(withKey(relAr({ c: f.compound, a: f.area || f.compound.area, d: f.compound ? devOf(f.compound.list[0]) : null, fam: f.fam, self: `/${OUT_DIR}/${f.dir}/` }), { list: f.list, areas: [(f.area || f.compound.area).en], fam: f.fam?.en, self: `/${OUT_DIR}/${f.dir}/` })) : relHtmlAr(keyLinks({ list: f.list, areas: [...new Set(f.list.map((p) => areaOf(p).en))], fam: f.fam?.en, self: `/${OUT_DIR}/${f.dir}/` }))) + (PG ? sourcesHtml(PG.sources) : ''), faq: mergeFaq(faqOf(PG?.ar, pctx), fc.faq), dir: f.dir, list: f.list, trail,
    h1: `${f.kw}${(f.fam || f.sub) && !f.pay ? ' بالتقسيط' : ''}`,
    title: [`${f.kw} ${YEAR} – تبدأ من ${money(fc.min)} جنيه`, `${f.kw} ${YEAR} | الأسعار والتقسيط`, `${f.kw} ${YEAR}`, cut(f.kw, 64)].find((t) => t.length <= 64) + ` | ${BRAND}`,
    desc: cut(`${nOffers(f.list.length)} ${f.kw}${f.compound ? ' ' + f.compound.area.ar : ''}${payTxt ? ' ' + payTxt : ''}${fc.cs.length && !f.compound ? ' في ' + fc.cs.slice(0, 4).join(' و') : ''}، تبدأ من ${money(fc.min)} جنيه. أسعار ومساحات وخطط سداد رسمية من المطورين.`, 158),
    intro: PG?.ar?.intro ? inline(PG.ar.intro, pctx) : f.compound ? (() => {
      const c = f.compound, d = devOf(c.list[0]), ar = f.list.map((p) => Number(p.area) || 0).filter(Boolean), mx = Math.max(...f.list.map((p) => Number(p.price) || 0)), sh = C.compounds[c.en]?.ar?.short;
      return `${nOffers(f.list.length)} ${esc(f.kw)} في ${esc(c.area.ar)}${d ? ` من تطوير <a class="g hover:underline" href="/${OUT_DIR}/developers/${d.en}/">${esc(d.ar)}</a>` : ''}${ar.length ? `، بمساحات من ${Math.min(...ar)} لـ ${Math.max(...ar)} م²` : ''}، والأسعار من ${money(fc.min)}${mx > fc.min ? ` لحد ${money(mx)}` : ''} جنيه بخطط سداد رسمية من المطور.${sh ? ' ' + esc(textOnly(sh, ctxOf(c.list))) : ''} <a class="g hover:underline" href="${f.parent.href}">كل وحدات ${esc(c.ar)}</a>`;
    })() : `${nOffers(f.list.length)} ${esc(f.kw)}${payTxt ? ' ' + payTxt : ''}، الأسعار تبدأ من ${money(fc.min)} جنيه. كل عرض فيه المساحة والسعر وخطة السداد وصور الوحدة الرسمية. <a class="g hover:underline" href="${f.parent.href}">${esc(f.parent.name)}</a>`,
  }));
  if (!f.noindex) hubUrls.push(fu);
}

// ---------- down-payment pages: "شقق بمقدم 200 ألف" etc. (amount = price × the listing's own down-payment %) ----------
const DOWN_PAGES = [
  { dir: 'apartments/down-payment-under-200k', fam: 'apartment', lim: 200000, ar: 'شقق بمقدم أقل من 200 ألف جنيه', kw: 'شقق بمقدم 200 ألف' },
  { dir: 'apartments/down-payment-under-300k', fam: 'apartment', lim: 300000, ar: 'شقق بمقدم أقل من 300 ألف جنيه', kw: 'شقق بمقدم 300 ألف' },
  { dir: 'apartments/down-payment-under-500k', fam: 'apartment', lim: 500000, ar: 'شقق بمقدم أقل من 500 ألف جنيه', kw: 'شقق بمقدم 500 ألف' },
  { dir: 'apartments/down-payment-under-1m', fam: 'apartment', lim: 1000000, ar: 'شقق بمقدم أقل من مليون جنيه', kw: 'شقق بمقدم مليون جنيه' },
  { dir: 'villas/down-payment-under-1m', fam: 'villa', lim: 1000000, ar: 'فلل بمقدم أقل من مليون جنيه', kw: 'فلل بمقدم مليون' },
  { dir: 'villas/down-payment-under-2m', fam: 'villa', lim: 2000000, ar: 'فلل بمقدم أقل من 2 مليون جنيه', kw: 'فلل بمقدم 2 مليون' },
];
const downPageLinks = [];
for (const dp of DOWN_PAGES) {
  const famOk = (p) => dp.fam === 'apartment' ? p.type === 'apartment' : ['villa', 'duplex', 'penthouse'].includes(p.type) && kindOf(p).en !== 'apartment';
  const list = props.filter((p) => famOk(p) && downAmountOf(p) !== null && downAmountOf(p) <= dp.lim).sort((a, b) => downAmountOf(a) - downAmountOf(b));
  if (list.length < MIN_INDEX) continue;
  const byArea = [...list.reduce((m, p) => { const a = areaOf(p); const o = m.get(a.en) || { a, n: 0, min: Infinity }; o.n++; o.min = Math.min(o.min, downAmountOf(p)); m.set(a.en, o); return m; }, new Map()).values()].sort((x, y) => y.n - x.n);
  const cheapest = list[0], href = `/${OUT_DIR}/${dp.dir}/`;
  const rows = list.slice(0, 40).map((p) => `<tr class="border-b border-white/10"><td class="p-3"><a class="g hover:underline" href="/${OUT_DIR}/${slugOf(p)}.html">${esc(unitLabel(p))}${Number(p.area) > 0 ? ` ${p.area} م²` : ''}</a></td><td class="p-3">${esc(compoundOf(p)?.ar || areaOf(p).ar)}</td><td class="p-3 whitespace-nowrap">${money(p.price)} جنيه</td><td class="p-3 whitespace-nowrap">${esc(downOf(p))} = ${money(downAmountOf(p))} جنيه</td><td class="p-3 whitespace-nowrap">${yearsOf(p) ? esc(yrsTxt(yearsOf(p))) : '–'}</td></tr>`).join('');
  const extra = `<section class="mt-10"><h2 class="text-xl font-bold mb-3">${esc(dp.ar)}: الوحدات مترتبة من أقل مقدم</h2><p class="text-white/80 leading-8 mb-4">المقدم محسوب من سعر الوحدة × نسبة المقدم المكتوبة في عرض المطور. الأقساط والسنين حسب خطة السداد الرسمية لكل وحدة.</p><div class="overflow-x-auto"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="text-right p-3">الوحدة</th><th class="text-right p-3">المشروع</th><th class="text-right p-3">السعر يبدأ من</th><th class="text-right p-3">المقدم</th><th class="text-right p-3">التقسيط</th></tr></thead><tbody>${rows}</tbody></table></div></section>
<section class="mt-10"><h2 class="text-xl font-bold mb-3">${esc(dp.ar)} حسب المنطقة</h2><div class="overflow-x-auto"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="text-right p-3">المنطقة</th><th class="text-right p-3">عدد الوحدات</th><th class="text-right p-3">أقل مقدم</th></tr></thead><tbody>${byArea.map((x) => `<tr class="border-b border-white/10"><td class="p-3"><a class="g hover:underline" href="/${OUT_DIR}/${x.a.en}/">${esc(x.a.ar)}</a></td><td class="p-3">${x.n}</td><td class="p-3">${money(x.min)} جنيه</td></tr>`).join('')}</tbody></table></div><p class="text-sm mt-4"><a class="g hover:underline" href="/guides/installment-calculator/">احسب القسط الشهري ووديعة الصيانة لأي وحدة</a></p></section>`;
  const faq = [
    { q: `فيه ${dp.kw} في مصر دلوقتي؟`, a: `أيوه، عندنا ${nUnits(list.length)} مقدمها ${money(dp.lim)} جنيه أو أقل، في ${byArea.length} ${byArea.length > 2 ? 'مناطق' : 'منطقة'}: ${byArea.slice(0, 5).map((x) => x.a.ar).join('، ')}.` },
    { q: `إيه أقل مقدم متاح؟`, a: `${seoTitleOf(cheapest)}: مقدم ${downOf(cheapest)} يعني حوالي ${money(downAmountOf(cheapest))} جنيه من سعر يبدأ من ${money(cheapest.price)} جنيه.` },
    { q: 'المقدم ده شامل وديعة الصيانة؟', a: 'لأ. وديعة الصيانة بتتدفع منفصلة حسب عقد كل مطور، وغالبًا قبل الاستلام أو معاه، فلازم تتحسب في الميزانية. الأسعار قابلة للتغيير.' },
  ];
  const PG = C.pages[dp.dir], pctx = ctxOf(list);
  // Plans that ask for a second payment (e.g. "5% + 5% after 3 months") vs a single down payment.
  const downTextOf = (p) => (String(p.description || '').split('\n').find((l) => l.includes('💳')) || '').split(/،?\s+أو\s+/)[0];
  const second = (p) => /(?:%|ألف)\s*(?:\+|و)\s*\d+(?:\.\d+)?\s*(?:%|ألف)/.test(String(downTextOf(p)));
  const over = PG?.over || 0, pool = list.filter((p) => downAmountOf(p) > over), single = pool.filter((p) => !second(p)), twice = pool.length - single.length;
  const what = over ? `وحدات مقدمها بين ${over / 1000} و${dp.lim / 1000} ألف` : dp.kw;
  const own = PG ? sectionsHtml(PG.ar.sections, pctx) + `<section class="leading-8 mt-10"><h2 class="text-xl font-bold mb-3">${esc(what)} من غير دفعة تانية معلنة</h2><p class="text-white/85 mb-4">${over ? `في الصفحة دي ${nUnits(pool.length)} مقدمها أعلى من ${over / 1000} ألف. منهم` : `من ${nUnits(list.length)} في الصفحة دي،`} ${nUnits(twice)} خطتها المكتوبة فيها أكتر من دفعة مقدم، و${nUnits(single.length)} مكتوب فيها مقدم واحد وبعده الأقساط. دي أقلهم مقدم:</p><ul class="list-disc pr-6 text-white/85">${single.slice(0, 8).map((p) => `<li><a class="g hover:underline" href="/${OUT_DIR}/${slugOf(p)}.html">${esc(unitLabel(p))}${Number(p.area) > 0 ? ` ${p.area} م²` : ''} – ${esc(compoundOf(p)?.ar || areaOf(p).ar)}</a>: مقدم حوالي ${money(downAmountOf(p))} جنيه${yearsOf(p) ? ` وتقسيط ${esc(yrsTxt(yearsOf(p)))}` : ''}</li>`).join('')}</ul></section>` + bandsHtml({ h: `${what} حسب القسط الشهري`, note: 'القسط هنا تقريبي: باقي السعر بعد المقدم مقسوم بالتساوي على مدة التقسيط. القسط الفعلي ممكن يكون ربع سنوي أو سنوي أو متدرج حسب خطة المطور.', list: pool, valOf: (p) => payPlanOf(p, downOf(p), yearsOf(p))?.monthly || 0, edges: PG.monthly, unit: 'القسط التقريبي', fmt: (v) => `${v / 1000} ألف` }) : '';
  downPageLinks.push({ href, text: `${dp.kw} (${list.length})` });
  hubUrls.push(hub({
    dir: dp.dir, list, extra: own + extra, faq: mergeFaq(faqOf(PG?.ar, pctx), faq), note: PRICE_NOTE_AR,
    h1: `${dp.ar} – ${nUnits(list.length)} متاحة ${YEAR}`,
    title: cut(`${dp.ar} ${YEAR} – ${nUnits(list.length)} بالتقسيط`, 64) + ` | ${BRAND}`,
    desc: cut(`${list.length} ${dp.fam === 'apartment' ? 'شقة' : 'فيلا'} بمقدم ${money(dp.lim)} جنيه أو أقل في ${byArea.slice(0, 3).map((x) => x.a.ar).join(' و')}. أقل مقدم ${money(downAmountOf(cheapest))} جنيه، بخطط سداد رسمية من المطورين.`, 158),
    intro: `${list.length} ${dp.fam === 'apartment' ? 'شقة' : 'فيلا وتاون هاوس'} مقدمها ${money(dp.lim)} جنيه أو أقل، من عروض المطورين المتاحة عندنا دلوقتي. أقل مقدم حوالي ${money(downAmountOf(cheapest))} جنيه، والوحدات موزعة على ${byArea.map((x) => `<a class="g hover:underline" href="/${OUT_DIR}/${x.a.en}/">${esc(x.a.ar)}</a>`).join('، ')}.`,
    gridTitle: `${dp.ar} (${list.length})`,
    trail: [{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }, { name: dp.ar, href }],
    links: DOWN_PAGES.filter((o) => o.dir !== dp.dir).map((o) => chip(`/${OUT_DIR}/${o.dir}/`, o.kw)).join(''),
  }));
}

// ---------- developer pages ----------
{
  const devHubs = [];
  for (const d of devGroups) {
    const cs = devCompounds(d);
    const ar = [...new Set(d.list.map((p) => areaOf(p).ar))];
    const kp = kindsPhrase(d.list);
    const min = Math.min(...d.list.map((p) => Number(p.price) || Infinity));
    const K = C.developers[d.en], A = K?.ar, ctx = ctxOf(d.list);
    if (!A) warnMissing('developers', d.en, d.ar);
    const rowsC = priceRows(d.list, (p) => { const c = compoundOf(p); return `<a class="g hover:underline" href="/${OUT_DIR}/${c.en}/">${esc(c.ar)}</a>`; });
    const faq = [
      { q: `إيه مشروعات ${d.ar} المتاح فيها وحدات للبيع؟`, a: cs.map((c) => `${c.ar} في ${c.area.ar} (${nOffers(c.list.length)})`).join('، ') + '.' },
      { q: `كام أسعار وحدات ${d.ar} ${YEAR}؟`, a: `أقل سعر متاح حاليًا في مشروعات ${d.ar} يبدأ من ${money(min)} جنيه، والتفاصيل حسب كل مشروع في الجدول. الأسعار قابلة للتغيير.` },
      { q: `${d.ar} عندها مشروعات في أنهي مناطق؟`, a: `العروض المتاحة عندنا من ${d.ar} في ${ar.join(' و')}.` },
    ];
    const extra = `<section class="border-t border-white/10 pt-8 mt-10 leading-8">
<h2 class="text-xl font-bold mb-3">أسعار مشروعات ${esc(d.ar)} ${YEAR} من وحداتنا المتاحة</h2>
${table('المشروع', rowsC)}
</section>${K ? sourcesHtml(K.sources) : ''}`;
    const dir = `developers/${d.en}`;
    devHubs.push(d);
    const arIndex = !!A || d.list.length >= MIN_INDEX, enI = EN_ENTITY.developers(d);
    const top = A ? factsHtml([
      ['الاسم بالإنجليزي', esc(d.enName)], ['سنة التأسيس', esc(A.founded || '')], ['الشركة أو المجموعة التابع ليها', esc(A.parent || '')], ['المقر الرئيسي', esc(A.hq || '')],
      ['الموقع الرسمي', K.website ? `<a class="g hover:underline" href="${esc(K.website)}" rel="nofollow noopener" target="_blank">${esc(K.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : ''],
      aliasRow(K, 'ar'), ['مشروعاته اللي عندنا فيها وحدات', linkList(cs.map((c) => [`/${OUT_DIR}/${c.en}/`, c.ar]))], ['المناطق', linkList([...new Map(cs.map((c) => [c.area.en, c.area])).values()].map((x) => [`/${OUT_DIR}/${x.en}/`, x.ar]))],
    ]) + sectionsHtml(A.sections, ctx) : '';
    const others = devGroups.filter((x) => x.en !== d.en);
    const devUrl = (hub({
      noindex: !arIndex, extra: extra + relHtmlAr(cs.filter(idxC).flatMap((c) => { const g = famMain(c.list); return [{ href: fpage(`${c.en}/${g.en}`) || `/${OUT_DIR}/${c.en}/`, text: `${g.pl} للبيع في ${c.ar}` }, { href: `/${OUT_DIR}/${c.en}/`, text: `أسعار ${c.ar} ${YEAR}` }]; }).slice(0, 16).concat(keyLinks({ list: d.list, areas: [...new Set(d.list.map((p) => areaOf(p).en))].filter((x) => ['ain-sokhna', 'sheikh-zayed'].includes(x)) }))), faq: mergeFaq(faqOf(A, ctx), faq), dir, list: d.list, top, note: PRICE_NOTE_AR,
      gridTitle: `وحداتنا المتاحة من ${d.ar} (${d.list.length})`,
      en: enI.index && arIndex ? enEntityUrl('developers', d) : '',
      h1: A?.h1 ? fill(A.h1, ctx) : `مشروعات ${d.ar} (${d.enName}) – ${kp} للبيع`,
      title: (A?.title ? cut(fill(A.title, ctx), 64) : cut(`مشروعات ${d.ar} ${YEAR} – أسعار ${kp} للبيع`, 64)) + ` | ${BRAND}`,
      desc: A?.desc ? cut(textOnly(A.desc, ctx), 158) : cut(`${nOffers(d.list.length)} في مشروعات ${d.ar}: ${cs.map((c) => c.ar).join('، ')}. ${kp} للبيع تبدأ من ${money(min)} جنيه بأنظمة سداد رسمية.`, 158),
      intro: A?.intro ? inline(A.intro, ctx) : `وحدات للبيع في ${cs.length} ${cs.length > 2 ? 'مشروعات' : 'مشروع'} من ${esc(d.ar)} في ${esc(ar.join(' و'))}، الأسعار تبدأ من ${money(min)} جنيه.`,
      trail: [{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }, { name: 'المطورين', href: `/${OUT_DIR}/developers/` }, { name: `مشروعات ${d.ar}`, href: `/${OUT_DIR}/${dir}/` }],
      links: cs.map((c) => chip(`/${OUT_DIR}/${c.en}/`, `${c.ar} (${c.list.length})`)).join(''),
      bottom: `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-lg font-bold mb-3">مطورين تانيين عندنا وحداتهم</h2><div class="flex flex-wrap gap-2">${others.map((x) => chip(devHref(x), x.ar)).join('')}${chip(`/${OUT_DIR}/developers/`, 'كل المطورين')}</div></section>`,
      ldExtra: [{ '@context': 'https://schema.org', '@type': 'Organization', '@id': `${SITE}/${OUT_DIR}/${dir}/#org`, name: d.enName, alternateName: altNames(K, d.ar), url: K?.website || undefined, foundingDate: K?.foundingDate || undefined, description: A?.desc ? cut(textOnly(A.desc, ctx), 300) : undefined, parentOrganization: K?.parentEn ? { '@type': 'Organization', name: K.parentEn } : undefined, address: K?.hqEn ? { '@type': 'PostalAddress', addressLocality: K.hqEn, addressCountry: 'EG' } : undefined, sameAs: K?.sameAs || undefined }],
    }));
    if (arIndex) hubUrls.push(devUrl);
  }
  // developers index
  fs.mkdirSync(path.join(OUT_DIR, 'developers'), { recursive: true });
  const dCanon = `${SITE}/${OUT_DIR}/developers/`;
  const blurb = (d) => C.developers[d.en]?.ar?.short ? textOnly(C.developers[d.en].ar.short) : `${nOffers(d.list.length)}`;
  fs.writeFileSync(path.join(OUT_DIR, 'developers', 'index.html'), `${head(`شركات التطوير العقاري في مصر ومشروعاتها – وحدات للبيع | ${BRAND}`, `نبذة عن ${devHubs.map((d) => d.ar).join(' و')} ووحداتهم المتاحة للبيع بالأسعار وخطط السداد الرسمية.`, dCanon, img(props[0]?.img), alt(dCanon, devHubs.some((d) => EN_ENTITY.developers(d).index) ? `${SITE}/${EN_DIR}/developers/` : ''))}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-8">
${crumbs([{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }, { name: 'المطورين', href: `/${OUT_DIR}/developers/` }])}
<h1 class="text-2xl md:text-3xl font-bold mb-6">شركات التطوير العقاري – مشروعات ووحدات للبيع</h1>
<div class="grid gap-4 md:grid-cols-2">
${devHubs.map((d) => `<a href="/${OUT_DIR}/developers/${d.en}/" class="block border border-white/10 rounded-xl p-5 hover:border-white/30"><h2 class="text-xl font-bold mb-1">${esc(d.ar)}</h2><p class="text-sm text-white/60">${esc(d.enName)} · ${nOffers(d.list.length)}</p><p class="text-sm text-white/70 mt-2 leading-7">${esc(blurb(d))}</p></a>`).join('\n')}
</div>
</main>
${footer()}
</body>
</html>
`);
  hubUrls.push(dCanon);
}

// ---------- main index ----------
const sections = [...areas.values()].sort((x, y) => y.list.length - x.list.length).map((a) => `<section class="mb-10">
<h2 class="text-xl font-bold mb-4"><a href="/${OUT_DIR}/${a.en}/" class="hover:underline">${esc(kindsPhrase(a.list))} للبيع في ${esc(a.ar)}</a></h2>
<div class="grid gap-4 md:grid-cols-3">
${a.list.slice(0, 6).map(card).join('\n')}
</div>
${a.list.length > 6 ? `<p class="mt-3"><a href="/${OUT_DIR}/${a.en}/" class="g hover:underline">كل العروض في ${esc(a.ar)} (${a.list.length})</a></p>` : ''}
</section>`).join('\n');
const areaChips = [...areas.values()].map((a) => chip(`/${OUT_DIR}/${a.en}/`, `عقارات للبيع في ${a.ar}`)).join('');
fs.writeFileSync(path.join(OUT_DIR, 'index.html'), `${head(`شقق وفيلات ومحلات للبيع بالتقسيط في مصر | ${BRAND}`, 'عقارات للبيع بالتقسيط واستلام فوري في التجمع الخامس والمقطم و6 أكتوبر والشيخ زايد والعاصمة الإدارية والساحل الشمالي من هايد بارك وبالم هيلز وماونتن فيو والغنيم.', `${SITE}/${OUT_DIR}/`, img(props[0]?.img), alt(`${SITE}/${OUT_DIR}/`, `${SITE}/${EN_DIR}/`))}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-8">
${crumbs([{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }])}
<h1 class="text-2xl md:text-3xl font-bold mb-4">شقق وفيلات ومحلات للبيع بالتقسيط في مصر</h1>
<div class="flex flex-wrap gap-2 mb-4">${areaChips}</div>
<div class="flex flex-wrap gap-2 mb-4">${filters.filter((f) => !f.area && !f.compound).map((f) => chip(`/${OUT_DIR}/${f.dir}/`, f.kw)).join('')}</div>
<div class="flex flex-wrap gap-2 mb-4">${downPageLinks.map((x) => chip(x.href, x.text)).join('')}${[...areas.values()].filter((a) => [...compounds.values()].filter((c) => c.area.en === a.en && c.list.length).length >= 3).map((a) => chip(`/guides/best-compounds-${a.en}/`, `أفضل كمبوندات ${a.ar}`)).join('')}</div>
<div class="flex flex-wrap gap-2 mb-8">${chip(`/${OUT_DIR}/developers/`, 'المطورين')}${devGroups.map((d) => chip(`/${OUT_DIR}/developers/${d.en}/`, `مشروعات ${d.ar}`)).join('')}</div>
${sections}
</main>
${footer()}
</body>
</html>
`);

// ---------- stale listing pages (slug changed, e.g. area corrected) -> redirect ----------
{
  const current = new Map(props.map((p) => [String(p.id), slugOf(p)]));
  for (const f of PREV_FILES) {
    const m = f.match(/-(\d+)\.html$/);
    if (!m || !current.has(m[1])) continue;
    const slug = current.get(m[1]);
    const file = path.join(OUT_DIR, f);
    if (f === slug + '.html' || fs.existsSync(file)) continue;
    const to = `${SITE}/${OUT_DIR}/${slug}.html`;
    fs.writeFileSync(file, `<!DOCTYPE html><html lang="ar"><head><meta charset="UTF-8"><title>Ascend</title><link rel="canonical" href="${to}"><meta name="robots" content="noindex,follow"><meta http-equiv="refresh" content="0; url=${to}"></head><body><a href="${to}">${to}</a></body></html>\n`);
  }
}

// ---------- organisation schema + about page ----------
const ORG = {
  '@context': 'https://schema.org', '@type': 'RealEstateAgent', '@id': `${SITE}/#org`,
  name: BIZ.nameEn, alternateName: [BIZ.nameAr, 'Ascend', 'اسيند العقارية'], url: `${SITE}/`,
  sameAs: ['https://g.page/r/CWK9CUqVOxRBEBQ', 'https://www.facebook.com/ascendrealestate369', 'https://www.youtube.com/channel/UCu-PrpJesu5clMSxsSlV12A', 'https://www.instagram.com/ascendrealestates/', 'https://www.tiktok.com/@ascendrealestates'], hasMap: 'https://g.page/r/CWK9CUqVOxRBEBQ',
  image: img(props[0]?.img) || undefined,
  telephone: '+' + PHONE, email: BIZ.email, priceRange: 'EGP',
  founder: { '@type': 'Person', name: BIZ.owner },
  taxID: BIZ.tax,
  identifier: [{ '@type': 'PropertyValue', propertyID: 'السجل التجاري – ' + BIZ.crOffice, value: BIZ.cr }, { '@type': 'PropertyValue', propertyID: 'رقم التسجيل الضريبي', value: BIZ.tax }],
  address: { '@type': 'PostalAddress', streetAddress: BIZ.offices[0].street, addressLocality: BIZ.offices[0].city, addressRegion: BIZ.offices[0].region, addressCountry: 'EG' },
  department: BIZ.offices.slice(1).map((o) => ({ '@type': 'RealEstateAgent', name: `${BIZ.nameEn} – ${o.name}`, telephone: '+' + PHONE, url: `${SITE}/about/`, address: { '@type': 'PostalAddress', streetAddress: o.street, addressLocality: o.city, addressRegion: o.region, addressCountry: 'EG' } })),
  areaServed: [...areas.values()].map((a) => a.ar),
  knowsAbout: ['شقق للبيع بالتقسيط', 'فيلات للبيع', 'شاليهات الساحل الشمالي', 'محلات ومكاتب للبيع', ...[...compounds.values()].slice(0, 12).map((c) => c.ar)],
};
// Company profile (vision, mission, values) from the Ascend brand guidelines; shared by /about/ and /en/about/.
const BRAND_IMG = (n, alt, w, h, cls, eager) => `<img src="/images/brand/${n}" alt="${esc(alt)}" width="${w}" height="${h}" class="${cls}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
const PROFILE = {
  ar: {
    hero: 'شعار شركة أسيند للتسويق العقاري Ascend Real Estate', tag: 'شريكك في النمو العقاري', tag2: 'حلول حديثة. أقصى تأثير.',
    nameT: 'ليه اسمنا Ascend؟', name: 'Ascend معناها الصعود. الاسم بيعبر عن الحركة لأعلى والنمو والوصول لمستويات أعلى من النجاح والتميز. وده اللي بنشتغل عليه: نساعد عملاءنا يرتقوا بمشروعاتهم العقارية ويوصلوا بيها لأفضل مكانة ممكنة في السوق.',
    cards: [['رؤيتنا', 'نكون الشريك الرائد والأكثر ثقة في التسويق العقاري، ونمكّن عملاءنا من الوصول لآفاق جديدة ونجاح مستمر في مشروعاتهم.'], ['رسالتنا', 'نقدم حلول تسويق عقاري مبتكرة واستراتيجية بتجمع بين الإبداع والفاعلية، عشان نعزز قيمة العقار وحضوره في السوق، وهدفنا أفضل عائد ممكن لعملائنا.']],
    valuesT: 'قيمنا', values: [['الارتقاء', 'سعي مستمر للتطوير ومعايير أعلى.'], ['الابتكار', 'أساليب وحلول تسويقية جديدة ومبدعة.'], ['التميز', 'خدمات عالية الجودة تتخطى التوقعات.'], ['الشراكة', 'علاقات قوية ومستدامة مع عملائنا.'], ['الشفافية', 'وضوح وأمانة في كل تعاملاتنا.']],
    idT: 'هويتنا', id: 'رمزنا حرف a على شكل سهم صاعد: بداية اسم Ascend، واتجاهنا دايمًا لفوق.', alts: ['تصميم هوية Ascend: Modern Solutions. Maximum Impact.', 'رمز Ascend: حرف a على شكل سهم صاعد', 'تصميم هوية Ascend: Your Partner in Real Estate Growth'],
  },
  en: {
    hero: 'Ascend Real Estate logo', tag: 'Your partner in real estate growth', tag2: 'Modern solutions. Maximum impact.',
    nameT: 'Why “Ascend”?', name: 'Ascend is a real estate marketing company that helps its clients elevate their real estate projects and reach their full market potential. The name stands for upward movement, growth, and reaching higher levels of success and excellence.',
    cards: [['Our vision', 'To be the leading and most trusted partner in real estate marketing, empowering our clients to reach new horizons and continued success in their projects.'], ['Our mission', 'To deliver innovative, strategic real estate marketing that combines creativity with effectiveness, strengthening property value and market presence, with the best possible return for our clients as the goal.']],
    valuesT: 'Our values', values: [['Ascension', 'A continuous pursuit of improvement and higher standards.'], ['Innovation', 'New and creative marketing methods and solutions.'], ['Excellence', 'High-quality services that exceed expectations.'], ['Partnership', 'Strong, sustainable relationships with our clients.'], ['Transparency', 'Clarity and honesty in all our dealings.']],
    idT: 'Our identity', id: 'Our symbol is the letter “a” drawn as a rising arrow: the first letter of Ascend, always pointing up.', alts: ['Ascend brand design: Modern Solutions. Maximum Impact.', 'Ascend symbol: the letter a as a rising arrow', 'Ascend brand design: Your Partner in Real Estate Growth'],
  },
};
const profileHtml = (t) => `<figure class="mb-8">${BRAND_IMG('ascend-logo-hero.webp', t.hero, 1600, 579, 'w-full h-auto rounded-2xl border border-white/10', true)}</figure>
<p class="text-xl md:text-2xl font-bold g">${esc(t.tag)}</p>
<p class="text-white/70 mb-6">${esc(t.tag2)}</p>
<h2 class="text-xl font-bold mt-8 mb-3">${esc(t.nameT)}</h2>
<p class="mb-6">${esc(t.name)}</p>
<div class="grid md:grid-cols-2 gap-4 mb-8">${t.cards.map(([h, x]) => `<section class="border border-white/10 bg-white/5 rounded-2xl p-6"><h2 class="text-xl font-bold g mb-2">${esc(h)}</h2><p>${esc(x)}</p></section>`).join('')}</div>
<h2 class="text-xl font-bold mt-8 mb-3">${esc(t.valuesT)}</h2>
<ul class="grid sm:grid-cols-2 gap-3 mb-8">${t.values.map(([h, x]) => `<li class="border border-white/10 rounded-xl p-4 sm:last:col-span-2"><b class="g">${esc(h)}</b><br>${esc(x)}</li>`).join('')}</ul>
<h2 class="text-xl font-bold mt-8 mb-3">${esc(t.idT)}</h2>
<p class="mb-4">${esc(t.id)}</p>
<div class="grid grid-cols-3 gap-3 mb-8">${['ascend-modern-solutions.webp', 'ascend-symbol.webp', 'ascend-real-estate-growth.webp'].map((n, i) => BRAND_IMG(n, t.alts[i], 700, n === 'ascend-symbol.webp' ? 700 : 928, 'w-full h-full object-cover rounded-xl border border-white/10')).join('')}</div>`;
const ABOUT_OG = `${SITE}/images/brand/ascend-og.jpg`;
fs.mkdirSync('about', { recursive: true });
const aboutTitle = `من نحن – ${BIZ.nameAr} (Ascend Real Estate) | سجل تجاري ${BIZ.cr}`;
const aboutDesc = `${BIZ.nameAr} وسيط عقاري مسجل بالسجل التجاري رقم ${BIZ.cr} ورقم تسجيل ضريبي ${BIZ.tax}. عروض رسمية من المطورين في التجمع الخامس والمقطم و6 أكتوبر والعاصمة والساحل الشمالي.`;
fs.writeFileSync('about/index.html', `${head(aboutTitle, aboutDesc, `${SITE}/about/`, ABOUT_OG, alt(`${SITE}/about/`, `${SITE}/en/about/`))}
<body>
${nav.replace('href="/en/properties/"', 'href="/en/about/"')}
<main class="max-w-5xl mx-auto px-4 py-8 leading-8">
${crumbs([{ name: 'الرئيسية', href: '/' }, { name: 'من نحن', href: '/about/' }])}
<h1 class="text-2xl md:text-3xl font-bold mb-4">من نحن – ${esc(BIZ.nameAr)} (Ascend Real Estate)</h1>
<p class="mb-4">Ascend Real Estate منشأة وساطة وتسويق عقاري مسجلة رسميًا في مصر، بيديرها ${esc(BIZ.owner)}، ولها مقر رئيسي في منوف وفرعين في التجمع الخامس والشيخ زايد. بنعرض وحدات المطورين بأسعارهم وخطط سدادهم الرسمية، وبنساعدك تقارن بين المشروعات وتختار الوحدة المناسبة لميزانيتك.</p>
${profileHtml(PROFILE.ar)}
<h2 class="text-xl font-bold mt-8 mb-3">البيانات الرسمية للمنشأة</h2>
<table class="w-full text-sm border border-white/10 mb-6"><tbody>
<tr class="border-b border-white/10"><th class="text-right p-3 w-56">الاسم التجاري</th><td class="p-3">${esc(BIZ.nameAr)} – Ascend Realstate</td></tr>
<tr class="border-b border-white/10"><th class="text-right p-3">صاحب المنشأة</th><td class="p-3">${esc(BIZ.owner)}</td></tr>
<tr class="border-b border-white/10"><th class="text-right p-3">رقم السجل التجاري</th><td class="p-3">${BIZ.cr} – ${esc(BIZ.crOffice)}</td></tr>
<tr class="border-b border-white/10"><th class="text-right p-3">تاريخ القيد</th><td class="p-3">15 يوليو 2025</td></tr>
<tr class="border-b border-white/10"><th class="text-right p-3">رقم التسجيل الضريبي</th><td class="p-3">${BIZ.tax} – مصلحة الضرائب المصرية</td></tr>
<tr class="border-b border-white/10"><th class="text-right p-3">النشاط</th><td class="p-3">${esc(BIZ.activity)}</td></tr>
${BIZ.offices.map((o) => `<tr class="border-b border-white/10"><th class="text-right p-3">${esc(o.name)}</th><td class="p-3">${esc(officeLine(o))}</td></tr>`).join('\n')}
<tr><th class="text-right p-3">التواصل</th><td class="p-3"><a href="tel:+${PHONE}" class="g">01004104887</a> · <a href="mailto:${BIZ.email}" class="g">${BIZ.email}</a></td></tr>
</tbody></table>
<h2 class="text-xl font-bold mt-8 mb-3">بنشتغل إزاي</h2>
<ul class="list-disc pr-6 mb-6">
<li>الأسعار والمساحات وخطط السداد في إعلاناتنا مأخوذة من عروض وقوائم المطورين الرسمية.</li>
<li>الصور من المواد الرسمية للمطور، وكل صورة خاصة بالوحدة أو المشروع المعروض بس.</li>
<li>الأسعار "تبدأ من" وبتتأكد وقت الحجز حسب المتاح.</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">المناطق اللي بنغطيها</h2>
<div class="flex flex-wrap gap-2 mb-6">${[...areas.values()].map((a) => chip(`/${OUT_DIR}/${a.en}/`, `عقارات للبيع في ${a.ar}`)).join('')}</div>
<h2 class="text-xl font-bold mt-8 mb-3">المشروعات</h2>
<div class="flex flex-wrap gap-2 mb-6">${[...compounds.values()].map((c) => chip(`/${OUT_DIR}/${c.en}/`, c.ar)).join('')}</div>
</main>
${footer()}
${ld({ ...ORG, '@type': 'RealEstateAgent' })}
</body>
</html>
`);

// ---------- buyer guides (/guides/): sourced articles + installment calculator ----------
{
  const REVIEWED = { d: 7, m: 12, y: 2026 }, REVIEWED_ISO = '2026-12-07';
  const reh = filterByDir.get('north-coast/ras-el-hekma');
  const rehList = reh ? reh.list : [];
  const rehRows = priceRows(rehList, (p) => { const c = compoundOf(p); return `${kindOf(p).ar}${c ? ` – <a class="g hover:underline" href="/${OUT_DIR}/${c.en}/">${esc(c.ar)}</a>` : ''}`; });
  const exUnit = props.find((p) => /WY-BO-19-A103/.test(p.description || ''));
  const src = (list) => `<section class="border-t border-white/10 pt-6 mt-10 text-sm text-white/60"><h2 class="font-bold mb-2">المصادر</h2><ol class="list-decimal pr-6 leading-7">${list.map(([t, u]) => `<li>${u ? `<a href="${u}" rel="nofollow noopener" target="_blank" class="hover:underline">${esc(t)}</a>` : esc(t)}</li>`).join('')}</ol></section>`;
  const G = [
    {
      slug: 'ras-el-hekma-investment-2026',
      title: 'الاستثمار في رأس الحكمة 2026: الأرقام الرسمية والأسعار المتاحة | Ascend',
      h1: 'الاستثمار في رأس الحكمة 2026: الأرقام الرسمية والأسعار المتاحة',
      desc: 'دليل الاستثمار في رأس الحكمة: صفقة ADQ بـ35 مليار دولار، خطة مدن للمدينة، حجم الطلب على الساحل الشمالي، وأسعار الوحدات المتاحة حاليًا من المطورين.',
      body: `<p class="text-lg leading-9 mb-6"><b>الخلاصة:</b> رأس الحكمة منطقة على الساحل الشمالي اشترت حقوق تطويرها مجموعة ADQ الإماراتية في 2024، ومدن بتطوّر عليها مدينة جديدة. الطلب عليها جزء كبير منه استثماري، وأغلب المعروض حاليًا وحدات تحت الإنشاء بأنظمة تقسيط طويلة، فالقرار محتاج حساب للمدة اللي فلوسك هتفضل فيها قبل الاستلام.</p>
<h2 class="text-xl font-bold mt-8 mb-3">صفقة رأس الحكمة بالأرقام</h2>
<ul class="list-disc pr-6 leading-8 text-white/85">
<li>في فبراير 2024 وقّعت الحكومة المصرية اتفاق استثمار مع تحالف بقيادة ADQ بإجمالي 35 مليار دولار، منها 24 مليار دولار مقابل حقوق تطوير رأس الحكمة [1].</li>
<li>الحكومة المصرية محتفظة بحصة 35% في المشروع، والتقديرات الرسمية إنه يجذب استثمارات تصل لحوالي 150 مليار دولار [2].</li>
<li>المنطقة على بعد حوالي 350 كم شمال غرب القاهرة، والمشروع مخطط على مساحة أكبر من 170 مليون متر مربع [1].</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">خطة مدن للمدينة</h2>
<p class="leading-8 text-white/85">حسب الـ Fact Sheet الرسمي من مدن: المدينة على شريط ساحلي أطول من 44 كم، ومخططة لطاقة سكانية 2 مليون نسمة و310 ألف وحدة سكنية وأكتر من 50 فندق، وبتبعد حوالي 3 ساعات بالعربية عن القاهرة وساعتين عن الإسكندرية [3].</p>
<h2 class="text-xl font-bold mt-8 mb-3">حجم الطلب</h2>
<ul class="list-disc pr-6 leading-8 text-white/85">
<li>حسب تقرير The Board Consulting لأول 9 شهور من 2026 (حسب Daily News Egypt)، الساحل الشمالي أخد 43% من مبيعات أكبر 10 مطورين، بزيادة 35% [4].</li>
</ul>
<p class="text-xs text-white/50 mt-2">ملحوظة: أرقام The Board Consulting بتغطي العقود المسجلة في التقرير، مش كل صفقات السوق.</p>
${rehRows.length ? `<h2 class="text-xl font-bold mt-8 mb-3">أسعار الوحدات المتاحة في رأس الحكمة عندنا</h2>${table('الوحدة', rehRows)}<p class="text-xs text-white/50 mt-2">محسوبة تلقائيًا من ${rehList.length} إعلان منشور وقت تحديث الصفحة؛ مصدر وتاريخ كل سعر مكتوب في الإعلان نفسه. <a class="g hover:underline" href="/${OUT_DIR}/north-coast/ras-el-hekma/">شوف كل عقارات رأس الحكمة</a></p>` : ''}
<h2 class="text-xl font-bold mt-8 mb-3">قبل ما تستثمر: حاجات لازم تحسبها</h2>
<ul class="list-disc pr-6 leading-8 text-white/85">
<li>أغلب العروض تحت الإنشاء والاستلام بعد 3 إلى 4 سنين حسب عروض المطورين المنشورة، يعني فلوسك هتفضل في الأقساط من غير دخل خلال الفترة دي.</li>
<li>الأسعار في قوائم المطورين "تبدأ من" وبتتغير؛ بعض القوائم بتكون متوسطات تقديرية، فاطلب عرض السعر الرسمي للوحدة نفسها قبل الحجز.</li>
<li>احسب وديعة الصيانة (غالبًا نسبة من سعر الوحدة بتتدفع على دفعة واحدة قبل أو مع الاستلام حسب العقد) ضمن التكلفة. <a class="g hover:underline" href="/guides/installment-calculator/">استخدم حاسبة التقسيط</a>.</li>
<li>إحنا مش بننشر عائد إيجار متوقع لأن مفيش بيانات تشغيل فعلية للمنطقة لسه؛ أي رقم عائد بيتقالك محتاج تسأل عن مصدره.</li>
</ul>
${src([['المكتب الإعلامي لحكومة أبوظبي – ADQ-led consortium to invest USD35bn in Egypt (فبراير 2024)', 'https://www.mediaoffice.abudhabi/en/economy/adq-led-consortium-to-invest-usd35bn-in-egypt/'], ['The National – Egypt receives $14bn tranche from UAE to develop Ras Al Hekma (مايو 2024)', 'https://www.thenationalnews.com/business/economy/2024/05/15/egypt-receives-14bn-tranche-from-uae-to-develop-ras-al-hekma'], ['Fact Sheet رأس الحكمة الرسمي من مدن (نسخة مرسلة من فريق مبيعات المطور، 2026)', ''], ['Daily News Egypt – مبيعات العقار 1.065 تريليون جنيه في 9 شهور 2026 (The Board Consulting)', 'https://www.dailynewsegypt.com/2026/11/08/egypts-real-estate-sales-reach-egp-1-065trn-in-9m-2026-up-2/']])}`,
    },
    {
      slug: 'buying-property-in-egypt-from-abroad', en: 'buying-property-in-egypt',
      title: 'شراء عقار في مصر من الخارج وتملك الأجانب: التوكيل والشروط 2026 | Ascend',
      h1: 'شراء عقار في مصر من الخارج وتملك الأجانب: التوكيل والشروط',
      desc: 'إزاي تشتري شقة في مصر وأنت مقيم في السعودية أو الخليج: التوكيل من القنصلية واعتماده، وشروط تملك الأجانب حسب القانون 230 لسنة 1996 (عقارين و4000 م² ومنع البيع 5 سنين).',
      body: `<p class="text-lg leading-9 mb-6"><b>الخلاصة:</b> المصري المقيم بالخارج يقدر يشتري من غير ما ينزل، بتوكيل رسمي من السفارة أو القنصلية المصرية لشخص يثق فيه. والأجنبي يقدر يتملك سكن في مصر بشروط القانون 230 لسنة 1996. الكلام ده معلومات عامة مش استشارة قانونية، وراجع محامي قبل التوقيع.</p>
<h2 class="text-xl font-bold mt-8 mb-3">لو أنت مصري مقيم بالخارج</h2>
<ol class="list-decimal pr-6 leading-8 text-white/85">
<li>اختار الوحدة واطلب عرض السعر الرسمي وخطة السداد من المطور مكتوبة.</li>
<li>اعمل توكيل رسمي في السفارة أو القنصلية المصرية التابع لها محل إقامتك؛ السفارات والقنصليات بتحرر التوكيلات الرسمية للمقيمين بالخارج من غير ما يرجعوا مصر [1].</li>
<li>التوكيل لازم يحدد العمل المطلوب، زي الشراء أو البيع أو التأجير لعقار [2]. نصيحتنا: خلّيه توكيل خاص بالوحدة والتعاقد بدل توكيل عام بصلاحيات مفتوحة.</li>
<li>التوكيل المحرر أمام القنصل المصري بالخارج لازم توقيع القنصل يتعتمد من وزارة الخارجية المصرية علشان الشهر العقاري يعتد بيه [3].</li>
<li>الدفع يبقى بتحويل لحساب المطور الرسمي باسم الشركة، مش لحساب شخصي، واحتفظ بكل الإيصالات.</li>
</ol>
<h2 class="text-xl font-bold mt-8 mb-3">لو أنت أجنبي (غير مصري)</h2>
<ul class="list-disc pr-6 leading-8 text-white/85">
<li>التملك بيحكمه القانون 230 لسنة 1996، والحد الأقصى عقارين للسكن (لك ولأسرتك المباشرة)، ومساحة كل عقار ما تزيدش عن 4,000 متر مربع [4].</li>
<li>ممنوع التصرف في العقار قبل 5 سنين من التملك، ورئيس الوزراء يقدر يستثني من شرط العقارين والمساحة ومنع البيع، والاختصاص ده اتفوّض لوزير العدل بقرار رئيس الوزراء رقم 2563 لسنة 2015 [5].</li>
<li>الشركة بتعتبر أجنبية في القانون ده لو أغلب رأس مالها مش مملوك لمصريين، حتى لو مسجلة في مصر [4].</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">اتأكد من الوسيط</h2>
<p class="leading-8 text-white/85">الحكومة البريطانية بتنبه مواطنيها إن الوسطاء العقاريين في مصر مش خاضعين لتنظيم زي اللي في بريطانيا [6]. اطلب دايمًا رقم السجل التجاري للوسيط وعنوانه. بيانات Ascend الرسمية (سجل تجاري ${BIZ.cr} ورقم تسجيل ضريبي ${BIZ.tax}) منشورة في <a class="g hover:underline" href="/about/">صفحة من نحن</a>.</p>
<p class="leading-8 text-white/85 mt-4"><a class="g hover:underline" href="/en/properties/" lang="en">Browse our listings in English</a> · <a class="g hover:underline" href="/${OUT_DIR}/">كل العقارات المتاحة</a></p>
${src([['Egypt Telegraph – تفاصيل استخراج التوكيلات للمصريين بالخارج (نوفمبر 2026)', 'https://www.egypttelegraph.com/202798'], ['المال – تعليمات القنصلية المصرية بالرياض لعمل التوكيلات', 'https://almalnews.com/1774090/تعليمات-جديدة-صادرة-عن-الشهر-العقاري-لعمل/'], ['فيتو – الشهر العقاري يصدر ضوابط اعتماد التوكيلات المحررة في الخارج', 'https://www.vetogate.com/5642898'], ['Al Tamimi & Co – Foreign Ownership of Real Estate in Egypt', 'https://tamimi.com/law-update-articles/foreign-ownership-of-real-estate-in-egypt'], ['نص القانون 230 لسنة 1996 وشروط تملك الأجانب (lawyeregypt.net)', 'https://lawyeregypt.net/?p=23553'], ['GOV.UK – Buying Property in Egypt', 'https://www.gov.uk/guidance/buying-property-in-egypt']])}`,
    },
    {
      slug: 'installment-calculator',
      title: 'حاسبة التقسيط العقاري ووديعة الصيانة – احسب المقدم والقسط | Ascend',
      h1: 'حاسبة التقسيط العقاري: احسب المقدم والقسط ووديعة الصيانة',
      desc: 'احسب مقدم الشقة والقسط الشهري أو الربع سنوي ووديعة الصيانة، مع مثال حقيقي من عرض وحدة رسمي في وادي يم رأس الحكمة من مدن.',
      body: `<p class="text-lg leading-9 mb-6"><b>الخلاصة:</b> أغلب المطورين بيقسموا السعر لمقدم (غالبًا 5% أو 10%) وأحيانًا دفعة تانية بعد كام شهر، والباقي أقساط متساوية شهرية أو ربع سنوية، وفوقهم وديعة صيانة بتتحسب كنسبة من السعر وبتتدفع مرة واحدة حسب العقد. الحاسبة تحت بتطلع لك الأرقام دي تقريبيًا.</p>
<section class="border border-white/10 rounded-xl p-5 mb-8" id="calc">
<div class="grid gap-4 md:grid-cols-3 text-sm">
<label>سعر الوحدة (جنيه)<input id="cP" type="number" value="21202000" class="w-full mt-1 p-2 rounded bg-white/10"></label>
<label>المقدم %<input id="cD" type="number" value="5" step="0.5" class="w-full mt-1 p-2 rounded bg-white/10"></label>
<label>دفعة تانية بعد 3 شهور %<input id="cS" type="number" value="5" step="0.5" class="w-full mt-1 p-2 rounded bg-white/10"></label>
<label>مدة التقسيط (سنين)<input id="cY" type="number" value="8" class="w-full mt-1 p-2 rounded bg-white/10"></label>
<label>نظام الأقساط<select id="cF" class="w-full mt-1 p-2 rounded bg-white/10"><option value="4" selected>ربع سنوي</option><option value="12">شهري</option><option value="2">نصف سنوي</option></select></label>
<label>وديعة الصيانة %<input id="cM" type="number" value="10" step="0.5" class="w-full mt-1 p-2 rounded bg-white/10"></label>
</div>
<div id="cOut" class="mt-5 leading-8"></div>
<p class="text-xs text-white/50 mt-3">نتيجة تقريبية؛ جدول السداد الرسمي من المطور هو المرجع.</p>
</section>
<script>(()=>{const $=(i)=>document.getElementById(i),f=(n)=>Math.round(n).toLocaleString('en-US');const run=()=>{const P=+$('cP').value||0,D=+$('cD').value||0,S=+$('cS').value||0,Y=+$('cY').value||0,F=+$('cF').value||4,M=+$('cM').value||0;const n=Math.max(1,Y*F-(S>0?Math.max(1,Math.round(F/4)):0));const rest=P*(1-(D+S)/100);const per=F===12?'شهري':F===2?'نصف سنوي':'ربع سنوي';$('cOut').innerHTML='المقدم: <b>'+f(P*D/100)+'</b> جنيه'+(S>0?'<br>الدفعة التانية بعد 3 شهور: <b>'+f(P*S/100)+'</b> جنيه':'')+'<br>عدد الأقساط: <b>'+n+'</b> قسط '+per+'<br>قيمة القسط: <b class="g">'+f(rest/n)+'</b> جنيه<br>وديعة الصيانة: <b>'+f(P*M/100)+'</b> جنيه<br>الإجمالي شامل الصيانة: <b>'+f(P*(1+M/100))+'</b> جنيه';};['cP','cD','cS','cY','cF','cM'].forEach((i)=>$(i).addEventListener('input',run));run();})();</script>
<h2 class="text-xl font-bold mt-8 mb-3">مثال حقيقي: عرض وحدة رسمي من مدن</h2>
<p class="leading-8 text-white/85">ده جدول سداد وحدة WY-BO-19-A103 (شقة غرفتين 157.1 م² في بوليفارد وادي يم – رأس الحكمة) من عرض الوحدة الرسمي اللي أصدرته مدن بتاريخ 21 سبتمبر 2026 [1]:</p>
<table class="w-full text-sm border border-white/10 mt-3"><tbody>
<tr class="border-b border-white/10"><th class="text-right p-3 bg-white/5 w-56">سعر الوحدة</th><td class="p-3">21,202,000 جنيه</td></tr>
<tr class="border-b border-white/10"><th class="text-right p-3 bg-white/5">المقدم 5% (21 سبتمبر 2026)</th><td class="p-3">1,060,100 جنيه</td></tr>
<tr class="border-b border-white/10"><th class="text-right p-3 bg-white/5">5% بعد 3 شهور (21 ديسمبر 2026)</th><td class="p-3">1,060,100 جنيه</td></tr>
<tr class="border-b border-white/10"><th class="text-right p-3 bg-white/5">الأقساط</th><td class="p-3">31 قسط ربع سنوي × 615,542 جنيه (2.90% لكل قسط) من مارس 2027 لحد سبتمبر 2034</td></tr>
<tr class="border-b border-white/10"><th class="text-right p-3 bg-white/5">وديعة الصيانة 10%</th><td class="p-3">2,120,200 جنيه، مستحقة مع القسط رقم 16 بتاريخ 21 سبتمبر 2030</td></tr>
<tr><th class="text-right p-3 bg-white/5">الإجمالي شامل الصيانة</th><td class="p-3">23,322,200 جنيه</td></tr>
</tbody></table>
<p class="text-sm text-white/60 mt-3">لاحظ إن وديعة الصيانة لوحدها قريبة من 3.5 أضعاف القسط الربع سنوي، فلازم تكون محسوبة في ميزانيتك من الأول. القيم الافتراضية في الحاسبة فوق مضبوطة على المثال ده.${exUnit ? ` <a class="g hover:underline" href="/${OUT_DIR}/${slugOf(exUnit)}.html">شوف إعلان الوحدة</a>` : ''}</p>
${src([['عرض الوحدة الرسمي WY-BO-19-A103 – Modon Ras El Hekma، جدول السداد "8 Years EGP – REH – Wadi Yemm"، تاريخ الإصدار 21 سبتمبر 2026 (مرسل من فريق مبيعات المطور)', '']])}`,
    },
  ];
  // "أفضل كمبوندات في [منطقة]": one comparison guide per area with 3+ compounds, every number computed from our live listings
  for (const a of areas.values()) {
    const cs = [...compounds.values()].filter((c) => c.area.en === a.en && c.list.length);
    if (cs.length < 3) continue;
    const rows = cs.map((c) => { const st = compoundStats(c.list), ls = lstats(c.list), d = devOf(c.list[0]); return { c, st, ls, d, sh: C.compounds[c.en]?.ar?.short || '' }; })
      .sort((x, y) => y.st.n - x.st.n || (x.st.avgPpm || 9e9) - (y.st.avgPpm || 9e9));
    const withPpm = rows.filter((r) => r.st.avgPpm), cheapPpm = [...withPpm].sort((x, y) => x.st.avgPpm - y.st.avgPpm)[0];
    const lowDown = rows.filter((r) => r.ls.minDown !== null).sort((x, y) => x.ls.minDown - y.ls.minDown)[0];
    const longest = [...rows].sort((x, y) => y.ls.maxYears - x.ls.maxYears)[0];
    const rtmRows = rows.filter((r) => r.ls.rtm);
    const aSh = C.areas[a.en]?.ar?.short || '';
    const cell = (s) => `<td class="p-3 whitespace-nowrap">${s}</td>`;
    const table = `<div class="overflow-x-auto"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="text-right p-3">الكمبوند</th><th class="text-right p-3">المطور</th><th class="text-right p-3">الوحدات عندنا</th><th class="text-right p-3">السعر يبدأ من</th><th class="text-right p-3">متوسط سعر المتر</th><th class="text-right p-3">أقل مقدم</th><th class="text-right p-3">أطول تقسيط</th><th class="text-right p-3">استلام فوري</th></tr></thead><tbody>${rows.map((r) => `<tr class="border-b border-white/10">${cell(`<a class="g hover:underline" href="/${OUT_DIR}/${r.c.en}/">${esc(r.c.ar)}</a>`)}${cell(r.d ? `<a class="g hover:underline" href="${devHref(r.d)}">${esc(r.d.ar)}</a>` : '–')}${cell(r.st.n)}${cell(`${money(r.st.minP)} جنيه`)}${cell(r.st.avgPpm ? `${money(r.st.avgPpm)} جنيه` : '–')}${cell(r.ls.minDown !== null ? `${r.ls.minDown}%` : '–')}${cell(r.ls.maxYears ? esc(yrsTxt(r.ls.maxYears)) : '–')}${cell(r.ls.rtm ? `أيوه (${r.ls.rtm})` : '–')}</tr>`).join('')}</tbody></table></div>`;
    const picks = [
      cheapPpm && `<li><strong>أقل متوسط سعر متر:</strong> <a class="g hover:underline" href="/${OUT_DIR}/${cheapPpm.c.en}/">${esc(cheapPpm.c.ar)}</a> (حوالي ${money(cheapPpm.st.avgPpm)} جنيه للمتر في عروضنا).</li>`,
      lowDown && `<li><strong>أقل مقدم:</strong> <a class="g hover:underline" href="/${OUT_DIR}/${lowDown.c.en}/">${esc(lowDown.c.ar)}</a> (مقدم من ${lowDown.ls.minDown}%).</li>`,
      longest?.ls.maxYears && `<li><strong>أطول مدة تقسيط:</strong> <a class="g hover:underline" href="/${OUT_DIR}/${longest.c.en}/">${esc(longest.c.ar)}</a> (لحد ${esc(yrsTxt(longest.ls.maxYears))}).</li>`,
      rtmRows.length && `<li><strong>استلام فوري:</strong> ${rtmRows.map((r) => `<a class="g hover:underline" href="/${OUT_DIR}/${r.c.en}/">${esc(r.c.ar)}</a>`).join('، ')}.</li>`,
    ].filter(Boolean).join('');
    const cards = rows.map((r) => `<section class="mb-6"><h3 class="text-lg font-bold mb-1"><a class="g hover:underline" href="/${OUT_DIR}/${r.c.en}/">${esc(r.c.ar)}</a>${r.d ? ` – ${esc(r.d.ar)}` : ''}</h3>${r.sh ? `<p class="leading-8 text-white/85">${esc(r.sh)}</p>` : ''}<p class="text-sm text-white/70 mt-1">${nUnits(r.st.n)} متاحة عندنا: ${esc(typesOf(r.c.list))}، الأسعار ${esc(rangeAr(r.st.minP, r.st.maxP, ' جنيه'))}.</p></section>`).join('');
    G.push({
      slug: `best-compounds-${a.en}`,
      title: cut(`أفضل كمبوندات ${a.ar} ${YEAR} – مقارنة الأسعار والتقسيط`, 64) + ` | ${BRAND}`,
      desc: cut(`مقارنة ${nComp(rows.length)} في ${a.ar}: السعر يبدأ من، متوسط سعر المتر، أقل مقدم، أطول تقسيط والاستلام الفوري، محسوبة من العروض المتاحة دلوقتي.`, 158),
      h1: `أفضل كمبوندات ${a.ar} ${YEAR}: مقارنة بالأسعار وخطط السداد`,
      body: `<p class="leading-8 text-white/85 mb-4">${aSh ? esc(aSh) + ' ' : ''}مفيش كمبوند "أفضل" لكل الناس، الاختيار بيتوقف على ميزانيتك والمقدم اللي تقدر عليه وهل محتاج تستلم دلوقتي. علشان كده الصفحة دي بتقارن ${nComp(rows.length)} في <a class="g hover:underline" href="/${OUT_DIR}/${a.en}/">${esc(a.ar)}</a> بالأرقام، وكل رقم محسوب من العروض الرسمية المتاحة عندنا وبيتحدّث مع كل تحديث للأسعار.</p>
<h2 class="text-xl font-bold mb-3 mt-8">الخلاصة السريعة</h2><ul class="list-disc pr-6 leading-8 mb-6">${picks}</ul>
<h2 class="text-xl font-bold mb-3 mt-8">جدول المقارنة</h2>${table}
<p class="text-sm text-white/60 mt-3">متوسط سعر المتر = سعر الوحدة ÷ مساحتها، متوسط على الوحدات المتاحة عندنا في كل كمبوند. ${PRICE_NOTE_AR}</p>
<h2 class="text-xl font-bold mb-3 mt-8">نبذة عن كل كمبوند</h2>${cards}
<section class="border border-[#22e584]/40 bg-white/5 rounded-2xl p-6 mt-8"><h2 class="text-lg font-bold mb-2">محتار بين كمبوندين؟</h2><p class="text-white/80 leading-8 mb-4">قولنا ميزانيتك والمساحة، ونبعتلك مقارنة بالوحدات المتاحة وخطط السداد على واتساب.</p><a href="https://wa.me/${PHONE}?text=${encodeURIComponent(`مرحبًا Ascend، عايز مقارنة بين كمبوندات ${a.ar}.\nميزانيتي حوالي: \nالمساحة: \n${SITE}/guides/best-compounds-${a.en}/`)}" data-asc="guide" class="bg-g text-black font-bold px-6 py-3 rounded-xl inline-block">اطلب مقارنة على واتساب</a></section>
<p class="text-sm mt-6"><a class="g hover:underline" href="/guides/installment-calculator/">احسب المقدم والقسط ووديعة الصيانة</a> · <a class="g hover:underline" href="/${OUT_DIR}/${a.en}/">كل العقارات للبيع في ${esc(a.ar)}</a>${keyLinks({ list: a.list, areas: [a.en] }).map((x) => ` · <a class="g hover:underline" href="${x.href}">${esc(x.text)}</a>`).join('')}</p>
${src([['أسعار وخطط سداد الوحدات: عروض المطورين الرسمية المنشورة على صفحات الوحدات في Ascend (تاريخ كل عرض مكتوب في صفحة الوحدة)', ''], ...((C.areas[a.en]?.sources) || []), ...rows.flatMap((r) => (C.compounds[r.c.en]?.sources || []).slice(0, 1))].filter((x, i, arr) => arr.findIndex((y) => y[0] === x[0]) === i).slice(0, 14))}`,
    });
  }
  // ---------- live numbers shared by the investment guides (Arabic here, English in the /en/ block) ----------
  const invRows = [...areas.values()].filter((a) => a.list.length >= 3).map((a) => ({ a, s: lstats(a.list), ppm: compoundStats(a.list).avgPpm })).sort((x, y) => y.s.n - x.s.n);
  globalThis.__invRows = invRows;
  const cell2 = (s) => `<td class="p-3 whitespace-nowrap">${s}</td>`;
  G.push({
    slug: 'real-estate-investment-egypt', en: 'real-estate-investment-egypt',
    title: `الاستثمار العقاري في مصر ${YEAR}: هل هو مربح؟ العائد والمناطق والشروط | ${BRAND}`,
    h1: `الاستثمار العقاري في مصر ${YEAR}: هل لسه مربح؟ العائد والمخاطر وأفضل المناطق`,
    desc: 'دليل الاستثمار العقاري في مصر بالأرقام: عائد الإيجار في كل منطقة، اتجاه الأسعار والتضخم، الضرائب، شروط الأجانب والإقامة مقابل العقار، ومقارنة المقدم والتقسيط في عروض المطورين.',
    faq: [
      { q: 'هل الاستثمار العقاري في مصر مربح؟', a: 'متوسط العائد الإجمالي للإيجار في مصر حوالي 7.7% سنويًا قبل المصاريف حسب Global Property Guide (الربع الأخير من 2026)، وده أقل من عائد الإيداع في البنك، فالجزء الأكبر من الربح بييجي من زيادة سعر الوحدة مع الوقت. علشان كده اختيار المنطقة والمطور وخطة السداد بيفرق أكتر من أي حاجة.' },
      { q: 'إيه أفضل منطقة للاستثمار العقاري في مصر؟', a: 'حسب هدفك: لو عايز إيجار طول السنة، القاهرة الجديدة فيها طلب إيجار قوي، والشقق الصغيرة هناك (استوديو وغرفة) بتدي أعلى عائد حسب Global Property Guide. لو هدفك زيادة السعر على مدى طويل، العاصمة الإدارية والساحل الشمالي والتجمع هي الأكثر جذبًا للمستثمرين في استطلاع Knight Frank.' },
      { q: 'هل الأجنبي يقدر يستثمر في العقار في مصر؟', a: 'أيوه، القانون 230 لسنة 1996 بيسمح للأجنبي يتملك لحد عقارين للسكن، كل واحد لحد 4,000 م²، ومايبيعش قبل 5 سنين، مع تسهيلات اتعلنت من 2023. راجع محامي قبل التوقيع لأن القواعد بتتغير.' },
      { q: 'هل شراء عقار في مصر بيدي إقامة؟', a: 'أيوه، فيه إقامة مرتبطة بقيمة العقار. المنشور حاليًا إن العقار المسجل بقيمة 100 ألف دولار أو أكتر بيدي إقامة 3 سنين قابلة للتجديد، بشرط إثبات إن الفلوس اتحولت من بره. وفيه شرائح تانية منشورة، فاتأكد من الجوازات قبل الشراء.' },
      { q: 'إيه الضرائب على بيع العقار في مصر؟', a: 'ضريبة التصرفات العقارية 2.5% من قيمة البيع، بيدفعها البايع خلال 60 يوم من البيع بعد تعديل القانون 151 لسنة 2026، والبيع لأقارب الدرجة الأولى معفي منها.' },
    ],
    body: `<p class="text-lg leading-9 mb-6"><b>الخلاصة:</b> العقار في مصر لسه بيحافظ على قيمة الفلوس قدام التضخم، لكن الربح الحقيقي مش من الإيجار لوحده. متوسط العائد الإجمالي للإيجار حوالي 7.7% في السنة قبل المصاريف [1]، في الوقت اللي سعر عائد الإيداع في البنك المركزي 20% [2]. يعني الاستثمار الناجح بيعتمد على 3 حاجات: منطقة عليها طلب حقيقي، مطور بيسلّم في معاده، وخطة تقسيط طويلة بتخلي فلوسك تشتغل وانت بتدفع على سنين.</p>
<h2 class="text-xl font-bold mt-8 mb-3">السوق فين دلوقتي؟</h2>
<ul class="list-disc pr-6 leading-8 text-white/85">
<li>أسعار الوحدات السكنية زادت حوالي 20% لـ 30% في 2025، وأكتر الزيادة كانت في التجمع والعاصمة الإدارية والساحل، والجمعية المصرية للتطوير العقاري (arD) متوقعة زيادة أهدى من 8% لـ 12% في ${YEAR} مع طلب أعلى على الوحدات الصغيرة والمتوسطة [3].</li>
<li>التضخم السنوي في مصر كان 12% في أكتوبر ${YEAR} حسب الجهاز المركزي للتعبئة والإحصاء، والبنك المركزي رفع الفايدة 1% لـ 20% في 29 أكتوبر [2].</li>
<li>الاستثمار الأجنبي في العقار المصري وصل حوالي 2.8 مليار دولار في السنة المالية المنتهية في يونيو ${YEAR}، بزيادة 47.4% عن السنة اللي قبلها [4]، وصادرات العقار (البيع لغير المقيمين) وصلت 1.5 مليار دولار في 2025 [5].</li>
<li>في استطلاع Knight Frank، العاصمة الإدارية كانت الأكثر جذبًا للمستثمرين (33.9%)، بعدها الساحل الشمالي (28%) والتجمع (27.1%)، و49% من المستثمرين السعوديين ناويين يستثمروا في مصر [6].</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">عائد الإيجار في كل منطقة</h2>
<p class="leading-8 text-white/85 mb-3">العائد الإجمالي = إيجار سنة ÷ سعر الشراء، قبل الصيانة والضرائب وشهور الفضا، والصافي عادة أقل بحوالي نقطة ونص لـ نقطتين. حسب Global Property Guide [1]:</p>
<ul class="list-disc pr-6 leading-8 text-white/85"><li>متوسط مصر: 7.68% في الربع الرابع من 2026، بعد 7.47% في الربع التاني.</li><li>القاهرة الجديدة: حوالي 11.7% للاستوديو، و9.3% للشقة غرفة، و8.7% للشقة غرفتين. يعني كل ما الشقة تصغر العائد بيزيد.</li></ul>
<p class="text-sm text-white/60 mt-3">الإيجار المفروش عائده أعلى بكتير، لكن فيه شهور فاضية ومصاريف فرش وإدارة أكتر.</p>
<h2 class="text-xl font-bold mt-8 mb-3">ابدأ بكام؟ المتاح عندنا دلوقتي في كل منطقة</h2>
<p class="leading-8 text-white/85 mb-3">الجدول ده محسوب أوتوماتيك من عروض المطورين الرسمية المتاحة عندنا، وبيتحدّث مع كل تحديث للأسعار. سعر المتر هنا سعر المطور لمشاريع جديدة في كمبوندات، مش متوسط إعادة بيع لشقق جاهزة في المنطقة كلها:</p>
<div class="overflow-x-auto"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="text-right p-3">المنطقة</th><th class="text-right p-3">الوحدات</th><th class="text-right p-3">السعر يبدأ من</th><th class="text-right p-3">متوسط سعر المتر</th><th class="text-right p-3">أقل مقدم</th><th class="text-right p-3">أطول تقسيط</th></tr></thead><tbody>${invRows.map((r) => `<tr class="border-b border-white/10">${cell2(`<a class="g hover:underline" href="/${OUT_DIR}/${r.a.en}/">${esc(r.a.ar)}</a>`)}${cell2(r.s.n)}${cell2(`${money(r.s.minP)} جنيه`)}${cell2(r.ppm ? `${money(r.ppm)} جنيه` : '–')}${cell2(r.s.minDown !== null ? `${r.s.minDown}%` : '–')}${cell2(r.s.maxYears ? esc(yrsTxt(r.s.maxYears)) : '–')}</tr>`).join('')}</tbody></table></div>
<p class="leading-8 text-white/85 mt-4">كمبوندات عليها طلب عالي دلوقتي: <a class="g hover:underline" href="/${OUT_DIR}/hyde-park-new-cairo/">شقق للبيع في هايد بارك التجمع الخامس</a> · <a class="g hover:underline" href="/${OUT_DIR}/mountain-view-icity/">ماونتن فيو آي سيتي التجمع</a> · <a class="g hover:underline" href="/${OUT_DIR}/badya-palm-hills/">شقق للبيع في بادية بالم هيلز</a> · <a class="g hover:underline" href="/${OUT_DIR}/mountain-view-ras-el-hekma/">شاليهات ماونتن فيو رأس الحكمة</a> · <a class="g hover:underline" href="/${OUT_DIR}/mokattam/apartments/">شقق للبيع في المقطم بالتقسيط</a></p>
<p class="text-sm mt-3">شوف كمان: <a class="g hover:underline" href="/${OUT_DIR}/apartments/down-payment-under-500k/">شقق بمقدم أقل من 500 ألف</a> · <a class="g hover:underline" href="/${OUT_DIR}/apartments/down-payment-under-300k/">شقق بمقدم أقل من 300 ألف</a> · <a class="g hover:underline" href="/guides/best-compounds-new-cairo/">مقارنة كمبوندات التجمع</a> · <a class="g hover:underline" href="/guides/ras-el-hekma-investment-2026/">الاستثمار في رأس الحكمة</a></p>
<h2 class="text-xl font-bold mt-8 mb-3">3 طرق للاستثمار وأيهم يناسبك</h2>
<ol class="list-decimal pr-6 leading-8 text-white/85">
<li><b>شراء تحت الإنشاء بالتقسيط:</b> أقل مقدم وأطول سداد، والمكسب من فرق السعر لحد الاستلام. المخاطرة الأساسية هي التأخير في التسليم، والوحدة مش هتجيب إيجار قبل الاستلام [1].</li>
<li><b>شراء جاهز للإيجار:</b> دخل شهري من أول يوم، وأحسن في المناطق اللي الطلب على الإيجار فيها طول السنة زي التجمع وزايد وأكتوبر. اختار من <a class="g hover:underline" href="/${OUT_DIR}/ready-to-move/">الوحدات الاستلام الفوري</a>.</li>
<li><b>مصيفي في الساحل أو السخنة:</b> إيجار موسمي عالي في الصيف، وطلب ضعيف باقي السنة. مناسب لو هتستخدمه بنفسك جزء من السنة.</li>
</ol>
<h2 class="text-xl font-bold mt-8 mb-3">التكاليف والضرائب</h2>
<ul class="list-disc pr-6 leading-8 text-white/85">
<li><b>ضريبة التصرفات العقارية:</b> 2.5% من قيمة البيع على البايع، تتدفع خلال 60 يوم بعد القانون 151 لسنة 2026 [1][7].</li>
<li><b>الضريبة العقارية السنوية:</b> 10% من صافي القيمة الإيجارية السنوية بعد خصم 30% للسكن، والسكن الخاص معفي لو صافي قيمته الإيجارية أقل من 100 ألف جنيه في السنة [1].</li>
<li><b>ضريبة دخل الإيجار:</b> بتتحسب على الإيجار بعد خصم 50% مصاريف، والنسبة حسب إجمالي دخلك [1].</li>
<li><b>وديعة الصيانة:</b> نسبة من سعر الوحدة بتتدفع قبل أو مع الاستلام حسب العقد. احسبها من الأول بـ<a class="g hover:underline" href="/guides/installment-calculator/">حاسبة التقسيط</a>.</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">لو إنت أجنبي أو مصري بالخارج</h2>
<ul class="list-disc pr-6 leading-8 text-white/85">
<li>الأجنبي يتملك لحد عقارين للسكن، كل واحد لحد 4,000 م²، وممنوع يبيع قبل 5 سنين، حسب القانون 230 لسنة 1996، وفيه قرارات من 2023 لـ 2026 خففت بعض القيود [1][8].</li>
<li>العقار المسجل في الشهر العقاري بقيمة 100 ألف دولار أو أكتر بيدي إقامة 3 سنين قابلة للتجديد ليك ولمراتك وولادك، بشرط تثبت إن الفلوس اتحولت من بره بالدولار واتغيرت في بنك معتمد [9]. وفيه شرائح تانية بتتنشر، فاتأكد من الشريحة الحالية من مصلحة الجوازات.</li>
<li>تقدر تشتري وانت بره بتوكيل من القنصلية. التفاصيل في <a class="g hover:underline" href="/guides/buying-property-in-egypt-from-abroad/">دليل الشراء من الخارج</a>.</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">5 مخاطر لازم تحسبها</h2>
<ol class="list-decimal pr-6 leading-8 text-white/85">
<li><b>تأخير التسليم:</b> اختار مطور له مشاريع اتسلمت فعلًا، واقرا بند غرامة التأخير في العقد.</li>
<li><b>السيولة:</b> بيع الوحدة ممكن ياخد شهور، فما تحطش فلوس هتحتاجها قريب [1].</li>
<li><b>شهور الفضا:</b> كل شهر من غير مستأجر بيقلل العائد، خصوصًا في المفروش [1].</li>
<li><b>الورق:</b> العقد غير المسجل حمايته أضعف من التسجيل في الشهر العقاري [1].</li>
<li><b>الفايدة:</b> طول ما فايدة البنوك عالية، ناس كتير بتفضل الإيداع، وده ممكن يبطّأ زيادة الأسعار [1].</li>
</ol>
<p class="text-sm text-white/60 mt-6">الكلام ده معلومات عامة مش نصيحة استثمارية أو قانونية. Ascend وسيط عقاري مسجل (سجل تجاري ${BIZ.cr})، ومش مستشار مالي.</p>
<section class="border border-[#22e584]/40 bg-white/5 rounded-2xl p-6 mt-8"><h2 class="text-lg font-bold mb-2">عايز ترشيح على قد ميزانيتك؟</h2><p class="text-white/80 leading-8 mb-4">قولنا المبلغ المتاح للمقدم والقسط الشهري اللي يناسبك وهدفك (إيجار ولا زيادة سعر)، ونبعتلك أنسب 3 وحدات على واتساب.</p><a href="https://wa.me/${PHONE}?text=${encodeURIComponent(`مرحبًا Ascend، عايز أستثمر في عقار.\nالمقدم المتاح: \nالقسط الشهري: \nالهدف: إيجار / زيادة سعر\n${SITE}/guides/real-estate-investment-egypt/`)}" data-asc="guide" class="bg-g text-black font-bold px-6 py-3 rounded-xl inline-block">ابعت على واتساب</a></section>
${src([['Global Property Guide – Gross rental yields in Egypt (الربع الرابع 2026)', 'https://www.globalpropertyguide.com/africa/egypt/rental-yields'], ['Arab News – التضخم الحضري في أكتوبر 2026 وقرار البنك المركزي', 'https://www.arabnews.com/business/egypts-annual-urban-inflation-eases-to-127-in-october-3010895'], ['Daily News Egypt – arD: السوق العقاري يدخل 2026 بنضج أكبر (يناير 2026)', 'https://www.dailynewsegypt.com/2026/01/11/egypts-real-estate-market-enters-2026-with-greater-maturity-after-year-of-repositioning-ard/'], ['Egyptian Streets – الاستثمار الأجنبي في العقار المصري يرتفع 47% (أكتوبر 2026)', 'https://egyptianstreets.com/2026/10/19/foreign-investment-in-egyptian-real-estate-climbs-47-percent/'], ['Zawya – صادرات العقار المصري 1.5 مليار دولار في 2025', 'https://www.zawya.com/en/business/real-estate/egypts-property-exports-reach-15bln-in-2025-marking-200-growth-over-2024-wvoxyjfj'], ['Ahram Online – تقرير Knight Frank عن تفضيلات المستثمرين', 'https://english.ahram.org.eg/News/575117.aspx'], ['أخبار اليوم – رئيس مصلحة الضرائب: مد مهلة سداد ضريبة التصرفات إلى 60 يومًا (يوليو 2026)', 'https://m.akhbarelyom.com/news/newdetails/4845118/1/رشا-عبدالعال-مد-مهلة-سداد-ضريبة-التصرفات/amp'], ['Ahram Online – تسهيل تملك الأجانب للعقارات (يوليو 2026)', 'https://english.ahram.org.eg/News/571983.aspx'], ['فيتو – شروط الإقامة الثلاثية بعقار أو وديعة (نوفمبر 2026)', 'https://www.vetogate.com/5769464']])}`,
  });

  // ---------- Sarai vs Taj City (both Madinet Masr): fixed facts from sources + live numbers from our listings ----------
  {
    const S = [...compounds.values()].find((c) => c.en === 'sarai-mnhd'), T = [...compounds.values()].find((c) => c.en === 'taj-city-mnhd');
    if (S && T) {
      const st = (c) => ({ ...lstats(c.list), ppm: compoundStats(c.list).avgPpm, types: typesOf(c.list) });
      const s = st(S), t = st(T);
      const cheaperPpm = s.ppm && t.ppm ? (s.ppm < t.ppm ? S : T) : null;
      const row = (k, a, b) => `<tr class="border-b border-white/10"><th class="text-right p-3 bg-white/5 w-48">${k}</th><td class="p-3">${a}</td><td class="p-3">${b}</td></tr>`;
      G.push({
        slug: 'sarai-vs-taj-city',
        title: cut(`سراي ولا تاج سيتي؟ مقارنة الأسعار والموقع ${YEAR}`, 64) + ` | ${BRAND}`,
        h1: `سراي ولا تاج سيتي؟ مقارنة كاملة بين مشروعي مدينة مصر ${YEAR}`,
        desc: 'مقارنة سراي وتاج سيتي من مدينة مصر: الموقع والمساحة وسنة الإطلاق، والسعر اللي بيبدأ منه وسعر المتر وأقل مقدم وأطول تقسيط من العروض المتاحة دلوقتي، ولمين يناسب كل مشروع.',
        faq: [
          { q: 'إيه الفرق بين سراي وتاج سيتي؟', a: 'الاتنين من مدينة مصر. تاج سيتي أقدم (اتطلق 2012) وأصغر (حوالي 3.6 مليون م²) وقريب من المطار ومصر الجديدة ومدينة نصر، وسراي اتطلق 2017 وأكبر (حوالي 5.5 مليون م²) على طريق السويس قدام العاصمة الإدارية.' },
          { q: 'أيهما أرخص، سراي ولا تاج سيتي؟', a: cheaperPpm ? `في العروض المتاحة عندنا دلوقتي، متوسط سعر المتر أقل في ${cheaperPpm.ar}. الأسعار بتتغير، فشوف الجدول المحدّث في الصفحة.` : 'قارن متوسط سعر المتر في الجدول المحدّث في الصفحة، لأنه محسوب من العروض المتاحة دلوقتي.' },
          { q: 'سراي ولا تاج سيتي للاستثمار؟', a: 'تاج سيتي قريب من مناطق سكن وشغل قائمة، وده بيساعد على الإيجار. سراي فيه أرض ومراحل أكتر لسه بتتطلق، وده بيدي فرص شراء بدري بسعر أقل وتقسيط أطول.' },
        ],
        body: `<p class="text-lg leading-9 mb-6"><b>الخلاصة:</b> سراي وتاج سيتي الاتنين من <a class="g hover:underline" href="/${OUT_DIR}/developers/madinet-masr/">مدينة مصر</a>، والفرق الأساسي في الموقع والمرحلة. تاج سيتي مشروع أقدم وأقرب لمصر الجديدة ومدينة نصر والمطار. سراي أكبر وأحدث، على طريق السويس قدام العاصمة الإدارية، ولسه فيه مراحل كتير بتتطلق.</p>
<h2 class="text-xl font-bold mt-8 mb-3">المقارنة في جدول</h2>
<div class="overflow-x-auto"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="p-3"></th><th class="text-right p-3"><a class="g hover:underline" href="/${OUT_DIR}/${S.en}/">سراي</a></th><th class="text-right p-3"><a class="g hover:underline" href="/${OUT_DIR}/${T.en}/">تاج سيتي</a></th></tr></thead><tbody>
${row('الموقع', 'طريق القاهرة السويس، قدام العاصمة الإدارية وجنب مدينتي [1]', 'الدائري وطريق السويس، قدام مطار القاهرة وقريب من مصر الجديدة ومدينة نصر [2]')}
${row('مساحة المشروع', 'حوالي 5.5 مليون م² [1]', 'حوالي 3.6 مليون م² [3]')}
${row('سنة الإطلاق', '2017 [4]', '2012 [4]')}
${row('ميزة مختلفة', 'محور أخضر مساحته مليون متر مربع [5]', 'مرحلة ETAJE اتطلقت على آخر قطعة سكنية في المشروع [6]')}
${row('الوحدات المتاحة عندنا', `${s.n}: ${esc(s.types)}`, `${t.n}: ${esc(t.types)}`)}
${row('السعر يبدأ من', `${money(s.minP)} جنيه`, `${money(t.minP)} جنيه`)}
${row('متوسط سعر المتر', s.ppm ? `${money(s.ppm)} جنيه` : '–', t.ppm ? `${money(t.ppm)} جنيه` : '–')}
${row('أقل مقدم', s.minDown !== null ? `${s.minDown}%` : '–', t.minDown !== null ? `${t.minDown}%` : '–')}
${row('أطول تقسيط', s.maxYears ? esc(yrsTxt(s.maxYears)) : '–', t.maxYears ? esc(yrsTxt(t.maxYears)) : '–')}
${row('نطاق المساحات', esc(rangeAr(s.minA, s.maxA, ' م²')), esc(rangeAr(t.minA, t.maxA, ' م²')))}
</tbody></table></div>
<p class="text-sm text-white/60 mt-3">الأسعار والمقدم والتقسيط محسوبين أوتوماتيك من عروض مدينة مصر الرسمية المتاحة عندنا. ${PRICE_NOTE_AR}</p>
<h2 class="text-xl font-bold mt-8 mb-3">تاج سيتي يناسب مين؟</h2>
<ul class="list-disc pr-6 leading-8 text-white/85">
<li>اللي شغله أو عيلته في مصر الجديدة أو مدينة نصر أو قريب من المطار، وعايز مشوار يومي أقصر.</li>
<li>اللي عايز مشروع ساكن فيه ناس فعلًا وخدمات شغالة، والمستثمر اللي هدفه إيجار من ناس شغالة في شرق القاهرة.</li>
<li>لاحظ إن المشروع قرب يخلص مراحله السكنية [6]، فالمتاح من المطور بيقل مع الوقت.</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">سراي يناسب مين؟</h2>
<ul class="list-disc pr-6 leading-8 text-white/85">
<li>اللي عايز يدخل بدري في مرحلة جديدة بخطة سداد طويلة، ويستفيد من زيادة السعر لحد الاستلام.</li>
<li>اللي شغله ناحية العاصمة الإدارية أو مدينتي أو الشروق.</li>
<li>اللي بيدوّر على مساحات خضرا كبيرة جوه المشروع [5].</li>
</ul>
<section class="border border-[#22e584]/40 bg-white/5 rounded-2xl p-6 mt-8"><h2 class="text-lg font-bold mb-2">لسه محتار؟</h2><p class="text-white/80 leading-8 mb-4">ابعتلنا الميزانية والمساحة، ونبعتلك أحسن وحدة متاحة في كل مشروع جنب بعض بخطة السداد.</p><a href="https://wa.me/${PHONE}?text=${encodeURIComponent(`مرحبًا Ascend، محتار بين سراي وتاج سيتي.\nميزانيتي: \nالمساحة: \n${SITE}/guides/sarai-vs-taj-city/`)}" data-asc="guide" class="bg-g text-black font-bold px-6 py-3 rounded-xl inline-block">قارن لي على واتساب</a></section>
<p class="text-sm mt-6"><a class="g hover:underline" href="/guides/best-compounds-mostakbal-city/">مقارنة كمبوندات مستقبل سيتي</a> · <a class="g hover:underline" href="/guides/best-compounds-new-cairo/">مقارنة كمبوندات التجمع</a></p>
${src([['Zawya – مدينة مصر تطلق Elan في سراي (مساحة سراي وموقعه)', 'https://www.zawya.com/en/press-release/companies-news/madinet-masr-launches-elan-its-latest-project-in-sarai-dpf396dv'], ['Madinet Masr – التقرير السنوي 2023: Our Developments', 'https://ir.madinetmasr.com/annual-reports/2023/documents/Our-Developments.pdf'], ['Daily News Egypt – مدينة مصر تزود استثمارات الإنشاء في سراي وتاج سيتي', 'https://www.dailynewsegypt.com/?p=824851'], ['Madinet Masr – About us (الخط الزمني وتواريخ الإطلاق)', 'https://madinetmasr.com/about-us'], ['Madinet Masr – Our Story', 'https://madinetmasr.com/our-story'], ['Zawya – إطلاق ETAJE على آخر قطعة سكنية في تاج سيتي', 'https://www.zawya.com/en/press-release/companies-news/madinet-masr-launches-etaje-in-taj-citys-final-residential-plot-in-new-cairo-1498368']])}`,
      });
    }
  }
  fs.rmSync('guides', { recursive: true, force: true });
  const gUrls = [];
  for (const g of G) {
    const dir = path.join('guides', g.slug), canonical = `${SITE}/guides/${g.slug}/`;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), `${head(g.title, g.desc, canonical, img(props[0]?.img), '<meta property="article:modified_time" content="' + REVIEWED_ISO + '">' + (g.en ? '\n' + alt(canonical, `${SITE}/${EN_DIR.split('/')[0]}/guides/${g.en}/`) : ''))}
<body>
${nav}
<main class="max-w-3xl mx-auto px-4 py-8">
${crumbs([{ name: 'الرئيسية', href: '/' }, { name: 'أدلة الشراء', href: '/guides/' }, { name: g.h1, href: `/guides/${g.slug}/` }])}
<h1 class="text-2xl md:text-3xl font-bold mb-2">${esc(g.h1)}</h1>
<p class="text-xs text-white/50 mb-6">إعداد فريق Ascend Real Estate · آخر مراجعة ${dayAr(REVIEWED)} · كل رقم في الصفحة له مصدر في الآخر</p>
${g.body}
${(g.faq || []).length ? `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-xl font-bold mb-4">أسئلة شائعة</h2>${g.faq.map((f) => `<details class="border border-white/10 rounded-xl p-4 mb-3"><summary class="font-bold cursor-pointer">${esc(f.q)}</summary><p class="mt-3 text-white/80 leading-8">${esc(f.a)}</p></details>`).join('\n')}</section>` : ''}
${g.en ? `<p class="text-sm mt-6"><a class="g hover:underline" lang="en" href="/${EN_DIR.split('/')[0]}/guides/${g.en}/">Read this guide in English</a></p>` : ''}
</main>
${footer()}
${(g.faq || []).length ? ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: g.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }) : ''}
${ld({ '@context': 'https://schema.org', '@type': 'Article', headline: g.h1, description: g.desc, inLanguage: 'ar', datePublished: REVIEWED_ISO, dateModified: REVIEWED_ISO, mainEntityOfPage: canonical, author: { '@type': 'Organization', name: BIZ.nameEn, url: `${SITE}/about/` }, publisher: { '@id': `${SITE}/#org` } })}
</body>
</html>
`);
    gUrls.push(canonical);
  }
  fs.writeFileSync(path.join('guides', 'index.html'), `${head(`أدلة شراء العقار في مصر – خطوات وأرقام ومصادر | ${BRAND}`, 'أدلة عملية لشراء عقار في مصر: أفضل الكمبوندات في كل منطقة بالأرقام، الاستثمار في رأس الحكمة، الشراء من الخارج، وحاسبة التقسيط ووديعة الصيانة.', `${SITE}/guides/`, img(props[0]?.img))}
<body>
${nav}
<main class="max-w-3xl mx-auto px-4 py-8">
${crumbs([{ name: 'الرئيسية', href: '/' }, { name: 'أدلة الشراء', href: '/guides/' }])}
<h1 class="text-2xl md:text-3xl font-bold mb-6">أدلة شراء العقار في مصر</h1>
<div class="grid gap-4">${G.map((g) => `<a href="/guides/${g.slug}/" class="block border border-white/10 rounded-xl p-5 hover:border-white/30"><h2 class="text-lg font-bold mb-1">${esc(g.h1)}</h2><p class="text-sm text-white/60">${esc(g.desc)}</p></a>`).join('\n')}</div>
</main>
${footer()}
</body>
</html>
`);
  globalThis.__guideUrls = [`${SITE}/guides/`, ...gUrls];
}

// ---------- English pages (/en/properties/) for Gulf buyers and Egyptians abroad ----------
{
  const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
  globalThis.__prevEnFiles = walk(EN_DIR).filter((f) => /-\d+\.html$/.test(f)).map((f) => path.basename(f));
  fs.rmSync('en', { recursive: true, force: true });
  fs.mkdirSync(EN_DIR, { recursive: true });
  const AREA_EN = { 'mokattam': 'Mokattam', 'mostakbal-city': 'Mostakbal City', 'madinaty': 'Madinaty', 'new-capital': 'New Administrative Capital', 'sheikh-zayed': 'Sheikh Zayed', '6th-of-october': '6th of October', 'north-coast': 'North Coast', 'alexandria': 'Alexandria', 'new-cairo': 'New Cairo' };
  const COMP_EN = { 'px-palm-hills': 'PX Palm Hills', 'the-one-mall-mokattam': 'The One Mall Mokattam', 'mountain-view-1-1': 'Mountain View 1.1', 'mountain-view-icity': 'Mountain View iCity', 'mountain-view-icity-october': 'Mountain View iCity October', 'wadi-yemm-modon-ras-el-hekma': 'Wadi Yemm Ras El Hekma', 'el-patio-town': 'El Patio Town', 'mivida-the-place': 'The Place Mivida', 'cairo-business-park': 'Cairo Business Park' };
  const tc = (s) => s.replace(/-/g, ' ').replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  const areaEn = (a) => C.areas[a.en]?.nameEn || AREA_EN[a.en] || tc(a.en);
  const compEn = (c) => C.compounds[c.en]?.nameEn || COMP_EN[c.en] || tc(c.en);
  const KIND_EN = { apartment: ['Apartment', 'Apartments'], villa: ['Villa', 'Villas'], 'twin-house': ['Twin House', 'Twin Houses'], townhouse: ['Townhouse', 'Townhouses'], ivilla: ['iVilla', 'iVillas'], chalet: ['Chalet', 'Chalets'], studio: ['Studio', 'Studios'], duplex: ['Duplex', 'Duplexes'], penthouse: ['Penthouse', 'Penthouses'], office: ['Office', 'Offices'], shop: ['Shop', 'Shops'], clinic: ['Clinic', 'Clinics'] };
  const kEn = (p) => KIND_EN[kindOf(p).en] || KIND_EN.apartment;
  const kindsEn = (list) => { const cnt = new Map(); for (const p of list) { const k = kEn(p)[1]; cnt.set(k, (cnt.get(k) || 0) + 1); } const pls = [...cnt.entries()].sort((x, y) => y[1] - x[1]).map((e) => e[0]).slice(0, 3); return pls.length > 1 ? pls.slice(0, -1).join(', ') + ' & ' + pls[pls.length - 1] : pls[0]; };
  const FIN_EN = { 'متشطبة بالكامل': 'Fully finished', 'نصف تشطيب': 'Semi-finished' };
  const enProps = props.filter(hasEn);
  const used = new Set(), ET = new Map();
  for (const p of enProps) {
    const k = kEn(p)[0], a = areaOf(p), c = compoundOf(p);
    const b = Number(p.beds) > 0 && !NO_ROOMS.includes(kindOf(p).en) ? `${p.beds}-Bedroom ` : '';
    const sz = Number(p.area) > 0 ? ` ${p.area} m²` : '';
    let t = [`${b}${k}${sz} for Sale in ${areaEn(a)}${c ? ' – ' + compEn(c) : ''}`, `${b}${k}${sz} for Sale in ${c ? compEn(c) : areaEn(a)}`, `${b}${k}${sz} for Sale in ${areaEn(a)}`, `${k}${sz} for Sale in ${areaEn(a)}`].find((v) => v.length <= 64) || `${k} for Sale in ${areaEn(a)}`;
    if (used.has(t)) t = `${t} – EGP ${(Number(p.price) / 1e6).toFixed(1)}M`;
    used.add(t); ET.set(p.id, t);
  }
  const headEn = (title, desc, canonical, image, extra = '') => head(title, desc, canonical, image, extra).replace('<html lang="ar" dir="rtl">', '<html lang="en" dir="ltr">').replace('content="ar_EG"', 'content="en_US"');
  const navEn = (arHref) => `<header class="border-b border-white/10"><div class="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
<a href="/${EN_DIR}/" class="text-2xl font-bold g">ASCEND</a>
<nav class="flex gap-4 text-sm"><a href="/${EN_DIR}/" class="hover:underline">Properties for sale</a><a href="/en/guides/" class="hover:underline">Guides</a><a href="/en/about/" class="hover:underline">About</a><a href="${arHref}" class="hover:underline" lang="ar">العربية</a></nav>
</div></header>`;
  const footerEn = `<footer class="border-t border-white/10 mt-12"><div class="max-w-5xl mx-auto px-4 py-6 text-sm text-white/60 leading-7">
<p>Ascend Real Estate (${esc(BIZ.nameAr)}) · Registered real estate brokerage in Egypt · Commercial Register ${BIZ.cr} · Tax ID ${BIZ.tax}</p>
<p>Offices: Menouf (registered head office), New Cairo – North 90th Street, Sheikh Zayed – District 7 · <a href="tel:+${PHONE}" class="hover:underline">+20 100 410 4887</a> · <a href="mailto:${BIZ.email}" class="hover:underline">${BIZ.email}</a></p>
<p>Prices are "starting from" figures taken from developers' official price lists and are confirmed at booking.</p>
<p><a href="https://g.page/r/CWK9CUqVOxRBEBM/review" target="_blank" rel="noopener" class="g hover:underline">⭐ Review Ascend on Google</a> · <a href="https://g.page/r/CWK9CUqVOxRBEBQ" target="_blank" rel="noopener" class="hover:underline">Our client reviews on Google Maps</a> · <a href="https://www.facebook.com/ascendrealestate369" target="_blank" rel="noopener" class="hover:underline">Facebook</a> · <a href="https://www.youtube.com/channel/UCu-PrpJesu5clMSxsSlV12A" target="_blank" rel="noopener" class="hover:underline">YouTube</a> · <a href="https://www.instagram.com/ascendrealestates/" target="_blank" rel="noopener" class="hover:underline">Instagram</a> · <a href="https://www.tiktok.com/@ascendrealestates" target="_blank" rel="noopener" class="hover:underline">TikTok</a></p>
</div></footer>`;
  const cardEn = (p) => `<a href="/${EN_DIR}/${slugOf(p)}.html" class="block rounded-xl border border-white/10 overflow-hidden hover:border-white/30">
<img src="${esc(img(p.img || (p.images || [])[0] || ''))}" alt="${esc(ET.get(p.id))}" width="400" height="192" class="w-full h-48 object-cover" loading="lazy" decoding="async">
<div class="p-4"><h3 class="font-bold mb-1">${esc(ET.get(p.id))}</h3><p class="text-sm text-white/60">${esc(p.locationEn || '')}</p><p class="g font-bold mt-2">From EGP ${money(p.price)}</p>${planLineEn(p)}</div></a>`;
  const yrsEn = (n) => `${n} years`;
  // Related searches (English): keyword anchors to the indexable English page built for each keyword.
  const phrasesEn = (c, list) => {
    const gs = phraseGroups(list, (p) => { const k = kEn(p)[0], b = Number(p.beds) || 0; return b > 0 && !NO_ROOMS.includes(kindOf(p).en) ? `${b}-bedroom ${k.toLowerCase()}` : k; }); if (!gs.length) return '';
    return `<section class="leading-8 mt-10"><h2 class="text-xl font-bold mb-3">What are you looking for in ${esc(compEn(c))}?</h2><ul class="list-disc pl-5 text-white/90 mb-6">${gs.map((g) => `<li><b>${esc(g.k[0].toUpperCase() + g.k.slice(1))} for sale in ${esc(compEn(c))}</b>: ${[g.l.length > 1 ? `${g.l.length} units` : '', g.hasArea ? (g.amin === g.amax ? `${g.amin} m²` : `${g.amin}–${g.amax} m²`) : '', g.hasPrice ? `from EGP ${money(g.price)}` : '', g.pct ? `${g.pct}% down payment` : '', g.y ? `installments up to ${g.y} year${g.y === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}.</li>`).join('')}</ul></section>`;
  };
  const FAMN = { apartments: 'Apartments', villas: 'Villas', chalets: 'Chalets', offices: 'Offices', shops: 'Shops & Clinics' };
  const enC = (c) => { const e = EN_ENTITY.compounds(c); return e.exists && e.index ? `/${EN_DIR}/${c.en}/` : ''; };
  const enA = (a) => { const e = EN_ENTITY.areas(a); return e.exists && e.index ? `/${EN_DIR}/${a.en}/` : ''; };
  const enFam = (c, g) => { const f = filterByDir.get(`${c.en}/${g.en}`); if (!f || !enC(c)) return ''; const l = C.compounds[c.en]?.en ? f.list : f.list.filter(hasEn); return l.length >= MIN_INDEX ? `/${EN_DIR}/${c.en}/${g.en}/` : ''; };
  const relEn = ({ c, a, d, fam, self, max = 14 }) => {
    const out = [], add = (href, text) => { if (href && href !== self && !out.some((x) => x.text === text)) out.push({ href, text }); };
    fam = fam || famMain(c ? c.list : a ? a.list : props);
    if (c && enC(c)) {
      add(enFam(c, fam) || enC(c), `${FAMN[fam.en]} for sale in ${compEn(c)}`);
      for (const g of FAMILIES) if (g !== fam) add(enFam(c, g), `${FAMN[g.en]} for sale in ${compEn(c)}`);
      add(enC(c), `${compEn(c)} prices ${YEAR}`); add(enC(c), `${compEn(c)} payment plans`); add(enC(c), `${compEn(c)} price per m²`);
    }
    if (a && enA(a)) { add(enA(a), `Property for sale in ${areaEn(a)}`); add(enA(a), `${FAMN[fam.en]} for sale in ${areaEn(a)}`); add(enA(a), `Compounds in ${areaEn(a)}`); }
    if (d) { const e = EN_ENTITY.developers(d); if (e.exists && e.index) add(`/${EN_DIR}/developers/${d.en}/`, `${d.enName} projects ${YEAR}`); }
    if (a) for (const o of [...compounds.values()].filter((o) => o.area.en === a.en && (!c || o.en !== c.en) && enC(o)).sort((x, y) => y.list.length - x.list.length).slice(0, 6)) { const g = famMain(o.list); add(enFam(o, g) || enC(o), `${FAMN[g.en]} for sale in ${compEn(o)}`); }
    return out.slice(0, max);
  };
  const relHtmlEn = (items) => items.length ? `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-lg font-bold mb-3">Related searches</h2><div class="flex flex-wrap gap-2">${items.map((x) => `<a href="${x.href}" class="border border-white/20 rounded-full px-4 py-1 text-sm hover:border-white/50">${esc(x.text)}</a>`).join('')}</div></section>` : '';
  const planLineEn = (p) => { const pl = payPlanOf(p, downOf(p), yearsOf(p)); return pl ? `<p class="text-sm text-white/80 mt-1">${pl.pct}% down · approx. EGP ${money(pl.monthly)}/month</p>` : ''; };
  const tableEn = (head1, rows) => `<div class="overflow-x-auto"><table class="w-full text-sm border border-white/10">
<thead><tr class="bg-white/5"><th class="p-3 text-left">${esc(head1)}</th><th class="p-3 text-left">Sizes</th><th class="p-3 text-left">Listings</th><th class="p-3 text-left">Starting from</th></tr></thead>
<tbody>${rows.map(([k, r]) => `<tr class="border-t border-white/10"><td class="p-3">${k}</td><td class="p-3">${r.amax ? (r.amin === r.amax ? `${r.amin} m²` : `${r.amin}–${r.amax} m²`) : '—'}</td><td class="p-3">${r.n}</td><td class="p-3 g font-bold">EGP ${money(r.min)}</td></tr>`).join('')}</tbody></table></div>`;
  const page = ({ file, canonical, arUrl, title, desc, image, trail, body, ldObj, noindex = false }) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${headEn(title, desc, canonical, image, noindex ? '<meta name="robots" content="noindex,follow">' : alt(arUrl, canonical))}
<body>
${navEn(arUrl.replace(SITE, ''))}
<main class="max-w-5xl mx-auto px-4 py-8">
${crumbs(trail)}
${body}
</main>
${footerEn}
${[].concat(ldObj || []).filter(Boolean).map(ld).join('\n')}
</body>
</html>
`);
    return noindex ? null : canonical;
  };
  const enUrls = [];
  const T0 = { name: 'Home', href: '/' }, T1 = { name: 'Properties for sale in Egypt', href: `/${EN_DIR}/` };
  // listing pages
  for (const p of enProps) {
    const a = areaOf(p), c = compoundOf(p), d0 = devOf(p), t = ET.get(p.id), canonical = enUrlOf(p);
    const images = (Array.isArray(p.images) && p.images.length ? p.images : [p.img]).filter(Boolean).map(img);
    const fin = FIN_EN[finishingOf(p)] || '', rtm = isRTM(p), sd = srcDateOf(p);
    const rows = [['Property type', kEn(p)[0]], ['District', areaEn(a)], ['Compound', c ? compEn(c) : ''], ['Developer', d0 ? d0.enName : ''], ['Bedrooms', Number(p.beds) > 0 ? String(p.beds) : Number(p.bedsEst) > 0 ? `about ${p.bedsEst} (typical for this model – please confirm with us)` : ''], ['Bathrooms', Number(p.baths) > 0 ? String(p.baths) : ''], ['Built-up area', Number(p.area) > 0 ? `${p.area} m²` : ''], ['Finishing', fin], ['Delivery', rtm ? 'Ready to move' : ''], ['Price', `Starting from EGP ${money(p.price)}`], ['Price list date', sd ? `${sd.d} ${MONTH_EN[sd.m]} ${sd.y}` : '']].filter((r) => r[1]);
    const wa = `https://wa.me/${PHONE}?text=${encodeURIComponent(`Hello Ascend, I am interested in ${t} (code ${p.id}), starting from EGP ${money(p.price)}.\nCould you send me the latest price and the available payment plan?\n${canonical}`)}`;
    const plE = payPlanOf(p, downOf(p), yearsOf(p));
    const related = (c ? compounds.get(c.en).list : areas.get(a.en).list).filter((x) => x.id !== p.id && hasEn(x)).slice(0, 6);
    const trail = [T0, T1, enAreaSet.has(a.en) ? { name: `Properties for sale in ${areaEn(a)}`, href: `/${EN_DIR}/${a.en}/` } : null, c && enCompSet.has(c.en) ? { name: compEn(c), href: `/${EN_DIR}/${c.en}/` } : null, { name: t, href: `/${EN_DIR}/${slugOf(p)}.html` }].filter(Boolean);
    enUrls.push(page({
      file: path.join(EN_DIR, slugOf(p) + '.html'), canonical, arUrl: urlOf(p), image: images[0], trail, noindex: !EN_INDEX_AREAS.has(a.en),
      title: `${t} | Ascend`, desc: cut(`${t}. Starting from EGP ${money(p.price)}. ${p.descriptionEn}`, 158),
      body: `<h1 class="text-2xl md:text-3xl font-bold mb-2">${esc(t)}</h1>
${p.titleEn ? `<p class="text-white/70 mb-4">${esc(p.titleEn)}</p>` : ''}
<p class="text-2xl font-bold g mb-1">Starting from EGP ${money(p.price)}</p>
${plE ? `<p class="text-white/80 mb-4">${plE.pct}% down (EGP ${money(plE.down)}) and about EGP ${money(plE.monthly)} a month over ${yrsEn(plE.y)}</p>` : '<div class="mb-4"></div>'}
<div class="flex flex-wrap gap-3 mb-6"><a href="${wa}" data-asc="listing-top" class="bg-g text-black font-bold px-6 py-3 rounded-xl">Get the latest price on WhatsApp</a><a href="tel:+${PHONE}" data-asc="listing-top" class="border border-white/20 font-bold px-6 py-3 rounded-xl">Call now +20 100 410 4887</a><button type="button" data-asc-plan="The payment plan" class="border border-[#22e584] g font-bold px-6 py-3 rounded-xl">Get payment plan</button></div>
<div class="grid gap-3 ${images.length > 1 ? 'md:grid-cols-2' : ''} mb-6">
${images.map((src, i) => `<img src="${esc(src)}" alt="${esc(t)} – photo ${i + 1}" width="800" height="533" class="w-full rounded-xl object-cover max-h-[420px]" loading="${i ? 'lazy' : 'eager'}"${i ? ' decoding="async"' : ' fetchpriority="high"'}>`).join('\n')}
</div>
<div class="flex flex-wrap gap-3 mb-8"><a href="${wa}" data-asc="listing" class="bg-g text-black font-bold px-6 py-3 rounded-xl">Enquire on WhatsApp</a><button type="button" data-asc-plan="A site visit" class="border border-white/20 px-6 py-3 rounded-xl">Book a site visit</button><a href="${urlOf(p)}" lang="ar" class="border border-white/20 px-6 py-3 rounded-xl">الإعلان بالعربي</a></div>
<section class="mb-10"><h2 class="text-xl font-bold mb-3">Unit details</h2><table class="w-full text-sm border border-white/10"><tbody>
${rows.map(([k, v]) => `<tr class="border-b border-white/10"><th class="text-left p-3 w-48 bg-white/5">${esc(k)}</th><td class="p-3">${esc(v)}</td></tr>`).join('\n')}
</tbody></table></section>
${plE ? `<section class="mb-10"><h2 class="text-xl font-bold mb-3">Example payment plan for this unit</h2><table class="w-full text-sm border border-white/10"><tbody>${[['Unit price', `EGP ${money(p.price)}`], [`Down payment (${plE.pct}%)`, `EGP ${money(plE.down)}`], [`Balance over ${yrsEn(plE.y)}`, `EGP ${money(plE.rest)}`], ['Approx. monthly installment', `EGP ${money(plE.monthly)}`], ['Approx. quarterly installment', `EGP ${money(plE.quarterly)}`]].map(([k, v]) => `<tr class="border-b border-white/10"><th class="text-left p-3 w-48 bg-white/5">${esc(k)}</th><td class="p-3">${esc(v)}</td></tr>`).join('')}</tbody></table><p class="text-xs text-white/50 mt-2">An estimate with equal installments, excluding interest and the maintenance deposit; the developer confirms the actual plan at booking.</p></section>` : ''}
<section class="leading-8 mb-10"><h2 class="text-xl font-bold mb-3">About this ${esc(kEn(p)[0].toLowerCase())}</h2><p>${esc(p.descriptionEn).replace(/\n/g, '<br>')}</p></section>
<section class="border border-[#22e584]/40 bg-white/5 rounded-2xl p-6 mb-10"><h2 class="text-xl font-bold mb-2">Interested in this ${esc(kEn(p)[0].toLowerCase())}?</h2><p class="text-white/80 leading-8 mb-4">Message us on WhatsApp and we will confirm availability, the final price and the payment plan${c ? ` in ${esc(compEn(c))}` : ''}, and arrange a site visit if you like.</p><div class="flex flex-wrap gap-3"><a href="${wa}" data-asc="listing-bottom" class="bg-g text-black font-bold px-6 py-3 rounded-xl">Chat on WhatsApp</a><a href="tel:+${PHONE}" data-asc="listing-bottom" class="border border-white/20 font-bold px-6 py-3 rounded-xl">Call</a><button type="button" data-asc-plan="A site visit" class="border border-white/20 px-6 py-3 rounded-xl">Book a site visit</button></div></section>
${(() => {
  const L = (kind, x, label) => { const e = EN_ENTITY[kind](x).exists, href = e ? enEntityUrl(kind, x).replace(SITE, '') : `/${OUT_DIR}/${kind === 'developers' ? 'developers/' : ''}${x.en}/`, sh = C[kind][x.en]?.en?.short; return `<li><a class="g hover:underline font-bold" href="${href}"${e ? '' : ' lang="ar"'}>${esc(label)}</a>${sh ? ' – ' + esc(textOnly(sh)) : ''}</li>`; };
  return `<section class="border-t border-white/10 pt-8 mb-10"><h2 class="text-xl font-bold mb-3">About the compound, developer and area</h2><ul class="list-disc pl-6 leading-8 text-white/85">${[c ? L('compounds', compounds.get(c.en), compEn(c)) : '', d0 ? L('developers', d0, d0.enName) : '', L('areas', a, areaEn(a))].join('')}</ul></section>`;
})()}
${related.length ? `<section class="border-t border-white/10 pt-8"><h2 class="text-xl font-bold mb-4">More properties for sale in ${esc(c ? compEn(c) : areaEn(a))}</h2><div class="grid gap-4 md:grid-cols-3">${related.map(cardEn).join('\n')}</div></section>` : ''}
${relHtmlEn(relEn({ c, a, d: d0, fam: familyOf(p), self: `/${EN_DIR}/${slugOf(p)}.html` }))}`,
      ldObj: { '@context': 'https://schema.org', '@type': 'RealEstateListing', name: t, description: plain(p.descriptionEn), url: canonical, image: images, inLanguage: 'en', offers: { '@type': 'Offer', price: Number(p.price) || undefined, priceCurrency: 'EGP', availability: 'https://schema.org/InStock' }, address: { '@type': 'PostalAddress', addressLocality: plain(p.locationEn || ''), addressCountry: 'EG' }, floorSize: Number(p.area) > 0 ? { '@type': 'QuantitativeValue', value: Number(p.area), unitCode: 'MTK' } : undefined, numberOfRooms: Number(p.beds) || undefined },
    }));
  }
  // hub pages: area / compound / developer, with editorial content when content/*.json has an "en" block
  const chipEn = (href, text) => `<a href="${href}" class="border border-white/20 rounded-full px-4 py-1 text-sm hover:border-white/50">${esc(text)}</a>`;
  const cardAnyEn = (p) => hasEn(p) ? cardEn(p) : `<a href="${urlOf(p).replace(SITE, '')}" lang="ar" class="block rounded-xl border border-white/10 overflow-hidden hover:border-white/30">
<img src="${esc(img(p.img || (p.images || [])[0] || ''))}" alt="${esc(plain(p.titleEn) || seoTitleOf(p))}" width="400" height="192" class="w-full h-48 object-cover" loading="lazy" decoding="async">
<div class="p-4"><h3 class="font-bold mb-1" lang="en">${esc(plain(p.titleEn) || seoTitleOf(p))}</h3><p class="text-sm text-white/60">${esc(p.locationEn || p.location || '')} · Arabic listing</p><p class="g font-bold mt-2">From EGP ${money(p.price)}</p>${planLineEn(p)}</div></a>`;
  const hrefEn = (kind, x) => (EN_ENTITY[kind](x).exists ? enEntityUrl(kind, x) : `${SITE}/${OUT_DIR}/${kind === 'developers' ? 'developers/' : ''}${x.en}/`).replace(SITE, '');
  const linkListEn = (items) => items.map(([href, t]) => `<a class="g hover:underline" href="${href}">${esc(t)}</a>`).join(', ');
  const ppmHtmlEn = (list, name) => { const rows = ppmRows(list, (p) => kEn(p)[0]); return rows.length < 2 ? '' : `<section class="leading-8 mt-10"><h2 class="text-xl font-bold mb-3">Price per m² in ${esc(name)} ${YEAR} by unit type</h2><p class="text-white/85 mb-4">These figures come only from the units we list, not the whole market. The median means half of the units cost less per m² and half cost more.</p><div class="overflow-x-auto"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="p-3 text-left">Unit type</th><th class="p-3 text-left">Median price per m²</th><th class="p-3 text-left">Lowest to highest</th><th class="p-3 text-left">Units</th></tr></thead><tbody>${rows.map((x) => `<tr class="border-t border-white/10"><td class="p-3">${esc(x.k)}</td><td class="p-3 g font-bold whitespace-nowrap">EGP ${money(x.med)}</td><td class="p-3 whitespace-nowrap">${x.lo === x.hi ? money(x.lo) : `${money(x.lo)} – ${money(x.hi)}`}</td><td class="p-3">${x.n}</td></tr>`).join('')}</tbody></table></div></section>`; };
  const typesHtmlEn = (list, where) => typeBlocks(list.filter(hasEn), 5).map(({ t, l, top }) => { const s = lstats(l); return `<section class="leading-8 mt-10"><h2 class="text-xl font-bold mb-3">${t.en} for sale in ${esc(where)}</h2><p class="text-white/85 mb-3">${l.length} units, ${esc(rangeEn(s.minA, s.maxA, '', ' m²'))}, ${esc(rangeEn(s.minP, s.maxP, 'EGP '))}.${l.length > top.length ? ` The ${top.length} lowest-priced:` : ''}</p><ul class="list-disc pl-6 text-white/85">${top.map((p) => `<li><a class="g hover:underline" href="${enUrlOf(p).replace(SITE, '')}">${esc(Number(p.beds) > 0 ? `${p.beds}-bedroom ${kEn(p)[0].toLowerCase()}` : kEn(p)[0])}${Number(p.area) > 0 ? `, ${p.area} m²` : ''} – ${esc(compoundOf(p) ? compEn(compoundOf(p)) : areaEn(areaOf(p)))}</a>: EGP ${money(p.price)}${downOf(p) && pctOf(downOf(p)) ? `, ${pctOf(downOf(p))}% down` : ''}${yearsOf(p) ? ` over ${yrsEn(yearsOf(p))}` : ''}</li>`).join('')}</ul></section>`; }).join('');
  const rangeEn = (a, b, pre = '', u = '') => (a && b ? (a === b ? `${pre}${money(a)}${u}` : `${pre}${money(a)} – ${pre}${money(b)}${u}`) : '');
  const statRowsEn = (list) => { const s = lstats(list); return [
    ['Unit types we list', esc(priceRows(list, (p) => kEn(p)[0]).map(([k, r]) => `${k} (${r.n})`).join(', '))], ['Size range', esc(rangeEn(s.minA, s.maxA, '', ' m²'))], ['Price range', esc(rangeEn(s.minP, s.maxP, 'EGP '))],
    ['Lowest down payment in our listings', s.minDown !== null ? `${s.minDown}%` : ''], ['Longest installment plan', s.maxYears ? yrsEn(s.maxYears) : ''],
  ]; };
  const ctxEn = (list) => { const s = lstats(list); return { year: YEAR, count: s.n, min: money(s.minP), max: money(s.maxP), kinds: kindsEn(list) }; };
  const faqHtmlEn = (faq) => faq.length ? `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-xl font-bold mb-4">Frequently asked questions</h2>${faq.map((f) => `<details class="border border-white/10 rounded-xl p-4 mb-3"><summary class="font-bold cursor-pointer">${esc(f.q)}</summary><p class="mt-3 text-white/80 leading-8">${esc(f.a)}</p></details>`).join('\n')}</section>` : '';
  const faqLd = (faq) => faq.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) } : null;
  const hubEn = ({ dir, arDir, h1, title, desc, intro, list, trail, extra = '', links = '', noindex = false, top = '', gridTitle = '', faq = [], bottom = '', ldExtra = [], rel = '' }) => page({
    noindex, file: path.join(EN_DIR, dir, 'index.html'), canonical: `${SITE}/${EN_DIR}/${dir}/`, arUrl: `${SITE}/${OUT_DIR}/${arDir}/`, image: img(list[0]?.img), title: titleOf(`en/${dir}`, title, list), desc, trail,
    body: `<h1 class="text-2xl md:text-3xl font-bold mb-3">${esc(h1)}</h1>
<p class="text-white/80 leading-8 mb-6">${intro}</p>
${links ? `<div class="flex flex-wrap gap-2 mb-6">${links}</div>` : ''}
${top}
${gridTitle ? `<h2 class="text-xl font-bold mb-4 mt-10">${esc(gridTitle)}</h2>` : ''}
<div class="grid gap-4 md:grid-cols-3">${list.map(cardAnyEn).join('\n')}</div>
<section class="border border-[#22e584]/40 bg-white/5 rounded-2xl p-6 mt-8"><h2 class="text-lg font-bold mb-2">Can't find the right unit?</h2><p class="text-white/80 leading-8 mb-4">Tell us your budget and the size you need, and we will send you what is available in ${esc(trail[trail.length - 1]?.name || h1)} with prices and payment plans on WhatsApp.</p><div class="flex flex-wrap gap-3"><a href="https://wa.me/${PHONE}?text=${encodeURIComponent(`Hello Ascend, I am looking for: ${h1}.\nMy budget is about: \nThe size I need: \nCould you send me what is available and the payment plans?\n${SITE}/${EN_DIR}/${dir}/`)}" data-asc="hub" class="bg-g text-black font-bold px-6 py-3 rounded-xl">Send your request on WhatsApp</a><a href="tel:+${PHONE}" data-asc="hub" class="border border-white/20 font-bold px-6 py-3 rounded-xl">Call +20 100 410 4887</a></div></section>
${extra}
<p class="text-sm text-white/60 border border-white/10 rounded-xl p-4 mt-8">${esc(PRICE_NOTE_EN)}</p>
${faqHtmlEn(faq)}
${bottom}
${rel}`,
    ldObj: [{ '@context': 'https://schema.org', '@type': 'ItemList', name: gridTitle || h1, numberOfItems: list.length, itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: hasEn(p) ? enUrlOf(p) : urlOf(p), name: ET.get(p.id) || plain(p.titleEn) || seoTitleOf(p) })) }, faqLd(faq), ...ldExtra],
  });
  for (const a of areas.values()) {
    const e = EN_ENTITY.areas(a); if (!e.exists) continue;
    const K = C.areas[a.en], E = K?.en;
    const list = E ? a.list : a.list.filter(hasEn), cs = [...compounds.values()].filter((c) => c.area.en === a.en && (E || enCompSet.has(c.en)));
    const min = Math.min(...list.map((p) => Number(p.price) || Infinity)), kp = kindsEn(list), sd = latestSrc(list), ctx = ctxEn(list);
    const devs = [...new Map(list.map(devOf).filter(Boolean).map((d) => [d.en, d])).values()];
    const faq = E ? mergeFaq(faqOf(E, ctx), [
      { q: `How much do properties cost in ${areaEn(a)} in ${YEAR}?`, a: priceRows(list, (p) => kEn(p)[0]).map(([k, r]) => `${k}s from EGP ${money(r.min)}`).join(', ') + ' among the units we list. Prices are subject to change.' },
      cs.length ? { q: `Which compounds in ${areaEn(a)} have units for sale with Ascend?`, a: cs.map((c) => `${compEn(c)} (${c.list.length})`).join(', ') + '.' } : null,
    ]) : [];
    enUrls.push(hubEn({
      dir: a.en, arDir: a.en, list, noindex: !e.index, faq, rel: relHtmlEn(relEn({ a, self: `/${EN_DIR}/${a.en}/` })),
      gridTitle: E ? `${kp} for sale in ${areaEn(a)} (${list.length})` : '',
      top: E ? factsHtml([['Governorate', esc(E.governorate || '')], ['Compounds with our listings', linkListEn(cs.map((c) => [hrefEn('compounds', c), compEn(c)]))], ['Developers', linkListEn(devs.map((d) => [hrefEn('developers', d), d.enName]))], aliasRow(K, 'en'), ...statRowsEn(list)], 'ltr') + sectionsHtml(E.sections, ctx, 'ltr') : '',
      h1: E?.h1 ? fill(E.h1, ctx) : `${kp} for Sale in ${areaEn(a)}, Egypt`,
      title: (E?.title ? cut(fill(E.title, ctx), 64) : ([`${kp} for Sale in ${areaEn(a)} – Installments`, `${kp} for Sale in ${areaEn(a)}`].find((t) => t.length <= 64) || `Property for Sale in ${areaEn(a)}`)) + ' | Ascend',
      desc: E?.desc ? cut(textOnly(E.desc, ctx), 158) : cut(`${list.length} ${kp.toLowerCase()} for sale in ${areaEn(a)}${cs.length ? ' in ' + cs.map(compEn).join(', ') : ''}, from EGP ${money(min)}${sd ? ` (price lists of ${monthEn(sd)})` : ''}. Developer payment plans and official photos.`, 158),
      intro: E?.intro ? inline(E.intro, ctx) : `${enN(list.length, 'listing')} for sale in ${esc(areaEn(a))}${cs.length ? ` across ${cs.length} compound${cs.length > 1 ? 's' : ''}` : ''}, starting from EGP ${money(min)}. Every listing shows the size, the developer's starting price, the payment plan and the source of the price${sd ? ` (latest price list: ${monthEn(sd)})` : ''}.`,
      trail: [T0, T1, { name: `Properties for sale in ${areaEn(a)}`, href: `/${EN_DIR}/${a.en}/` }],
      links: cs.map((c) => chipEn(hrefEn('compounds', c), compEn(c))).join(''),
      extra: ppmHtmlEn(list, areaEn(a)) + typesHtmlEn(list, areaEn(a)) + `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-xl font-bold mb-3">${esc(areaEn(a))} property prices by unit type</h2>${tableEn('Unit type', priceRows(list, (p) => kEn(p)[0]))}</section>${K && E ? sourcesHtml(K.sources, 'Sources') : ''}`,
      ldExtra: E ? [{ '@context': 'https://schema.org', '@type': 'Place', name: areaEn(a), alternateName: altNames(K, a.ar), url: `${SITE}/${EN_DIR}/${a.en}/`, geo: geoLd(AREA_GEO[a.en]), address: { '@type': 'PostalAddress', addressLocality: areaEn(a), addressCountry: 'EG' }, containedInPlace: { '@type': 'Country', name: 'Egypt' } }] : [],
    }));
  }
  // Unit type inside a compound, English twin of the Arabic filter page (only where the compound has an English page).
  const FAM_EN = { apartments: 'Apartments', villas: 'Villas', chalets: 'Chalets', offices: 'Offices', shops: 'Shops & Clinics' };
  const famPagesEn = (c) => filters.filter((f) => f.compound && f.compound.en === c.en).map((f) => ({ f, list: C.compounds[c.en]?.en ? f.list : f.list.filter(hasEn) })).filter((x) => x.list.length >= MIN_FILTER);
  for (const c of compounds.values()) {
    const e = EN_ENTITY.compounds(c); if (!e.exists) continue;
    const K = C.compounds[c.en], E = K?.en;
    const list = E ? c.list : c.list.filter(hasEn), d0 = devOf(c.list[0]), sd = latestSrc(list), ppm = minPpm(list), ctx = ctxEn(list);
    const min = Math.min(...list.map((p) => Number(p.price) || Infinity)), kp = kindsEn(list);
    const sameDev = d0 ? [...compounds.values()].filter((o) => o.en !== c.en && devSlugOfCompound(o.en) === d0.en) : [];
    const faq = E ? mergeFaq(faqOf(E, ctx), [
      { q: `What are ${compEn(c)} prices in ${YEAR}?`, a: priceRows(list, (p) => kEn(p)[0]).map(([k, r]) => `${k}s ${r.amax ? (r.amin === r.amax ? `of ${r.amin} m² ` : `of ${r.amin}–${r.amax} m² `) : ''}from EGP ${money(r.min)}`).join(', ') + '. Prices are subject to change and are confirmed at booking.' },
      { q: `Who is the developer of ${compEn(c)}?`, a: d0 ? `${compEn(c)} is developed by ${d0.enName}.` : '' },
    ]) : [];
    enUrls.push(hubEn({
      dir: c.en, arDir: c.en, list, noindex: !e.index, faq, rel: relHtmlEn(relEn({ c, a: c.area, d: d0, self: `/${EN_DIR}/${c.en}/` })),
      links: famPagesEn(c).map(({ f, list: l }) => chipEn(`/${EN_DIR}/${c.en}/${f.fam.en}/`, `${FAM_EN[f.fam.en]} for sale in ${compEn(c)} (${l.length})`)).join(''),
      gridTitle: E ? `Units for sale in ${compEn(c)} (${list.length})` : '',
      top: E ? factsHtml([['Developer', d0 ? `<a class="g hover:underline" href="${hrefEn('developers', d0)}">${esc(d0.enName)}</a>` : ''], ['District', `<a class="g hover:underline" href="${hrefEn('areas', c.area)}">${esc(areaEn(c.area))}</a>`], ['Development partners', linkListEn(partnersOf(c.en).map((s2) => [hrefEn('developers', devMeta(s2)), devMeta(s2).enName]))], ['Location', esc(E.where || '')], ['Project size', esc(E.size || '')], ['Delivery', esc(E.delivery || '')], aliasRow(K, 'en'), ...statRowsEn(list)], 'ltr') + sectionsHtml(E.sections, ctx, 'ltr') + phrasesEn(c, list) : '',
      bottom: E ? `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-lg font-bold mb-3">Related pages</h2><div class="flex flex-wrap gap-2">${[d0 ? chipEn(hrefEn('developers', d0), `All ${d0.enName} projects`) : '', chipEn(hrefEn('areas', c.area), `Property for sale in ${areaEn(c.area)}`), ...sameDev.map((o) => chipEn(hrefEn('compounds', o), compEn(o)))].join('')}</div></section>` : '',
      h1: E?.h1 ? fill(E.h1, ctx) : `${compEn(c)} – ${kp} for Sale${sd ? `, Prices ${monthEn(sd)}` : ''}`,
      title: (E?.title ? cut(fill(E.title, ctx), 64) : ([`${compEn(c)} Prices ${sd ? monthEn(sd) : YEAR} – ${kp} for Sale`, `${compEn(c)} – ${kp} for Sale`, `${compEn(c)} Prices ${sd ? monthEn(sd) : YEAR} – Property for Sale`, `${compEn(c)} – Property for Sale`, compEn(c)].find((t) => t.length <= 64) || compEn(c))) + ' | Ascend',
      desc: E?.desc ? cut(textOnly(E.desc, ctx), 158) : cut(`${enN(list.length, 'unit')} for sale in ${compEn(c)}, ${areaEn(c.area)}${d0 ? ` by ${d0.enName}` : ''}, from EGP ${money(min)}${ppm ? `; price per m² from about EGP ${money(ppm)}` : ''}. Payment plans and official photos.`, 158),
      intro: E?.intro ? inline(E.intro, ctx) : `${enN(list.length, 'listing')} in ${esc(compEn(c))}, ${esc(areaEn(c.area))}${d0 ? ` by ${esc(d0.enName)}` : ''}, starting from EGP ${money(min)}${ppm ? ` – the lowest price per square metre among our listings is about EGP ${money(ppm)}` : ''}.${sd ? ` Prices follow the developer's price list of ${sd.d} ${MONTH_EN[sd.m]} ${sd.y} and are confirmed at booking.` : ''}`,
      trail: [T0, T1, EN_ENTITY.areas(c.area).exists ? { name: `Properties for sale in ${areaEn(c.area)}`, href: `/${EN_DIR}/${c.area.en}/` } : null, { name: compEn(c), href: `/${EN_DIR}/${c.en}/` }].filter(Boolean),
      extra: `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-xl font-bold mb-3">${esc(compEn(c))} prices by unit type</h2>${tableEn('Unit type', priceRows(list, (p) => kEn(p)[0] + (Number(p.beds) > 0 && !NO_ROOMS.includes(kindOf(p).en) ? ` – ${p.beds} bed` : '')))}</section>${K && E ? sourcesHtml(K.sources, 'Sources') : ''}`,
      ldExtra: E ? [{ '@context': 'https://schema.org', '@type': 'Place', name: compEn(c), alternateName: altNames(K, c.ar), url: `${SITE}/${EN_DIR}/${c.en}/`, geo: geoLd(GEO[c.en] || AREA_GEO[c.area.en]), address: { '@type': 'PostalAddress', addressLocality: areaEn(c.area), addressCountry: 'EG' }, containedInPlace: { '@type': 'Place', name: areaEn(c.area) } }] : [],
    }));
  }
  for (const c of compounds.values()) {
    const e = EN_ENTITY.compounds(c); if (!e.exists) continue;
    const d0 = devOf(c.list[0]);
    for (const { f, list } of famPagesEn(c)) {
      const fam = FAM_EN[f.fam.en], kw = `${fam} for Sale in ${compEn(c)}`, prices = list.map((p) => Number(p.price) || 0).filter(Boolean), min = Math.min(...prices), max = Math.max(...prices);
      const sizes = list.map((p) => Number(p.area) || 0).filter(Boolean), sib = famPagesEn(c).filter((x) => x.f !== f);
      enUrls.push(hubEn({
        dir: `${c.en}/${f.fam.en}`, arDir: f.dir, list, noindex: !e.index || list.length < MIN_INDEX, rel: relHtmlEn(relEn({ c, a: c.area, d: d0, fam: f.fam, self: `/${EN_DIR}/${c.en}/${f.fam.en}/` })),
        h1: `${kw} – Installments`,
        title: [`${kw} ${YEAR} – from EGP ${money(min)}`, `${kw} ${YEAR} – Prices & Installments`, `${kw} ${YEAR}`, kw].find((t) => t.length <= 64) + ' | Ascend',
        desc: cut(`${list.length} ${fam.toLowerCase()} for sale in ${compEn(c)}, ${areaEn(c.area)}${d0 ? ` by ${d0.enName}` : ''}, from EGP ${money(min)}. Sizes, developer payment plans and official photos.`, 158),
        intro: `${list.length} ${esc(fam.toLowerCase())} for sale in ${esc(compEn(c))}, ${esc(areaEn(c.area))}${d0 ? ` by <a class="g hover:underline" href="${hrefEn('developers', d0)}">${esc(d0.enName)}</a>` : ''}${sizes.length ? `, from ${Math.min(...sizes)} to ${Math.max(...sizes)} m²` : ''}, priced from EGP ${money(min)}${max > min ? ` to EGP ${money(max)}` : ''} with the developer's payment plans. <a class="g hover:underline" href="/${EN_DIR}/${c.en}/">All units in ${esc(compEn(c))}</a>`,
        trail: [T0, T1, EN_ENTITY.areas(c.area).exists ? { name: `Properties for sale in ${areaEn(c.area)}`, href: `/${EN_DIR}/${c.area.en}/` } : null, { name: compEn(c), href: `/${EN_DIR}/${c.en}/` }, { name: kw, href: `/${EN_DIR}/${c.en}/${f.fam.en}/` }].filter(Boolean),
        extra: `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-xl font-bold mb-3">${esc(fam)} prices in ${esc(compEn(c))} ${YEAR} by unit</h2>${tableEn('Unit', priceRows(list, (p) => kEn(p)[0] + (Number(p.beds) > 0 && !NO_ROOMS.includes(kindOf(p).en) ? ` – ${p.beds} bed` : '')))}${sib.length ? `<div class="flex flex-wrap gap-2 mt-6">${sib.map(({ f: g, list: l }) => chipEn(`/${EN_DIR}/${c.en}/${g.fam.en}/`, `${FAM_EN[g.fam.en]} for sale in ${compEn(c)} (${l.length})`)).join('')}</div>` : ''}</section>`,
      }));
    }
  }
  const enDevs = devGroups.filter((d) => EN_ENTITY.developers(d).exists);
  for (const d of enDevs) {
    const e = EN_ENTITY.developers(d), K = C.developers[d.en], E = K.en, list = d.list, ctx = ctxEn(list);
    const cs = devCompounds(d);
    const faq = mergeFaq(faqOf(E, ctx), [
      { q: `Which ${d.enName} projects have units for sale with Ascend?`, a: cs.map((c) => `${compEn(c)} in ${areaEn(c.area)} (${c.list.length})`).join(', ') + '.' },
      { q: `How much do ${d.enName} units cost in ${YEAR}?`, a: `The lowest price among the ${d.enName} units we list starts from EGP ${ctx.min}. Prices are subject to change.` },
    ]);
    enUrls.push(hubEn({
      dir: `developers/${d.en}`, arDir: `developers/${d.en}`, list, noindex: !e.index, faq,
      rel: relHtmlEn(cs.filter((c) => enC(c)).flatMap((c) => { const g = famMain(c.list); return [{ href: enFam(c, g) || enC(c), text: `${FAMN[g.en]} for sale in ${compEn(c)}` }, { href: enC(c), text: `${compEn(c)} prices ${YEAR}` }]; }).slice(0, 16)),
      gridTitle: `Our available units from ${d.enName} (${list.length})`,
      top: factsHtml([['Arabic name', esc(d.ar)], ['Founded', esc(E.founded || '')], ['Parent company / group', esc(E.parent || '')], ['Headquarters', esc(E.hq || '')], aliasRow(K, 'en'), ['Official website', K.website ? `<a class="g hover:underline" href="${esc(K.website)}" rel="nofollow noopener" target="_blank">${esc(K.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : ''], ['Projects with our listings', linkListEn(cs.map((c) => [hrefEn('compounds', c), compEn(c)]))]], 'ltr') + sectionsHtml(E.sections, ctx, 'ltr'),
      h1: E.h1 ? fill(E.h1, ctx) : `${d.enName} – Projects and Units for Sale`,
      title: (E.title ? cut(fill(E.title, ctx), 64) : cut(`${d.enName} Projects ${YEAR} – Units for Sale`, 64)) + ' | Ascend',
      desc: E.desc ? cut(textOnly(E.desc, ctx), 158) : cut(`${d.enName} projects in Egypt and ${enN(list.length, 'unit')} for sale from EGP ${ctx.min}.`, 158),
      intro: E.intro ? inline(E.intro, ctx) : `${enN(list.length, 'unit')} for sale from ${esc(d.enName)}.`,
      trail: [T0, T1, { name: 'Developers', href: `/${EN_DIR}/developers/` }, { name: d.enName, href: `/${EN_DIR}/developers/${d.en}/` }],
      links: cs.map((c) => chipEn(hrefEn('compounds', c), compEn(c))).join(''),
      extra: `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-xl font-bold mb-3">${esc(d.enName)} prices by project</h2>${tableEn('Project', priceRows(list, (p) => { const c = compounds.get(compoundOf(p).en); return `<a class="g hover:underline" href="${hrefEn('compounds', c)}">${esc(compEn(c))}</a>`; }))}</section>${sourcesHtml(K.sources, 'Sources')}`,
      bottom: `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-lg font-bold mb-3">Other developers we list</h2><div class="flex flex-wrap gap-2">${enDevs.filter((x) => x.en !== d.en).map((x) => chipEn(`/${EN_DIR}/developers/${x.en}/`, x.enName)).join('')}${chipEn(`/${EN_DIR}/developers/`, 'All developers')}</div></section>`,
      ldExtra: [{ '@context': 'https://schema.org', '@type': 'Organization', name: d.enName, alternateName: altNames(K, d.ar), url: K.website || undefined, foundingDate: K.foundingDate || undefined, parentOrganization: K.parentEn ? { '@type': 'Organization', name: K.parentEn } : undefined, address: K.hqEn ? { '@type': 'PostalAddress', addressLocality: K.hqEn, addressCountry: 'EG' } : undefined, sameAs: K.sameAs || undefined }],
    }));
  }
  if (enDevs.length) {
    const any = enDevs.some((d) => EN_ENTITY.developers(d).index);
    enUrls.push(page({
      file: path.join(EN_DIR, 'developers', 'index.html'), canonical: `${SITE}/${EN_DIR}/developers/`, arUrl: `${SITE}/${OUT_DIR}/developers/`, image: img(props[0]?.img), noindex: !any,
      title: 'Real Estate Developers in Egypt – Projects and Units for Sale | Ascend', desc: `Profiles of ${enDevs.map((d) => d.enName).join(', ')} and the units we list from each, with prices and payment plans.`,
      trail: [T0, T1, { name: 'Developers', href: `/${EN_DIR}/developers/` }],
      body: `<h1 class="text-2xl md:text-3xl font-bold mb-6">Real estate developers in Egypt</h1><div class="grid gap-4 md:grid-cols-2">${enDevs.map((d) => `<a href="/${EN_DIR}/developers/${d.en}/" class="block border border-white/10 rounded-xl p-5 hover:border-white/30"><h2 class="text-xl font-bold mb-1">${esc(d.enName)}</h2><p class="text-sm text-white/60">${esc(d.ar)} · ${enN(d.list.length, 'listing')}</p>${C.developers[d.en]?.en?.short ? `<p class="text-sm text-white/70 mt-2 leading-7">${esc(textOnly(C.developers[d.en].en.short))}</p>` : ''}</a>`).join('\n')}</div>`,
    }));
  }
  // index
  const enAreasAll = [...areas.values()].filter((a) => EN_ENTITY.areas(a).exists);
  const secs = enAreasAll.map((a) => { const l = C.areas[a.en]?.en ? a.list : a.list.filter(hasEn); return `<section class="mb-10"><h2 class="text-xl font-bold mb-4"><a href="/${EN_DIR}/${a.en}/" class="hover:underline">${esc(kindsEn(l))} for sale in ${esc(areaEn(a))}</a></h2><div class="grid gap-4 md:grid-cols-3">${l.slice(0, 6).map(cardAnyEn).join('\n')}</div></section>`; }).join('\n');
  enUrls.unshift(page({
    file: path.join(EN_DIR, 'index.html'), canonical: `${SITE}/${EN_DIR}/`, arUrl: `${SITE}/${OUT_DIR}/`, image: img(props[0]?.img),
    title: 'Property for Sale in Egypt – New Cairo, Ras El Hekma, Sheikh Zayed | Ascend',
    desc: `Apartments, villas and chalets for sale in Egypt with developer installment plans: New Cairo, Ras El Hekma, North Coast, Sheikh Zayed and more. ${enProps.length} listings with official prices.`,
    trail: [T0, T1],
    body: `<h1 class="text-2xl md:text-3xl font-bold mb-4">Property for sale in Egypt</h1>
<p class="text-white/80 leading-8 mb-6">${enProps.length} apartments, villas and chalets for sale from Egypt's developers, with each listing's starting price, payment plan and the date of the developer price list it comes from. Ascend Real Estate is a registered brokerage (Commercial Register ${BIZ.cr}) serving buyers in Egypt, the Gulf and abroad.</p>
<div class="flex flex-wrap gap-2 mb-4">${enAreasAll.map((a) => chipEn(`/${EN_DIR}/${a.en}/`, `Property for sale in ${areaEn(a)}`)).join('')}</div>
${enDevs.length ? `<div class="flex flex-wrap gap-2 mb-8">${chipEn(`/${EN_DIR}/developers/`, 'Developers')}${enDevs.map((d) => chipEn(`/${EN_DIR}/developers/${d.en}/`, d.enName)).join('')}</div>` : ''}
${(() => { const l = enProps.filter((p) => p.type === 'apartment' && kindOf(p).en !== 'chalet' && downAmountOf(p) !== null && downAmountOf(p) <= 500000).sort((x, y) => downAmountOf(x) - downAmountOf(y)), u3 = l.filter((p) => downAmountOf(p) <= 300000).length; return l.length < 5 ? '' : `<section class="mb-10 leading-8"><h2 class="text-xl font-bold mb-3">Apartments in Egypt with a low down payment</h2><p class="text-white/80 mb-4">We list ${l.length} apartments with a first payment of EGP 500,000 or less, ${u3} of them at EGP 300,000 or less. Many plans ask for a second payment after one to three months, and the maintenance deposit is separate, so check both before booking.</p><div class="overflow-x-auto"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="p-3 text-left">Apartment</th><th class="p-3 text-left">Starting from</th><th class="p-3 text-left">First payment</th><th class="p-3 text-left">Plan</th></tr></thead><tbody>${l.slice(0, 12).map((p) => `<tr class="border-t border-white/10"><td class="p-3"><a class="g hover:underline" href="${enUrlOf(p).replace(SITE, '')}">${esc(Number(p.beds) > 0 ? `${p.beds}-bedroom ${kEn(p)[0].toLowerCase()}` : kEn(p)[0])}${Number(p.area) > 0 ? `, ${p.area} m²` : ''} – ${esc(compoundOf(p) ? compEn(compoundOf(p)) : areaEn(areaOf(p)))}</a></td><td class="p-3 whitespace-nowrap">EGP ${money(p.price)}</td><td class="p-3 whitespace-nowrap">${pctOf(downOf(p))}% = EGP ${money(downAmountOf(p))}</td><td class="p-3 whitespace-nowrap">${yearsOf(p) ? yrsEn(yearsOf(p)) : '–'}</td></tr>`).join('')}</tbody></table></div></section>`; })()}
${secs}`,
  }));
  // ---------- English About page (/en/about/) ----------
  {
    const canonical = `${SITE}/en/about/`;
    const OFF = [['Registered head office – Menouf', 'Borg El Hossam, El Mahatta Street, 4th floor, Menouf, Menoufia'], ['New Cairo branch', 'North 90th Street, Fifth Settlement, New Cairo, Cairo'], ['Sheikh Zayed branch', 'District 7, Sheikh Zayed, 6th of October City, Giza']];
    const row = (h, v) => `<tr class="border-b border-white/10"><th class="text-left p-3 md:w-56">${h}</th><td class="p-3">${v}</td></tr>`;
    page({
      file: 'en/about/index.html', canonical, arUrl: `${SITE}/about/`, image: ABOUT_OG,
      title: 'About Ascend Real Estate – Registered Broker in Egypt',
      desc: `Ascend Real Estate is a registered real estate marketing company in Egypt (Commercial Register ${BIZ.cr}). Our vision, mission, values, offices and official details.`,
      trail: [{ name: 'Home', href: `/${EN_DIR}/` }, { name: 'About', href: '/en/about/' }],
      body: `<div class="leading-8"><h1 class="text-2xl md:text-3xl font-bold mb-4">About Ascend Real Estate</h1>
<p class="mb-6">Ascend Real Estate is an officially registered real estate brokerage and marketing firm in Egypt, led by founder and CEO Ahmed El-Sendbesy, with a head office in Menouf and branches in New Cairo and Sheikh Zayed. We list developers' units at their official prices and payment plans, and help you compare projects and choose a unit that fits your budget.</p>
${profileHtml(PROFILE.en)}
<h2 class="text-xl font-bold mt-8 mb-3">Official company details</h2>
<table class="w-full text-sm border border-white/10 mb-6"><tbody>
${[['Trade name', `Ascend Realstate (<span lang="ar" dir="rtl">${esc(BIZ.nameAr)}</span>)`], ['Founder & CEO', 'Ahmed El-Sendbesy'], ['Commercial Register no.', `${BIZ.cr} (Menouf office)`], ['Registered on', '15 July 2025'], ['Tax ID', `${BIZ.tax} – Egyptian Tax Authority`], ['Activity', 'Real estate activities on a fee or contract basis (activity code 6820)'], ...OFF, ['Contact', `<a href="tel:+${PHONE}" class="g">+20 100 410 4887</a> · <a href="mailto:${BIZ.email}" class="g">${BIZ.email}</a>`]].map(([h, v]) => row(h, v)).join('\n')}
</tbody></table>
<h2 class="text-xl font-bold mt-8 mb-3">How we work</h2>
<ul class="list-disc pl-6 mb-6">
<li>Prices, sizes and payment plans in our listings come from developers' official offers and price lists.</li>
<li>Photos come from the developer's official material and show only the unit or project being listed.</li>
<li>Prices are "starting from" figures and are confirmed at booking, subject to availability.</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">Areas we cover</h2>
<div class="flex flex-wrap gap-2 mb-6">${[...areas.values()].filter((a) => enA(a)).map((a) => `<a href="${enA(a)}" class="border border-white/20 rounded-full px-4 py-1 text-sm hover:border-white/50">Property for sale in ${esc(areaEn(a))}</a>`).join('')}</div></div>`,
      ldObj: { ...ORG, '@type': 'RealEstateAgent' },
    });
    enUrls.push(canonical);
  }

  // ---------- English buyer guides (/en/guides/), written fresh for Gulf buyers, expats and investors ----------
  {
    const GD = 'en/guides', TG = { name: 'Buyer guides', href: `/${GD}/` };
    const srcEn = (list) => `<section class="border-t border-white/10 pt-6 mt-10 text-sm text-white/60"><h2 class="font-bold mb-2">Sources</h2><ol class="list-decimal pl-6 leading-7">${list.map(([t, u]) => `<li>${u ? `<a href="${u}" rel="nofollow noopener" target="_blank" class="hover:underline">${esc(t)}</a>` : esc(t)}</li>`).join('')}</ol></section>`;
    const faqEn = (faq) => `<section class="border-t border-white/10 pt-8 mt-10"><h2 class="text-xl font-bold mb-4">Frequently asked questions</h2>${faq.map((f) => `<details class="border border-white/10 rounded-xl p-4 mb-3"><summary class="font-bold cursor-pointer">${esc(f.q)}</summary><p class="mt-3 text-white/80 leading-8">${esc(f.a)}</p></details>`).join('\n')}</section>`;
    const td = (s) => `<td class="p-3 whitespace-nowrap">${s}</td>`;
    const waEn = (msg, url) => `<section class="border border-[#22e584]/40 bg-white/5 rounded-2xl p-6 mt-8"><h2 class="text-lg font-bold mb-2">Get a shortlist for your budget</h2><p class="text-white/80 leading-8 mb-4">Tell us your down payment, the monthly instalment you are comfortable with and whether you want rental income or capital growth. We reply on WhatsApp with three matching units and their official payment plans.</p><a href="https://wa.me/${PHONE}?text=${encodeURIComponent(msg + '\n' + url)}" data-asc="guide" class="bg-g text-black font-bold px-6 py-3 rounded-xl inline-block">Message us on WhatsApp</a></section>`;
    const art = (h, d, url) => ({ '@context': 'https://schema.org', '@type': 'Article', headline: h, description: d, inLanguage: 'en', datePublished: '2026-12-14', dateModified: '2026-12-14', mainEntityOfPage: url, author: { '@type': 'Organization', name: BIZ.nameEn, url: `${SITE}/about/` }, publisher: { '@id': `${SITE}/#org` } });
    const fq = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
    const rows = globalThis.__invRows || [];
    const guidesEn = [];

    // 1) Real estate investment in Egypt
    {
      const slug = 'real-estate-investment-egypt', url = `${SITE}/${GD}/${slug}/`;
      const h1 = `Real Estate Investment in Egypt (${YEAR}): Returns, Risks and Where to Buy`;
      const desc = 'Is Egyptian property a good investment? Rental yields by district, price trends, taxes, foreign ownership and residency rules, and live entry prices from developer payment plans.';
      const faq = [
        { q: 'Is real estate in Egypt a good investment?', a: 'It has worked mainly as a hedge against inflation and currency weakness. Gross rental yields average about 7.7% a year before costs (Global Property Guide, Q4 2026), below the bank deposit rate, so most of the return has to come from price growth. Location, developer track record and the length of the payment plan matter most.' },
        { q: 'Can foreigners buy property in Egypt?', a: 'Yes. Under Law 230 of 1996 a non-Egyptian can own up to two residential properties of up to 4,000 sqm each and cannot resell within five years. Several easing measures have been announced since 2023, so confirm the current position with an Egyptian lawyer.' },
        { q: 'Does buying property in Egypt give residency?', a: 'Property-linked residence permits exist. Egyptian press reports a renewable 3-year permit for a registered property worth at least USD 100,000 bought with money transferred from abroad, and other tiers have been published. Check the current tier with the Passports and Immigration authority before you buy.' },
        { q: 'Which area of Egypt has the best rental yield?', a: 'Global Property Guide puts New Cairo yields at about 11.7% for studios, 9.3% for one-bedroom and 8.7% for two-bedroom flats: the smaller the unit, the higher the gross yield.' },
        { q: 'What taxes apply when I sell?', a: 'A 2.5% disposal tax on the sale value, paid by the seller within 60 days under Law 151 of 2026. Sales to first-degree relatives are exempt.' },
      ];
      const live = rows.map((r) => `<tr class="border-b border-white/10">${td(EN_ENTITY.areas(r.a).index ? `<a class="g hover:underline" href="/${EN_DIR}/${r.a.en}/">${esc(areaEn(r.a))}</a>` : esc(areaEn(r.a)))}${td(r.s.n)}${td(`EGP ${money(r.s.minP)}`)}${td(r.ppm ? `EGP ${money(r.ppm)}` : '–')}${td(r.s.minDown !== null ? `${r.s.minDown}%` : '–')}${td(r.s.maxYears ? `${r.s.maxYears} years` : '–')}</tr>`).join('');
      guidesEn.push({ slug, h1, desc });
      enUrls.push(page({
        file: path.join(GD, slug, 'index.html'), canonical: url, arUrl: `${SITE}/guides/real-estate-investment-egypt/`, image: img(props[0]?.img),
        title: `Real Estate Investment in Egypt ${YEAR}: Yields, Risks, Rules | Ascend`, desc, trail: [T0, TG, { name: 'Real estate investment in Egypt', href: `/${GD}/${slug}/` }],
        ldObj: [art(h1, desc, url), fq(faq)],
        body: `<article class="max-w-3xl"><h1 class="text-2xl md:text-3xl font-bold mb-2">${esc(h1)}</h1>
<p class="text-xs text-white/50 mb-6">By the Ascend Real Estate team · Reviewed 14 December 2026 · Every figure is sourced at the end</p>
<p class="text-lg leading-9 mb-6"><b>Short answer:</b> Egyptian property has protected savings against inflation, but rent alone rarely beats a bank deposit. Gross rental yields average about 7.7% a year before costs [1], while the Central Bank's overnight deposit rate stands at 20% [2]. The investments that work combine three things: a district with real end-user demand, a developer that delivers on time, and a long interest-free instalment plan that keeps your cash working while you pay.</p>
<h2 class="text-xl font-bold mt-8 mb-3">Where the market stands</h2>
<ul class="list-disc pl-6 leading-8 text-white/85">
<li>Residential prices rose roughly 20–30% in 2025, led by New Cairo, the New Administrative Capital and the coast; the developers' association arD expects calmer growth of 8–12% in ${YEAR}, with demand shifting to small and mid-sized units [3].</li>
<li>Annual inflation was 12.0% in October ${YEAR} (CAPMAS) and the Central Bank raised rates by 100 bp to 20% on 29 October [2].</li>
<li>Foreign investment in Egyptian real estate reached about USD 2.8 billion in the fiscal year to June ${YEAR}, up 47.4% [4]; property sales to non-residents were about USD 1.5 billion in 2025 [5].</li>
<li>In Knight Frank's investor survey, the New Capital was the most preferred residential destination (33.9%), ahead of the North Coast (28%) and New Cairo (27.1%); 49% of Saudi investors said they intend to invest in Egypt [6].</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">Rental yields by district</h2>
<p class="leading-8 text-white/85 mb-3">Gross yield is one year's rent divided by the purchase price, before service charges, tax and empty months; net yields usually run 1.5 to 2 points lower. Per Global Property Guide [1]:</p>
<ul class="list-disc pl-6 leading-8 text-white/85"><li>Egypt average: 7.68% in Q4 2026, up from 7.47% in Q2.</li><li>New Cairo: about 11.7% for studios, 9.3% for one-bedroom and 8.7% for two-bedroom apartments.</li></ul>
<h2 class="text-xl font-bold mt-8 mb-3">What it costs to get in today</h2>
<p class="leading-8 text-white/85 mb-3">Calculated automatically from the developer price lists we currently hold, and refreshed with every price update. Prices per sqm here are developer prices for new compound units, not resale averages for the whole district:</p>
<div class="overflow-x-auto"><table class="w-full text-sm border border-white/10"><thead><tr class="bg-white/5"><th class="text-left p-3">District</th><th class="text-left p-3">Units</th><th class="text-left p-3">From</th><th class="text-left p-3">Average per sqm</th><th class="text-left p-3">Lowest down payment</th><th class="text-left p-3">Longest plan</th></tr></thead><tbody>${live}</tbody></table></div>
<h2 class="text-xl font-bold mt-8 mb-3">Three ways to invest</h2>
<ol class="list-decimal pl-6 leading-8 text-white/85">
<li><b>Off-plan on instalments.</b> The smallest down payment and the longest plan; the gain is the price difference by handover. The main risk is late delivery, and the unit earns nothing until it is handed over [1].</li>
<li><b>Ready-to-move for rent.</b> Income from month one. Works best where tenants look year-round, such as New Cairo, Sheikh Zayed and 6th of October.</li>
<li><b>A holiday home on the North Coast or in Ain Sokhna.</b> Strong summer lets and a quiet rest of the year; a good fit if you will use it yourself for part of the season. See our <a class="g hover:underline" href="/guides/ras-el-hekma-investment-2026/" lang="ar">Ras El Hekma guide (Arabic)</a>.</li>
</ol>
<h2 class="text-xl font-bold mt-8 mb-3">Taxes and running costs</h2>
<ul class="list-disc pl-6 leading-8 text-white/85">
<li><b>Disposal tax:</b> 2.5% of the sale price, paid by the seller within 60 days under Law 151 of 2026 [1][7].</li>
<li><b>Annual built-property tax:</b> 10% of the net annual rental value after a 30% allowance for homes; a main home with a net annual rental value under EGP 100,000 is exempt [1].</li>
<li><b>Tax on rent:</b> charged on rent after a 50% cost allowance, at your income-tax band [1].</li>
<li><b>Maintenance deposit:</b> a percentage of the price, usually due before or at handover. Model it with our <a class="g hover:underline" href="/guides/installment-calculator/" lang="ar">instalment calculator</a>.</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">Foreign buyers and residency</h2>
<ul class="list-disc pl-6 leading-8 text-white/85">
<li>Law 230 of 1996 allows up to two residential properties of up to 4,000 sqm each, with a five-year resale restriction; government decrees between 2023 and 2026 have eased several constraints [1][8].</li>
<li>Egyptian press reports a renewable 3-year residence permit for the owner, spouse and children of a registered property worth at least USD 100,000, provided the money was transferred from abroad and exchanged at an approved bank [9]. Other tiers are reported too, so confirm the current tier before you commit.</li>
<li>Buying from abroad is routine. Read <a class="g hover:underline" href="/${GD}/buying-property-in-egypt/">how to buy property in Egypt as a foreigner or expat</a>.</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">Five risks to price in</h2>
<ol class="list-decimal pl-6 leading-8 text-white/85">
<li><b>Delivery:</b> choose a developer with handed-over projects and read the delay-penalty clause.</li>
<li><b>Liquidity:</b> a resale can take months [1].</li>
<li><b>Vacancy:</b> every empty month cuts the yield, especially for furnished flats [1].</li>
<li><b>Paperwork:</b> an unregistered contract protects you less than a registered title [1].</li>
<li><b>Interest rates and currency:</b> high deposit rates can slow price growth [1], and prices are in Egyptian pounds, so a dollar investor carries exchange-rate risk.</li>
</ol>
<p class="text-sm text-white/60 mt-6">General information, not investment or legal advice. Ascend is a registered brokerage (Commercial Register ${BIZ.cr}), not a financial adviser.</p>
${waEn('Hello Ascend, I want to invest in Egyptian property.\nDown payment: \nMonthly instalment: \nGoal: rental income / capital growth', url)}
${faqEn(faq)}
<p class="text-sm mt-6"><a class="g hover:underline" href="/guides/real-estate-investment-egypt/" lang="ar">اقرأ الدليل بالعربي</a> · <a class="g hover:underline" href="/${EN_DIR}/">Browse property for sale in Egypt</a></p>
${srcEn([['Global Property Guide – Gross rental yields in Egypt (Q4 2026)', 'https://www.globalpropertyguide.com/africa/egypt/rental-yields'], ['Arab News – Egypt urban inflation, October 2026, and CBE rate decision', 'https://www.arabnews.com/business/egypts-annual-urban-inflation-eases-to-127-in-october-3010895'], ['Daily News Egypt – arD outlook for 2026 (January 2026)', 'https://www.dailynewsegypt.com/2026/01/11/egypts-real-estate-market-enters-2026-with-greater-maturity-after-year-of-repositioning-ard/'], ['Egyptian Streets – Foreign investment in Egyptian real estate climbs 47% (October 2026)', 'https://egyptianstreets.com/2026/10/19/foreign-investment-in-egyptian-real-estate-climbs-47-percent/'], ['Zawya – Egypt\'s property exports reach $1.5bn in 2025', 'https://www.zawya.com/en/business/real-estate/egypts-property-exports-reach-15bln-in-2025-marking-200-growth-over-2024-wvoxyjfj'], ['Ahram Online – Knight Frank investor survey', 'https://english.ahram.org.eg/News/575117.aspx'], ['Akhbar El Yom – Disposal-tax deadline extended to 60 days (July 2026)', 'https://m.akhbarelyom.com/news/newdetails/4845118/1/رشا-عبدالعال-مد-مهلة-سداد-ضريبة-التصرفات/amp'], ['Ahram Online – Real estate ownership eased for foreigners (July 2026)', 'https://english.ahram.org.eg/News/571983.aspx'], ['Vetogate – 3-year residency through property or a bank deposit (November 2026, Arabic)', 'https://www.vetogate.com/5769464']])}</article>`,
      }));
    }

    // 2) Buying property in Egypt as a foreigner or expat
    {
      const slug = 'buying-property-in-egypt', url = `${SITE}/${GD}/${slug}/`;
      const h1 = 'Buying Property in Egypt as a Foreigner or Expat: Steps, Rules and Pitfalls';
      const desc = 'How to buy an apartment or villa in Egypt from Saudi Arabia, the UAE or anywhere abroad: power of attorney, foreign ownership limits, residency, paying the developer safely and the pitfalls to avoid.';
      const faq = [
        { q: 'Can I buy property in Egypt without travelling?', a: 'Yes. Egyptians abroad usually sign a power of attorney at an Egyptian embassy or consulate for someone they trust; the consul\'s signature must then be authenticated by Egypt\'s Ministry of Foreign Affairs before the real-estate registry accepts it.' },
        { q: 'How many properties can a foreigner own in Egypt?', a: 'Up to two residential properties for the buyer and their immediate family, each up to 4,000 sqm, under Law 230 of 1996, with no resale for five years. The Minister of Justice can grant exceptions under a 2015 delegation.' },
        { q: 'Can Saudi or Gulf citizens buy property in Egypt?', a: 'Yes, under the same foreign-ownership law that applies to all non-Egyptians. Many buy off-plan directly from developers on instalments.' },
        { q: 'What are the most common pitfalls?', a: 'Paying into a personal account instead of the developer\'s company account, signing an open general power of attorney, ignoring the maintenance deposit, and using an unregistered broker. Ask for the broker\'s commercial register number.' },
      ];
      guidesEn.push({ slug, h1, desc });
      enUrls.push(page({
        file: path.join(GD, slug, 'index.html'), canonical: url, arUrl: `${SITE}/guides/buying-property-in-egypt-from-abroad/`, image: img(props[0]?.img),
        title: 'Buying Property in Egypt as a Foreigner: Rules and Steps 2026 | Ascend', desc, trail: [T0, TG, { name: 'Buying property in Egypt', href: `/${GD}/${slug}/` }],
        ldObj: [art(h1, desc, url), fq(faq)],
        body: `<article class="max-w-3xl"><h1 class="text-2xl md:text-3xl font-bold mb-2">${esc(h1)}</h1>
<p class="text-xs text-white/50 mb-6">By the Ascend Real Estate team · Reviewed 14 December 2026 · Every figure is sourced at the end</p>
<p class="text-lg leading-9 mb-6"><b>In short:</b> you can buy without flying in. Egyptians abroad sign a power of attorney at their consulate; foreign nationals can own homes under Law 230 of 1996 within clear limits. Most buyers purchase directly from the developer on an instalment plan, so the key checks are the contract, the payment route and the broker. This is general information, not legal advice; have a lawyer review the contract before you sign.</p>
<h2 class="text-xl font-bold mt-8 mb-3">Step by step</h2>
<ol class="list-decimal pl-6 leading-8 text-white/85">
<li><b>Choose the unit and get the official offer in writing:</b> price, payment schedule, delivery date and maintenance deposit. Each of our <a class="g hover:underline" href="/${EN_DIR}/">listings</a> shows the developer price list it comes from.</li>
<li><b>Sign a power of attorney</b> at the Egyptian embassy or consulate where you live; missions issue them for residents abroad without a trip home [1]. It should name the act, for example buying a specific property [2]. Prefer a special power for that unit over a general one with open powers.</li>
<li><b>Authenticate it:</b> a power signed before an Egyptian consul abroad must have the consul's signature authenticated by the Ministry of Foreign Affairs before the real-estate registry relies on it [3].</li>
<li><b>Pay the developer directly</b> by bank transfer to the company's account, never to a personal account, and keep every receipt. If you want a property-linked residence permit, keep the proof that the money came from abroad [6].</li>
<li><b>Sign and register.</b> A registered title protects you more than an unregistered contract [4].</li>
</ol>
<h2 class="text-xl font-bold mt-8 mb-3">Rules for foreign nationals</h2>
<ul class="list-disc pl-6 leading-8 text-white/85">
<li>Up to two residential properties for you and your immediate family, each up to 4,000 sqm [4].</li>
<li>No resale within five years of ownership; the Prime Minister may waive the limits, a power delegated to the Minister of Justice by decree 2563 of 2015 [4].</li>
<li>A company counts as foreign under this law if most of its capital is not Egyptian-owned, even when registered in Egypt [4].</li>
<li>Sinai has separate, stricter rules [4].</li>
</ul>
<h2 class="text-xl font-bold mt-8 mb-3">Residency through property</h2>
<p class="leading-8 text-white/85">Egyptian press reports a renewable 3-year residence permit for the owner, spouse and children of a property registered at the real-estate registry and worth at least USD 100,000, with proof that the purchase money was transferred from abroad and exchanged through an approved bank [6]. These are residence permits, not citizenship, and the thresholds change, so confirm with the Passports and Immigration authority.</p>
<h2 class="text-xl font-bold mt-8 mb-3">Pitfalls to avoid</h2>
<ul class="list-disc pl-6 leading-8 text-white/85">
<li><b>Unregulated agents.</b> The UK government warns that estate agents in Egypt are not regulated as they are in Britain [7]. Ask for the broker's commercial register number; ours is ${BIZ.cr} (tax ID ${BIZ.tax}), published on our <a class="g hover:underline" href="/en/about/">About page</a>.</li>
<li><b>Forgetting the maintenance deposit.</b> It is usually a percentage of the price due before or at handover; budget for it from day one.</li>
<li><b>Ignoring the sale tax.</b> When you sell later, a 2.5% disposal tax on the sale value is due within 60 days [5].</li>
<li><b>Currency.</b> Prices and instalments are in Egyptian pounds, so a buyer earning in dollars or riyals carries exchange-rate risk in both directions.</li>
</ul>
<p class="leading-8 text-white/85 mt-6">Weighing the numbers first? Read our <a class="g hover:underline" href="/${GD}/real-estate-investment-egypt/">guide to real estate investment in Egypt</a>.</p>
${waEn('Hello Ascend, I live abroad and want to buy property in Egypt.\nBudget: \nPreferred area: ', url)}
${faqEn(faq)}
<p class="text-sm mt-6"><a class="g hover:underline" href="/guides/buying-property-in-egypt-from-abroad/" lang="ar">اقرأ الدليل بالعربي</a></p>
${srcEn([['Egypt Telegraph – Powers of attorney for Egyptians abroad (November 2026, Arabic)', 'https://www.egypttelegraph.com/202798'], ['Al Mal – Egyptian consulate in Riyadh: power-of-attorney instructions (Arabic)', 'https://almalnews.com/1774090/تعليمات-جديدة-صادرة-عن-الشهر-العقاري-لعمل/'], ['Vetogate – Registry rules for powers of attorney issued abroad (Arabic)', 'https://www.vetogate.com/5642898'], ['Al Tamimi & Co – Foreign Ownership of Real Estate in Egypt', 'https://tamimi.com/law-update-articles/foreign-ownership-of-real-estate-in-egypt'], ['Akhbar El Yom – Disposal-tax deadline extended to 60 days (July 2026, Arabic)', 'https://m.akhbarelyom.com/news/newdetails/4845118/1/رشا-عبدالعال-مد-مهلة-سداد-ضريبة-التصرفات/amp'], ['Vetogate – 3-year residency through property or a bank deposit (November 2026, Arabic)', 'https://www.vetogate.com/5769464'], ['GOV.UK – Buying property in Egypt', 'https://www.gov.uk/guidance/buying-property-in-egypt']])}</article>`,
      }));
    }

    enUrls.push(page({
      file: path.join(GD, 'index.html'), canonical: `${SITE}/${GD}/`, arUrl: `${SITE}/guides/`, image: img(props[0]?.img),
      title: 'Egypt Property Buyer Guides – Investment, Foreign Ownership | Ascend', desc: 'Practical, sourced guides for buying property in Egypt from abroad: investment returns, foreign ownership rules, residency and payment plans.',
      trail: [T0, TG],
      body: `<h1 class="text-2xl md:text-3xl font-bold mb-6">Egypt property buyer guides</h1><div class="grid gap-4 max-w-3xl">${guidesEn.map((g) => `<a href="/${GD}/${g.slug}/" class="block border border-white/10 rounded-xl p-5 hover:border-white/30"><h2 class="text-lg font-bold mb-1">${esc(g.h1)}</h2><p class="text-sm text-white/60">${esc(g.desc)}</p></a>`).join('\n')}</div>`,
    }));
  }
  globalThis.__enUrls = enUrls.filter(Boolean);
  console.log(`English: ${enUrls.length} pages, ${globalThis.__enUrls.length} indexable.`);
}

// ---------- IndexNow key file ----------
fs.writeFileSync(`${INDEXNOW_KEY}.txt`, INDEXNOW_KEY);

// ---------- removed listings: send their old URLs to the closest live hub ----------
// GitHub Pages cannot answer 301/410, so each old URL gets a 0-second meta refresh + canonical (Google treats it as a permanent redirect) and noindex.
{
  const live = new Set(props.map((p) => String(p.id)));
  const prevAr = PREV_FILES.filter((f) => /-\d+\.html$/.test(f));
  for (const f of prevAr) { const id = f.match(/-(\d+)\.html$/)[1]; if (!live.has(id) && !state.removed[`ar:${f}`]) state.removed[`ar:${f}`] = today; }
  for (const f of (globalThis.__prevEnFiles || [])) { const id = f.match(/-(\d+)\.html$/)[1]; if (!live.has(id) && !state.removed[`en:${f}`]) state.removed[`en:${f}`] = today; }
  for (const id of Object.keys(state.units)) if (!live.has(id)) delete state.units[id];
  const targetFor = (slug, lang) => {
    const base = lang === 'en' ? `${SITE}/${EN_DIR}/` : `${SITE}/${OUT_DIR}/`;
    const comp = [...compounds.values()].filter((c) => slug.includes(`-${c.en}-`)).sort((x, y) => y.en.length - x.en.length)[0];
    if (comp && (lang !== 'en' || fs.existsSync(path.join(EN_DIR, comp.en, 'index.html')))) return `${base}${comp.en}/`;
    const area = [...areas.values()].filter((a) => slug.includes(`-${a.en}-`) || slug.includes(`-in-${a.en}-`)).sort((x, y) => y.en.length - x.en.length)[0];
    if (area && (lang !== 'en' || fs.existsSync(path.join(EN_DIR, area.en, 'index.html')))) return `${base}${area.en}/`;
    return base;
  };
  let n = 0;
  for (const key of Object.keys(state.removed)) {
    const [lang, f] = [key.slice(0, 2), key.slice(3)];
    const dir = lang === 'en' ? EN_DIR : OUT_DIR, file = path.join(dir, f);
    if (fs.existsSync(file)) continue; // the URL is live again (same slug reused)
    const to = targetFor(f, lang);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, `<!DOCTYPE html><html lang="${lang === 'en' ? 'en' : 'ar'}"><head><meta charset="UTF-8"><title>${lang === 'en' ? 'This listing is no longer available' : 'الوحدة دي اتباعت أو مبقتش متاحة'} | Ascend</title><link rel="canonical" href="${to}"><meta name="robots" content="noindex,follow"><meta http-equiv="refresh" content="0; url=${to}"><script>location.replace(${JSON.stringify(to)})</script></head><body><p><a href="${to}">${lang === 'en' ? 'See available properties' : 'شوف الوحدات المتاحة'}</a></p></body></html>\n`);
    n++;
  }
  console.log(`Removed listings redirected: ${n}.`);
}

// ---------- 404 page (GitHub Pages serves it with a real 404 status) ----------
fs.writeFileSync('404.html', `${head(`الصفحة مش موجودة | ${BRAND}`, 'الصفحة اللي بتدور عليها مش موجودة. تصفح العقارات المتاحة للبيع من Ascend Real Estate.', `${SITE}/404.html`, '', '<meta name="robots" content="noindex,follow">\n')}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-12 leading-8">
<h1 class="text-2xl md:text-3xl font-bold mb-4">الصفحة دي مش موجودة أو الوحدة اتباعت</h1>
<p class="mb-6 text-white/80">شوف الوحدات المتاحة دلوقتي:</p>
<div class="flex flex-wrap gap-2">${[...areas.values()].map((a) => chip(`/${OUT_DIR}/${a.en}/`, `عقارات للبيع في ${a.ar}`)).join('')}${chip(`/${OUT_DIR}/`, 'كل العقارات')}</div>
</main>
${footer()}
</body>
</html>
`);

// ---------- segmented sitemaps with content-based <lastmod> ----------
const fileOf = (u) => { const p = u.replace(SITE, '').replace(/^\//, ''); return !p ? 'index.html' : p.endsWith('/') ? p + 'index.html' : p; };
// Strip what changes on every build without changing the content (today's date, cache-busting stamps).
const contentHash = (u) => { try { return crypto.createHash('sha1').update(fs.readFileSync(fileOf(u), 'utf8').split(today).join('').replace(/\?updated=\d+/g, '')).digest('hex'); } catch { return ''; } };
const lastmodOf = (u, firstKnown = today) => {
  const h = contentHash(u), prev = state.pages[u];
  if (!prev) state.pages[u] = { hash: h, lastmod: firstKnown }; // first record: the page's own first-seen date, not the build date
  else if (prev.hash !== h) state.pages[u] = { hash: h, lastmod: today };
  return state.pages[u].lastmod;
};
const unitUrls = props.map((p) => ({ u: urlOf(p), first: firstSeenOf(p) }));
const groups = {
  'sitemap-units-new.xml': [], 'sitemap-units-active.xml': [],
  'sitemap-categories.xml': [`${SITE}/`, `${SITE}/${OUT_DIR}/`, ...hubUrls, `${SITE}/about/`],
  'sitemap-guides.xml': [...(globalThis.__guideUrls || [])],
  'sitemap-en.xml': [...(globalThis.__enUrls || [])],
};
for (const { u, first } of unitUrls) { const lm = lastmodOf(u, first); (daysAgo(first) <= 7 || daysAgo(lm) <= 7 ? groups['sitemap-units-new.xml'] : groups['sitemap-units-active.xml']).push(u); }
const urls = [...new Set(Object.values(groups).flat())];
for (const f of fs.readdirSync('.')) if (/^sitemap.*\.xml$/.test(f) && f !== 'sitemap.xml.xml') fs.rmSync(f);
const index = [];
for (const [file, list] of Object.entries(groups)) {
  if (!list.length) continue;
  const rows = list.map((u) => ({ u, lm: lastmodOf(u) }));
  fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rows.map((r) => `  <url><loc>${r.u}</loc><lastmod>${r.lm}</lastmod></url>`).join('\n')}
</urlset>
`);
  index.push({ file, lm: rows.map((r) => r.lm).sort().at(-1) });
}
fs.writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${index.map((x) => `  <sitemap><loc>${SITE}/${x.file}</loc><lastmod>${x.lm}</lastmod></sitemap>`).join('\n')}
</sitemapindex>
`);
for (const u of Object.keys(state.pages)) if (!urls.includes(u)) delete state.pages[u];
console.log(`Sitemaps: ${index.map((x) => `${x.file} ${groups[x.file].length}`).join(', ')}.`);

// ---------- unit-urls.json ----------
// id → static listing page. The homepage links its cards there, and property.html (noindex) points its canonical there.
fs.writeFileSync('unit-urls.json', JSON.stringify(Object.fromEntries(props.map((p) => [String(p.id), `/${OUT_DIR}/${slugOf(p)}.html`]))));

// ---------- robots.txt ----------
fs.writeFileSync('robots.txt', `User-agent: *
Allow: /
Disallow: /admin.html
Disallow: /worker/
Disallow: /*?*sort=
Disallow: /*?*order=
Disallow: /*?*price_min=
Disallow: /*?*price_max=
Disallow: /*?*page=
Disallow: /*?*q=
Disallow: /*?*filter=

Sitemap: ${SITE}/sitemap.xml
`);
fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 1) + '\n');


// ---------- homepage search box: all areas + robust matching ----------
if (fs.existsSync('index.html')) {
  let home = fs.readFileSync('index.html', 'utf8');
  const before = home;
  const count = (q) => props.filter((p) => q.split('|').some((k) => String(p.location || '').includes(k))).length;
  const withList = [...areas.values()].sort((x, y) => y.list.length - x.list.length);
  const opt = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
  const extraAreas = SEARCH_AREAS.map((s2) => ({ ...s2, n: count(s2.q) }));
  const cityOpts = [opt('all', 'جميع المناطق'),
    `<optgroup label="مناطق فيها عروض متاحة">`, ...withList.map((a) => opt(a.q, `${a.ar} (${a.list.length})`)), ...extraAreas.filter((x) => x.n).map((x) => opt(x.q, `${x.ar} (${x.n})`)), `</optgroup>`,
    `<optgroup label="مناطق أخرى">`, ...extraAreas.filter((x) => !x.n).map((x) => opt(x.q, x.ar)), `</optgroup>`].join('\n');
  home = home.replace(/(<select id="filter-city"[^>]*>)[\s\S]*?(<\/select>)/, `$1\n${cityOpts}\n$2`);
  const leadOpts = [...withList.map((a) => opt(a.ar, a.ar)), ...SEARCH_AREAS.map((x) => opt(x.ar, x.ar))].join('\n');
  home = home.replace(/(<select id="leadArea"[^>]*>)[\s\S]*?(<\/select>)/, `$1\n${leadOpts}\n$2`);
  home = home.split("item.location.split(' - ')[0]").join('item.location');
  home = home.split("itemCity.includes(city.toLocaleLowerCase())").join("city.split('|').some((c) => itemCity.includes(c.trim().toLocaleLowerCase()))");
  if (home !== before) fs.writeFileSync('index.html', home);
}

// ---------- homepage title + description ----------
if (fs.existsSync('index.html')) {
  let home = fs.readFileSync('index.html', 'utf8');
  const before = home;
  home = home.replace(`<title>${OLD_HOME_TITLE}</title>`, `<title>${HOME_TITLE}</title>`);
  if (/<meta\s+name=["']description["'][^>]*>/i.test(home)) {
    home = home.replace(/<meta\s+name=["']description["'][^>]*>/i, `<meta name="description" content="${esc(HOME_DESC)}">`);
  } else {
    home = home.replace(/<\/title>/i, `</title>\n    <meta name="description" content="${esc(HOME_DESC)}">`);
  }
  if (home !== before) fs.writeFileSync('index.html', home);
}

// ---------- homepage: head tags, crawlable listings, hub links, trust block ----------
if (fs.existsSync('index.html')) {
  let home = fs.readFileSync('index.html', 'utf8');
  const before = home;
  const between = (h, tag, body, fallback) => {
    const re = new RegExp(`<!--${tag}-->[\\s\\S]*?<!--/${tag}-->`);
    const block = `<!--${tag}-->${body}<!--/${tag}-->`;
    return re.test(h) ? h.replace(re, () => block) : fallback(h, block);
  };
  const ogImg = img(props[props.length - 1]?.img || props[0]?.img);
  const headTags = `
<script src="/ascend-lead.js" defer></script>
<link rel="canonical" href="${SITE}/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Ascend Real Estate">
<meta property="og:locale" content="ar_EG">
<meta property="og:title" content="${esc(HOME_TITLE)}">
<meta property="og:description" content="${esc(HOME_DESC)}">
<meta property="og:url" content="${SITE}/">
${ogImg ? `<meta property="og:image" content="${esc(ogImg)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
${ld(ORG)}
${ld({ '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Ascend Real Estate', inLanguage: 'ar', publisher: { '@id': `${SITE}/#org` } })}
`;
  home = between(home, 'seo-head', headTags, (h, b) => h.replace('</head>', `${b}\n</head>`));
  const latest = (() => { const out = [], seen = {}; for (const p of [...props].reverse()) { const k = String(p.location || p.title || '').split(/\s*[-–،,]\s*/).filter(Boolean).pop() || p.id; if ((seen[k] || 0) >= 2) continue; seen[k] = (seen[k] || 0) + 1; out.push(p); if (out.length >= 10) break; } return out; })(); // latest first, max 2 per compound
  const gridCards = latest.map((p) => `<a href="/${OUT_DIR}/${slugOf(p)}.html" class="block rounded-2xl overflow-hidden border border-ascend-cardBorder bg-ascend-card">
<img src="${esc(img(p.img || (p.images || [])[0]))}" alt="${esc(seoTitleOf(p))}" class="w-full h-48 object-cover" loading="lazy" width="400" height="192">
<div class="p-4 text-right"><h3 class="font-bold text-white text-sm leading-6">${esc(seoTitleOf(p))}</h3><p class="text-ascend-muted text-xs mt-1">${esc(p.location)}</p><p class="text-ascend-green font-bold mt-2">يبدأ من ${money(p.price)} جنيه</p></div></a>`).join('\n');
  const placeholder = '<p class="col-span-full py-12 text-center text-ascend-muted">جاري تحميل العقارات المنشورة...</p>';
  home = between(home, 'seo-grid', `\n${gridCards}\n`, (h, b) => h.includes(placeholder) ? h.replace(placeholder, b) : h);
  const areaLinks = [...areas.values()].sort((x, y) => y.list.length - x.list.length).map((a) => `<a href="/${OUT_DIR}/${a.en}/" class="px-3 py-2 rounded-full border border-ascend-cardBorder hover:border-ascend-green text-sm">عقارات للبيع في ${esc(a.ar)} (${a.list.length})</a>`).join('\n');
  const compLinks = [...compounds.values()].sort((x, y) => y.list.length - x.list.length).map((c) => `<a href="/${OUT_DIR}/${c.en}/" class="px-3 py-2 rounded-full border border-ascend-cardBorder hover:border-ascend-green text-sm">${esc(c.ar)}</a>`).join('\n');
  const hubsBlock = `
<section id="browse" class="py-16 border-t border-ascend-cardBorder" dir="rtl">
<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-right">
<h2 class="text-2xl sm:text-3xl font-extrabold text-white mb-6">تصفح العقارات حسب المنطقة والمشروع</h2>
<div class="flex flex-wrap gap-2 mb-8">${areaLinks}</div>
<h3 class="text-xl font-bold text-white mb-4">المشروعات والكمبوندات</h3>
<div class="flex flex-wrap gap-2 mb-8">${compLinks}</div>
<p class="mb-4"><a href="/${OUT_DIR}/" class="text-ascend-green font-bold">كل العقارات للبيع ←</a></p>
<h3 class="text-xl font-bold text-white mb-4">أدلة الشراء</h3>
<div class="flex flex-wrap gap-2 mb-8"><a href="/guides/ras-el-hekma-investment-2026/" class="text-ascend-green">الاستثمار في رأس الحكمة 2026</a> · <a href="/guides/buying-property-in-egypt-from-abroad/" class="text-ascend-green">شراء عقار في مصر من الخارج</a> · <a href="/guides/installment-calculator/" class="text-ascend-green">حاسبة التقسيط ووديعة الصيانة</a> · <a href="/guides/real-estate-investment-egypt/" class="text-ascend-green">الاستثمار العقاري في مصر</a> · <a href="/guides/sarai-vs-taj-city/" class="text-ascend-green">سراي ولا تاج سيتي</a> · <a href="/en/guides/real-estate-investment-egypt/" lang="en" class="text-ascend-green">Real estate investment in Egypt</a> · <a href="/en/properties/" lang="en" class="text-ascend-green">Property for sale in Egypt (English)</a></div>
<div class="rounded-2xl border border-ascend-cardBorder p-5 text-sm text-ascend-muted leading-7">
<strong class="text-white">${esc(BIZ.nameAr)} – منشأة مسجلة رسميًا:</strong> سجل تجاري رقم ${BIZ.cr} (${esc(BIZ.crOffice)}) · رقم التسجيل الضريبي ${BIZ.tax} · النشاط: ${esc(BIZ.activity)}. <a href="/about/" class="text-ascend-green">من نحن</a>
</div>
</div>
</section>
`;
  home = between(home, 'seo-hubs', hubsBlock, (h, b) => h.includes('<!-- Footer -->') ? h.replace('<!-- Footer -->', `${b}\n<!-- Footer -->`) : h.replace('<footer', `${b}\n<footer`));
  if (home !== before) fs.writeFileSync('index.html', home);
}

// ---------- social + catalog feeds (feeds/), rebuilt with every listing change ----------
// feeds/meta-home-listings.csv -> Meta Commerce Manager "Home listings" catalog (scheduled daily fetch).
// feeds/social-posts.csv -> ready captions for every listing and platform (bulk scheduling).
{
  fs.mkdirSync('feeds', { recursive: true });
  const cell = (v) => { v = String(v ?? ''); return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const csv = (rows) => String.fromCharCode(0xFEFF) + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  const siteImg = (u) => { u = String(u || ''); return u.startsWith(RAW_IMG) ? `${SITE}/images/${u.slice(RAW_IMG.length)}` : u; };
  const photos = (p) => [...new Set([p.img, ...(p.images || [])].filter(Boolean).map(siteImg))];
  const CITY = { 'mokattam': ['Cairo', 'Cairo'], 'new-cairo': ['New Cairo', 'Cairo'], 'mostakbal-city': ['Mostakbal City', 'Cairo'], 'madinaty': ['Madinaty', 'Cairo'],
    'new-capital': ['New Administrative Capital', 'Cairo'], 'sheikh-zayed': ['Sheikh Zayed', 'Giza'], '6th-of-october': ['6th of October', 'Giza'],
    'north-coast': ['North Coast', 'Matrouh'], 'alexandria': ['Alexandria', 'Alexandria'], 'egypt': ['Cairo', 'Cairo'] };
  const PTYPE = { villa: 'house', 'twin-house': 'house', ivilla: 'house', townhouse: 'townhouse', apartment: 'apartment', duplex: 'apartment', penthouse: 'apartment', chalet: 'condo', studio: 'apartment' };
  const tag = (s) => '#' + String(s || '').replace(/[–\-.،,()|]/g, ' ').trim().replace(/\s+/g, '_');
  const tagEn = (s) => '#' + String(s || '').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  const utm = (p, src, medium = 'social') => `${urlOf(p)}?utm_source=${src}&utm_medium=${medium}&utm_campaign=listings&utm_content=${p.id}`;
  const socialLines = (p) => String(p.description || '').split('\n').filter((l) => l.trim() && !/المصدر:/.test(l));
  const PRIORITY = /novelist|نوفليست|mountain view|ماونتن فيو|wadi yemm|وادي يم/i;

  const catalog = [['home_listing_id', 'name', 'availability', 'description', 'address.addr1', 'address.city', 'address.region', 'address.country', 'address.postal_code', 'neighborhood[0]', 'latitude', 'longitude', 'price', 'url', 'num_beds', 'num_baths', 'property_type', 'listing_type', 'area_size', 'area_unit', 'image[0].url', 'image[1].url', 'image[2].url', 'image[3].url', 'image[4].url']];
  const posts = [['priority', 'id', 'url', 'title', 'area', 'compound', 'type', 'price_egp', 'area_sqm', 'down_payment', 'years', 'images', 'facebook_post', 'instagram_caption', 'linkedin_post', 'reel_hook', 'reel_script', 'youtube_title', 'youtube_description', 'tiktok_caption', 'gbp_post', 'pinterest_title', 'pinterest_description', 'image_alt']];
  for (const p of props) {
    const a = areaOf(p), c = compoundOf(p), k = kindOf(p), pics = photos(p);
    if (!pics.length || !(Number(p.price) > 0)) continue;
    const [lat, lng] = (c && GEO[c.en]) || AREA_GEO[a.en] || AREA_GEO.egypt;
    const [city, region] = CITY[a.en] || CITY.egypt;
    const nameEn = plain(p.titleEn) || seoTitleOf(p);
    catalog.push([p.id, nameEn, 'for_sale', cut(p.descriptionEn || p.titleEn, 5000), plain(p.locationEn) || city, city, region, 'Egypt', '', c ? c.en.replace(/-/g, ' ') : city,
      lat, lng, `${Math.round(Number(p.price))} EGP`, urlOf(p), Number(p.beds) || 0, Number(p.baths) || 0, PTYPE[k.en] || 'other', 'for_sale_by_agent',
      Number(p.area) || '', Number(p.area) ? 'sq_m' : '', ...[0, 1, 2, 3, 4].map((i) => pics[i] || '')]);

    const down = downOf(p), years = yearsOf(p), place = c ? c.ar : a.ar, size = Number(p.area) ? `${Math.round(p.area)} م²` : '';
    const tags = [tag(a.ar), c ? tag(c.ar) : '', tag(`${k.pl} للبيع`), tag(`${k.ar} للبيع في ${a.ar}`), '#عقارات_مصر', '#تقسيط', '#Ascend_Real_Estate'].filter(Boolean);
    const tagsIg = [...tags, tag(`عقارات ${a.ar}`), '#استثمار_عقاري', '#شقق_للبيع'].filter((t, i, s) => s.indexOf(t) === i).slice(0, 10);
    const tagsEn = [tagEn(`${(areaOf(p).en || '').replace(/-/g, ' ')} property`), c ? tagEn(c.en.replace(/-/g, ' ')) : '', '#EgyptRealEstate', '#PropertyForSale', '#AscendRealEstate'].filter(Boolean);
    const body = socialLines(p).join('\n');
    const wa = `https://wa.me/${PHONE}`;
    const hook = [`${k.ar}${size ? ' ' + size : ''} في ${place}`, down ? `بمقدم ${down}` : '', years ? `وقسط على ${yrsTxt(years)}` : ''].filter(Boolean).join(' ');
    const fb = `${body}\n\n🔗 كل الصور والتفاصيل: ${utm(p, 'facebook')}\n📲 واتساب مباشر: ${wa}\n\n${tags.join(' ')}`;
    const ig = `${body}\n\n📲 ابعت كلمة «خطة» في الرسايل أو واتساب 01004104887\n🔗 لينك كل الوحدات في البايو\n\n${tagsIg.join(' ')}`;
    const li = `${nameEn}\n\n${cut(p.descriptionEn || '', 1200)}\n\nDetails and photos: ${utm(p, 'linkedin')}\nWhatsApp: +20 100 410 4887\n\n${tagsEn.join(' ')}`;
    const script = [`مشهد 1 (0–2 ث): نص على الشاشة «${hook}»`, `مشهد 2 (2–8 ث): لقطات الوحدة والمشروع – ${size || k.ar}${Number(p.beds) ? '، ' + bedsTxt(p.beds) : ''}`,
      `مشهد 3 (8–14 ث): «يبدأ من ${money(p.price)} جنيه»${down ? ` + «مقدم ${down}»` : ''}${years ? ` + «تقسيط ${yrsTxt(years)}»` : ''}`,
      `مشهد 4 (14–18 ث): لماذا ${place}؟ ميزة واحدة من الوصف`, 'مشهد 5 (آخر 2 ث): لوجو Ascend + «واتساب 01004104887»'].join('\n');
    const yt = cut(`${seoTitleOf(p)} | يبدأ من ${money(p.price)} جنيه`, 100);
    const ytd = `${utm(p, 'youtube')}\nواتساب: ${wa}\n\n${body}\n\n${tags.join(' ')}`;
    const tt = cut(`${hook} 🏠 يبدأ من ${money(p.price)} جنيه. التفاصيل على واتساب 01004104887 ${tagsIg.slice(0, 6).join(' ')}`, 2200);
    const gbp = cut(`${seoTitleOf(p)}\n${socialLines(p).filter((l) => !/^\s*(📞|⚠️)/.test(l)).join('\n')}\nاحجز معاينة: 01004104887`, 1450);
    posts.push([PRIORITY.test(hay(p)) ? 1 : 2, p.id, urlOf(p), seoTitleOf(p), a.ar, c ? c.ar : '', k.ar, Math.round(Number(p.price)), Number(p.area) || '', down, years || '',
      pics.join(' | '), fb, ig, li, hook, script, yt, ytd, tt, gbp, cut(seoTitleOf(p), 100), cut(`${hook}. يبدأ من ${money(p.price)} جنيه. ${utm(p, 'pinterest')}`, 500), `${seoTitleOf(p)} – Ascend Real Estate`]);
  }
  posts.splice(1, posts.length - 1, ...posts.slice(1).sort((x, y) => x[0] - y[0]));
  fs.writeFileSync('feeds/meta-home-listings.csv', csv(catalog));
  fs.writeFileSync('feeds/social-posts.csv', csv(posts));
  console.log(`Feeds: ${catalog.length - 1} catalog rows, ${posts.length - 1} social rows.`);
}

// ---------- IndexNow payload (sent by the workflow after deploy) ----------
fs.writeFileSync('indexnow.json', JSON.stringify({ host: 'ascendrealestates.com', key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList: urls }));

// ---------- missing editorial content: build continues with placeholder pages, but list what still needs writing ----------
const unusedTitles = Object.keys(TITLES).filter((k) => !TITLES_USED.has(k));
if (unusedTitles.length) console.log(`::warning file=content/titles.json::No page for: ${unusedTitles.join(', ')}`);
for (const [kind, set] of Object.entries(MISSING)) if (set.size) console.log(`::warning title=Missing ${kind} content::No content/${kind}.json entry for: ${[...set].join(', ')}. Placeholder pages were built; research and add the content (see content/README.md).`);
console.log(`Built ${props.length} property pages, ${hubUrls.length} hub pages, index and sitemap.`);
