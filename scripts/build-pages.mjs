// Builds keyword-focused static pages from properties.json:
// one page per property, an area hub and a compound hub for every area/compound
// that has listings, a /properties/ index, sitemap.xml and homepage meta tags.
// Old URLs (from the previous titleEn-based slugs) get a redirect page.
// Runs in GitHub Actions on every change to properties.json. No dependencies.
import fs from 'node:fs';
import path from 'node:path';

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
  if (!u.startsWith(RAW_IMG)) return u;
  const name = u.slice(RAW_IMG.length);
  const webp = 'images/w/' + name.replace(/\.(jpe?g|png)$/i, '.webp');
  return fs.existsSync(webp) ? `${SITE}/${webp}` : `${SITE}/images/${name}`;
};

const props = JSON.parse(fs.readFileSync('properties.json', 'utf8'));
const today = new Date().toISOString().slice(0, 10);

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
      if (fs.existsSync(out) || !fs.existsSync(src)) continue;
      try { await sharp(src).rotate().resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 78 }).toFile(out); made++; } catch (e) { console.warn('webp failed', name, e.message); }
    }
    console.log(`WebP: ${made} new images.`);
  }
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const cut = (s, n) => { s = plain(s); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const money = (n) => Number(n || 0).toLocaleString('en-US');
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u' + '003c')}</script>`;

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
  [/novelist|نوفليست/, 'ذا نوفليست', 'the-novelist'],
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

const hay = (p) => `${p.titleEn || ''} ${p.title || ''}`.toLowerCase();
const areaOf = (p) => AREAS.find((a) => a.re.test(`${p.location || ''} ${p.locationEn || ''}`)) || { ar: plain(p.location) || 'مصر', en: 'egypt' };
const compoundOf = (p) => { const c = COMPOUNDS.find(([re]) => re.test(hay(p))); return c ? { ar: c[1], en: c[2] } : null; };
const kindOf = (p) => KINDS.find((k) => k.re.test(`${p.category || ''} ${p.type === 'office' ? 'office' : ''} ${p.title || ''}`.slice(0, 80))) || BY_TYPE[p.type] || BY_TYPE.apartment;
const payOf = (p) => {
  const t = `${p.title || ''} ${p.description || ''}`;
  if (/استلام فوري|ready to move|\bRTM\b/i.test(t)) return 'استلام فوري';
  if (/تقسيط|أقساط|قسط|installment/i.test(t)) return 'بالتقسيط';
  return '';
};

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
  const x = extra ? ' ' + extra : '';
  const cc = c ? ' – ' + c.ar : '', pp = pay ? ' ' + pay : '';
  const variants = [
    `${k.ar}${size}${x} للبيع في ${a.ar}${cc}${pp}`,
    `${k.ar}${x} للبيع في ${a.ar}${cc}${pp}`,
    `${k.ar}${size}${x} للبيع في ${a.ar}${cc}`,
    `${k.ar}${x} للبيع في ${a.ar}${cc}`,
  ];
  return variants.find((v) => v.length <= LIMIT) || variants[3];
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
      const tries = [featureOf(p), p.beds ? (p.beds == 1 ? 'غرفة' : p.beds == 2 ? 'غرفتين' : `${p.beds} غرف`) : '', `بـ${(Number(p.price) / 1e6).toFixed(1).replace(/\.0$/, '')} مليون`];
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
const head = (title, desc, canonical, image) => `<!DOCTYPE html>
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
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700&display=swap" rel="stylesheet">
<style>body{font-family:'Cairo',sans-serif;background:#0b0f0d;color:#e8ece9}.g{color:#22e584}.bg-g{background:#22e584}</style>
</head>`;

const nav = `<header class="border-b border-white/10"><div class="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
<a href="/" class="text-2xl font-bold g">ASCEND</a>
<nav class="flex gap-4 text-sm"><a href="/" class="hover:underline">الرئيسية</a><a href="/${OUT_DIR}/" class="hover:underline">عقارات للبيع</a><a href="/about/" class="hover:underline">من نحن</a></nav>
</div></header>`;

const footer = (extra = '') => `<footer class="border-t border-white/10 mt-12"><div class="max-w-5xl mx-auto px-4 py-6 text-sm text-white/60 leading-7">
${extra}
<p>Ascend Real Estate · <a href="tel:+${PHONE}" class="hover:underline">01004104887</a> · <a href="mailto:sales@ascendrealestates.com" class="hover:underline">sales@ascendrealestates.com</a></p>
<p>${BIZ.nameAr} · سجل تجاري ${BIZ.cr} (${BIZ.crOffice}) · رقم التسجيل الضريبي ${BIZ.tax} · <a href="/about/" class="hover:underline">من نحن</a></p>
<p>فروعنا: ${BIZ.offices.map((o) => `${o.name.replace('المقر الرئيسي المسجل – ', 'المقر الرئيسي: ')} (${officeLine(o)})`).join(' · ')}</p>
</div></footer>`;

const crumbs = (items) => `<nav class="text-sm text-white/60 mb-4" aria-label="breadcrumb">${items.map((it, i) => i < items.length - 1 ? `<a href="${it.href}" class="hover:underline">${esc(it.name)}</a> › ` : `<span>${esc(it.name)}</span>`).join('')}</nav>
${ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: SITE + it.href })) })}`;

const card = (p) => `<a href="/${OUT_DIR}/${slugOf(p)}.html" class="block rounded-xl border border-white/10 overflow-hidden hover:border-white/30">
<img src="${esc(img(p.img || (p.images || [])[0] || ''))}" alt="${esc(seoTitleOf(p))}" class="w-full h-48 object-cover" loading="lazy">
<div class="p-4"><h3 class="font-bold mb-1">${esc(seoTitleOf(p))}</h3><p class="text-sm text-white/60">${esc(p.location)}</p><p class="g font-bold mt-2">يبدأ من ${money(p.price)} جنيه</p></div></a>`;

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
// Only developers whose projects are certain; compounds not listed here get no developer page.
const DEVELOPERS = [
  { en: 'mountain-view', ar: 'ماونتن فيو', enName: 'Mountain View', re: /mountain-view|^aliva|icity/ },
  { en: 'palm-hills', ar: 'بالم هيلز', enName: 'Palm Hills Developments', re: /palm-hills|^hacienda|^capital-gardens/ },
  { en: 'hyde-park', ar: 'هايد بارك', enName: 'Hyde Park Developments', re: /^hyde-park/ },
  { en: 'la-vista', ar: 'لافيستا', enName: 'La Vista', re: /^el-patio/ },
  { en: 'talaat-moustafa', ar: 'طلعت مصطفى', enName: 'Talaat Moustafa Group', re: /^privado/ },
  { en: 'emaar-misr', ar: 'إعمار مصر', enName: 'Emaar Misr', re: /^mivida/ },
  { en: 'modon', ar: 'مدن القابضة', enName: 'Modon Holding', re: /^wadi-yemm/ },
];
const devOf = (p) => { const c = compoundOf(p); return c ? DEVELOPERS.find((d) => d.re.test(c.en)) || null : null; };
const FAMILIES = [
  { en: 'apartments', pl: 'شقق', kinds: ['apartment', 'studio', 'duplex', 'penthouse'] },
  { en: 'villas', pl: 'فيلات', kinds: ['villa', 'twin-house', 'townhouse', 'ivilla'] },
  { en: 'chalets', pl: 'شاليهات', kinds: ['chalet'] },
  { en: 'offices', pl: 'مكاتب إدارية', kinds: ['office'] },
  { en: 'shops', pl: 'محلات وعيادات', kinds: ['shop', 'clinic'] },
];
const familyOf = (p) => FAMILIES.find((f) => f.kinds.includes(kindOf(p).en)) || FAMILIES[0];
const textOf = (p) => `${p.title || ''} ${p.titleEn || ''} ${p.description || ''}`;
const isRTM = (p) => /استلام فوري|ready to move|ready-to-move|\bRTM\b/i.test(textOf(p));
const isInst = (p) => /تقسيط|أقساط|قسط|installment|down ?payment|مقدم/i.test(textOf(p));
const MIN_FILTER = 2;
// Each filter page: { dir, list, h1, kw (main keyword), parent: {name, href}, kind }
const filters = [];
const addFilter = (f) => { if (f.list.length >= MIN_FILTER && f.list.length < f.parentSize) filters.push(f); };
for (const a of areas.values()) {
  const pHref = `/${OUT_DIR}/${a.en}/`;
  for (const fam of FAMILIES) {
    const list = a.list.filter((p) => familyOf(p) === fam);
    addFilter({ dir: `${a.en}/${fam.en}`, list, parentSize: a.list.length, kw: `${fam.pl} للبيع في ${a.ar}`, area: a, fam, parent: { name: `عقارات للبيع في ${a.ar}`, href: pHref } });
  }
  addFilter({ dir: `${a.en}/ready-to-move`, list: a.list.filter(isRTM), parentSize: a.list.length + 1, kw: `عقارات استلام فوري في ${a.ar}`, area: a, pay: 'rtm', parent: { name: `عقارات للبيع في ${a.ar}`, href: pHref } });
  addFilter({ dir: `${a.en}/installments`, list: a.list.filter(isInst), parentSize: a.list.length + 1, kw: `${kindsPhrase(a.list)} للبيع في ${a.ar} بالتقسيط`, area: a, pay: 'inst', parent: { name: `عقارات للبيع في ${a.ar}`, href: pHref } });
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
<p class="text-sm text-white/50">المصادر: ${g.src.map(([t, u]) => `<a href="${u}" rel="nofollow noopener" target="_blank" class="hover:underline">${esc(t)}</a>`).join(' · ')}</p>
</section>`;
};
const filterByDir = new Map(filters.map((f) => [f.dir, f]));
const devGroups = DEVELOPERS.map((d) => ({ ...d, list: props.filter((p) => devOf(p)?.en === d.en) })).filter((d) => d.list.length);

// ---------- property pages ----------
for (const p of props) {
  const images = (Array.isArray(p.images) && p.images.length ? p.images : [p.img]).filter(Boolean).map(img);
  const seo = seoTitleOf(p);
  const a = areaOf(p), c = compoundOf(p);
  const title = `${seo} | ${BRAND}`;
  const desc = cut(`${seo} يبدأ من ${money(p.price)} جنيه. ${p.description || ''}`, 158);
  const canonical = urlOf(p);
  const wa = `https://wa.me/${PHONE}?text=${encodeURIComponent('مهتم بالعقار: ' + seo + ' ' + canonical)}`;
  const listing = {
    '@context': 'https://schema.org', '@type': 'RealEstateListing',
    name: seo, alternateName: plain(p.titleEn) || undefined, description: plain(p.description),
    url: canonical, image: images, datePosted: today,
    offers: { '@type': 'Offer', price: Number(p.price) || undefined, priceCurrency: 'EGP', availability: 'https://schema.org/InStock' },
    address: { '@type': 'PostalAddress', addressLocality: plain(p.locationEn || p.location), addressCountry: 'EG' },
    floorSize: p.area ? { '@type': 'QuantitativeValue', value: Number(p.area), unitCode: 'MTK' } : undefined,
    numberOfRooms: p.beds || undefined, numberOfBathroomsTotal: p.baths || undefined,
  };
  const trail = [{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }, { name: `عقارات للبيع في ${a.ar}`, href: `/${OUT_DIR}/${a.en}/` }];
  if (c) trail.push({ name: c.ar, href: `/${OUT_DIR}/${c.en}/` });
  trail.push({ name: seo, href: `/${OUT_DIR}/${slugOf(p)}.html` });
  const related = (c ? compounds.get(c.en).list : areas.get(a.en).list).filter((x) => x.id !== p.id).slice(0, 6);
  const html = `${head(title, desc, canonical, images[0])}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-8">
${crumbs(trail)}
<h1 class="text-2xl md:text-3xl font-bold mb-2">${esc(seo)}</h1>
<p class="text-white/70 mb-4">${esc(p.title)}</p>
<p class="text-2xl font-bold g mb-6">يبدأ من ${money(p.price)} جنيه</p>
<div class="grid gap-3 ${images.length > 1 ? 'md:grid-cols-2' : ''} mb-6">
${images.map((src, i) => `<img src="${esc(src)}" alt="${esc(seo)} - صورة ${i + 1}" class="w-full rounded-xl object-cover max-h-[420px]" loading="${i ? 'lazy' : 'eager'}">`).join('\n')}
</div>
<ul class="flex flex-wrap gap-4 mb-6 text-white/80">
${p.beds ? `<li>${esc(p.beds)} غرف</li>` : ''}${p.baths ? `<li>${esc(p.baths)} حمام</li>` : ''}${p.area ? `<li>${esc(p.area)} م²</li>` : ''}
</ul>
<div class="flex flex-wrap gap-3 mb-8">
<a href="${wa}" class="bg-g text-black font-bold px-6 py-3 rounded-xl">استفسر على واتساب</a>
<a href="/property.html?id=${encodeURIComponent(p.id)}" class="border border-white/20 px-6 py-3 rounded-xl">كل التفاصيل والصور</a>
</div>
<section class="leading-8 mb-10">
<h2 class="text-xl font-bold mb-3">تفاصيل ${esc(kindOf(p).ar)} للبيع في ${esc(a.ar)}${c ? ' – ' + esc(c.ar) : ''}</h2>
<p>${esc(p.description).replace(/\n/g, '<br>')}</p>
</section>
${p.titleEn || p.descriptionEn ? `<section lang="en" dir="ltr" class="leading-7 border-t border-white/10 pt-8 mb-10">
<h2 class="text-xl font-bold mb-2">${esc(p.titleEn || '')}</h2>
<p class="text-sm text-white/60 mb-3">${esc(p.locationEn || '')} · Starting from EGP ${money(p.price)}</p>
<p>${esc(p.descriptionEn || '').replace(/\n/g, '<br>')}</p>
</section>` : ''}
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
  const ff = filterByDir.get(`${a.en}/${fam.en}`); if (ff) ls.push(chip(`/${OUT_DIR}/${ff.dir}/`, ff.kw));
  if (isRTM(p) && filterByDir.get(`${a.en}/ready-to-move`)) ls.push(chip(`/${OUT_DIR}/${a.en}/ready-to-move/`, `استلام فوري في ${a.ar}`));
  if (d) ls.push(chip(`/${OUT_DIR}/developers/${d.en}/`, `مشروعات ${d.ar}`));
  return ls.length ? `<div class="flex flex-wrap gap-2 mt-6">${ls.join('')}</div>` : '';
})()}
</main>
${footer()}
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

// ---------- hub pages ----------
const hub = ({ dir, h1, title, desc, intro, list, trail, links, extra = '', faq = [] }) => {
  fs.mkdirSync(path.join(OUT_DIR, dir), { recursive: true });
  const canonical = `${SITE}/${OUT_DIR}/${dir}/`;
  const itemList = { '@context': 'https://schema.org', '@type': 'ItemList', name: h1, itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: urlOf(p), name: seoTitleOf(p) })) };
  fs.writeFileSync(path.join(OUT_DIR, dir, 'index.html'), `${head(title, desc, canonical, img(list[0]?.img))}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-8">
${crumbs(trail)}
<h1 class="text-2xl md:text-3xl font-bold mb-3">${esc(h1)}</h1>
<p class="text-white/80 leading-8 mb-6">${intro}</p>
${links ? `<div class="flex flex-wrap gap-2 mb-6">${links}</div>` : ''}
<div class="grid gap-4 md:grid-cols-3">
${list.map(card).join('\n')}
</div>
${extra}
${faq.length ? `<section class="border-t border-white/10 pt-8 mt-10">
<h2 class="text-xl font-bold mb-4">أسئلة شائعة</h2>
${faq.map((f) => `<details class="border border-white/10 rounded-xl p-4 mb-3"><summary class="font-bold cursor-pointer">${esc(f.q)}</summary><p class="mt-3 text-white/80 leading-8">${esc(f.a)}</p></details>`).join('\n')}
</section>` : ''}
</main>
${footer()}
${ld(itemList)}
${faq.length ? ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }) : ''}
</body>
</html>
`);
  return canonical;
};


const pre = (c) => /mall|business-park|hacienda/.test(c.en) ? '' : 'كمبوند ';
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

const compoundContent = (c, kp) => {
  const about = linesWith(c.list, '🏡').map(strip);
  const loc = linesWith(c.list, '📍').map(strip);
  const pay = linesWith(c.list, '💳');
  const rows = priceRows(c.list, (p) => kindOf(p).ar);
  const name = c.ar;
  const rtm = c.list.some((p) => payOf(p) === 'استلام فوري');
  const min = Math.min(...c.list.map((p) => Number(p.price) || Infinity));
  const faq = [
    { q: `كام أسعار ${kp} في ${name} ${YEAR}؟`, a: rows.map(([k, r]) => `${k} ${sizeTxt(r) !== '—' ? sizeTxt(r) + ' ' : ''}يبدأ من ${money(r.min)} جنيه`).join('، ') + '. الأسعار تبدأ من وقابلة للتغيير حسب المتاح.' },
    { q: `فين موقع ${name}؟ (${name} لوكيشن)`, a: loc[0] || `${name} في ${c.area.ar}.` },
    pay.length ? { q: `إيه أنظمة السداد في ${name}؟`, a: pay.slice(0, 3).join(' — ') } : null,
    { q: `إيه أنواع الوحدات المتاحة للبيع في ${name}؟`, a: rows.map(([k, r]) => `${k} (${r.n} عرض)`).join('، ') + '.' },
    { q: `هل فيه وحدات استلام فوري في ${name}؟`, a: rtm ? `أيوه، فيه وحدات استلام فوري متاحة في ${name}.` : `العروض المتاحة حاليًا في ${name} تحت الإنشاء بأنظمة تقسيط؛ تواصل معنا لمعرفة أقرب ميعاد استلام.` },
    { q: `أرخص وحدة للبيع في ${name} بكام؟`, a: `أقل سعر متاح حاليًا في ${name} يبدأ من ${money(min)} جنيه.` },
  ].filter(Boolean);
  const kws = [`${pre(c)}${name}`, `أسعار ${name} ${YEAR}`, `${kp} للبيع في ${name}`, `${name} لوكيشن`, `موقع ${name}`, `${name} ${c.area.ar}`, `${name} بالتقسيط`, `مساحات ${name}`, `أنظمة سداد ${name}`, ...rows.map(([k]) => `${k} للبيع في ${name}`), rtm ? `${name} استلام فوري` : `${name} تحت الإنشاء`];
  const extra = `<section class="border-t border-white/10 pt-8 mt-10 leading-8">
${about.length ? `<h2 class="text-xl font-bold mb-3">عن ${esc(pre(c) + name)}</h2><p class="text-white/80 mb-6">${esc(about[0])}</p>` : ''}
${loc.length ? `<h2 class="text-xl font-bold mb-3">موقع ${esc(name)}</h2><p class="text-white/80 mb-6">${esc(loc[0])}</p>` : ''}
<h2 class="text-xl font-bold mb-3">أسعار ${esc(kp)} في ${esc(name)} ${YEAR}</h2>
${table('نوع الوحدة', rows)}
${pay.length ? `<h2 class="text-xl font-bold mt-8 mb-3">أنظمة السداد في ${esc(name)}</h2><ul class="list-disc pr-6 text-white/80">${pay.slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
<h2 class="text-lg font-bold mt-8 mb-3">عمليات بحث مرتبطة بـ ${esc(name)}</h2>
${tags(kws)}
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
    cs.length ? { q: `إيه أشهر الكمبوندات اللي فيها وحدات للبيع في ${a.ar}؟`, a: cs.map((c) => `${c.ar} (${c.list.length} عرض)`).join('، ') + '.' } : null,
    { q: `هل فيه ${kp} بالتقسيط في ${a.ar}؟`, a: `أيوه، أغلب العروض في ${a.ar} بمقدمات تبدأ من نسب بسيطة وأقساط على سنين طويلة حسب خطة كل مطور.` },
  ].filter((f) => f && f.a);
  const kws = [`${kp} للبيع في ${a.ar}`, `شقق للبيع في ${a.ar} بالتقسيط`, `عقارات للبيع في ${a.ar}`, `أسعار العقارات في ${a.ar} ${YEAR}`, `كمبوندات ${a.ar}`, ...rowsK.map(([k]) => `${k} للبيع في ${a.ar}`), ...cs.map((c) => `${c.ar} ${a.ar}`)];
  const extra = `<section class="border-t border-white/10 pt-8 mt-10 leading-8">
<h2 class="text-xl font-bold mb-3">أسعار العقارات في ${esc(a.ar)} ${YEAR} حسب نوع الوحدة</h2>
${table('نوع الوحدة', rowsK)}
${cs.length ? `<h2 class="text-xl font-bold mt-8 mb-3">أسعار الكمبوندات في ${esc(a.ar)}</h2>${table('الكمبوند', rowsC)}` : ''}
<h2 class="text-lg font-bold mt-8 mb-3">عمليات بحث مرتبطة بـ ${esc(a.ar)}</h2>
${tags(kws)}
</section>`;
  return { extra, faq };
};

const hubUrls = [];

for (const a of areas.values()) {
  const kp = kindsPhrase(a.list);
  const cs = [...compounds.values()].filter((c) => c.area.en === a.en);
  const min = Math.min(...a.list.map((p) => Number(p.price) || Infinity));
  const ac = areaContent(a, kp, cs);
  hubUrls.push(hub({
    extra: guideHtml(a.en) + ac.extra, faq: ac.faq,
    dir: a.en,
    h1: `${kp} للبيع في ${a.ar} بالتقسيط`,
    title: cut(`${kp} للبيع في ${a.ar} بالتقسيط`, 64) + ` | ${BRAND}`,
    desc: cut(`${a.list.length} عرض ${kp} للبيع في ${a.ar} بالتقسيط${a.list.some((p) => payOf(p) === 'استلام فوري') ? ' واستلام فوري' : ''}${cs.length ? ' في ' + cs.map((c) => c.ar).join(' و') : ''}، تبدأ من ${money(min)} جنيه. أسعار وخطط سداد رسمية من المطورين.`, 158),
    intro: `${a.list.length} عرض ${esc(kp)} للبيع في ${esc(a.ar)}${cs.length ? ' داخل ' + cs.map((c) => `<a class="g hover:underline" href="/${OUT_DIR}/${c.en}/">${esc(c.ar)}</a>`).join(' و') : ''}، الأسعار تبدأ من ${money(min)} جنيه بمقدمات وأقساط مباشرة من المطور. كل عرض فيه المساحة والسعر وخطة السداد وصور الوحدة.`,
    list: a.list,
    trail: [{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }, { name: `عقارات للبيع في ${a.ar}`, href: `/${OUT_DIR}/${a.en}/` }],
    links: [...filters.filter((f) => f.area && f.area.en === a.en).map((f) => chip(`/${OUT_DIR}/${f.dir}/`, `${f.fam ? f.fam.pl : f.sub ? f.sub.ar : f.pay === 'rtm' ? 'استلام فوري' : 'بالتقسيط'} (${f.list.length})`)), ...cs.map((c) => chip(`/${OUT_DIR}/${c.en}/`, `${c.ar} (${c.list.length})`))].join(''),
  }));
}

for (const c of compounds.values()) {
  const kp = kindsPhrase(c.list);
  const min = Math.min(...c.list.map((p) => Number(p.price) || Infinity));
  const cc = compoundContent(c, kp);
  hubUrls.push(hub({
    extra: cc.extra, faq: cc.faq,
    dir: c.en,
    h1: `${kp} للبيع في ${pre(c)}${c.ar} – ${c.area.ar}`,
    title: (((t) => t.length <= 64 ? t : `${kp} للبيع في ${pre(c)}${c.ar}`)(`${kp} للبيع في ${pre(c)}${c.ar} – ${c.area.ar}`)) + ` | ${BRAND}`,
    desc: cut(`أسعار ${kp} للبيع في ${c.ar} ${c.area.ar} تبدأ من ${money(min)} جنيه، وعدد الوحدات المتاحة ${c.list.length} بالمساحات وخطط السداد والصور الرسمية.`, 158),
    intro: `${esc(kp)} للبيع في ${esc(c.ar)} (${c.list.length} عرض متاح) في <a class="g hover:underline" href="/${OUT_DIR}/${c.area.en}/">${esc(c.area.ar)}</a>${((d) => d ? ` من <a class="g hover:underline" href="/${OUT_DIR}/developers/${d.en}/">${esc(d.ar)}</a>` : '')(devOf(c.list[0]))}، الأسعار تبدأ من ${money(min)} جنيه. اختار الوحدة المناسبة واطلب عرض السعر الرسمي على واتساب.`,
    list: c.list,
    trail: [{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }, { name: `عقارات للبيع في ${c.area.ar}`, href: `/${OUT_DIR}/${c.area.en}/` }, { name: c.ar, href: `/${OUT_DIR}/${c.en}/` }],
  }));
}

// ---------- filter pages ----------
const filterContent = (f) => {
  const rowsC = priceRows(f.list, (p) => { const c = compoundOf(p); return c ? `<a class="g hover:underline" href="/${OUT_DIR}/${c.en}/">${esc(c.ar)}</a>` : esc(areaOf(p).ar); });
  const rowsK = priceRows(f.list, (p) => kindOf(p).ar);
  const min = Math.min(...f.list.map((p) => Number(p.price) || Infinity));
  const cheapest = f.list.find((p) => Number(p.price) === min);
  const cs = [...new Set(f.list.map((p) => compoundOf(p)?.ar).filter(Boolean))];
  const where = f.area ? f.area.ar : 'مصر';
  const faq = [
    { q: `كام أسعار ${f.kw} ${YEAR}؟`, a: rowsK.map(([k, r]) => `${k} ${sizeTxt(r) !== '—' ? sizeTxt(r) + ' ' : ''}يبدأ من ${money(r.min)} جنيه`).join('، ') + '. الأسعار تبدأ من وبتتأكد وقت الحجز حسب المتاح.' },
    cheapest ? { q: `إيه أرخص ${f.fam ? f.fam.pl.split(' ')[0] : 'وحدة'} متاحة في ${where} دلوقتي؟`, a: `${seoTitleOf(cheapest)} بسعر يبدأ من ${money(min)} جنيه.` } : null,
    cs.length ? { q: `في أنهي كمبوندات فيه ${f.kw.replace(/ في .*$/, '')}${f.area ? ' في ' + f.area.ar : ''}؟`, a: cs.join('، ') + '.' } : null,
    f.pay === 'rtm' ? { q: 'يعني إيه استلام فوري؟', a: 'الوحدة مبنية وجاهزة للتسليم بعد التعاقد، من غير فترة انتظار إنشاء. الحالة والتشطيب مكتوبين في تفاصيل كل عرض.' } : null,
    f.pay === 'inst' ? { q: 'أنظمة التقسيط بتكون إزاي؟', a: 'كل مطور له خطة سداد مختلفة: نسبة مقدم وعدد سنين أقساط. خطة كل وحدة مكتوبة في صفحتها بالأرقام من عرض المطور الرسمي.' } : null,
  ].filter(Boolean);
  const kws = [f.kw, `${f.kw} ${YEAR}`, `أسعار ${f.kw.replace(/ للبيع/, '')}`, ...(f.area ? [`${f.kw.replace(/ في .*$/, '')} في ${f.area.ar} بالتقسيط`, `${f.kw.replace(/ في .*$/, '')} في ${f.area.ar} استلام فوري`] : []), ...cs.slice(0, 6).map((c) => `${f.fam ? f.fam.pl : 'وحدات'} ${c}`)];
  const sib = filters.filter((g) => g !== f && ((f.area && g.area && g.area.en === f.area.en) || (!f.area && !g.area)));
  const extra = `<section class="border-t border-white/10 pt-8 mt-10 leading-8">
<h2 class="text-xl font-bold mb-3">أسعار ${esc(f.kw.replace(/ للبيع/, ''))} ${YEAR} حسب ${f.area ? 'الكمبوند' : 'المكان'}</h2>
${table(f.area ? 'الكمبوند' : 'الكمبوند / المنطقة', rowsC)}
${rowsK.length > 1 ? `<h2 class="text-xl font-bold mt-8 mb-3">حسب نوع الوحدة</h2>${table('نوع الوحدة', rowsK)}` : ''}
${sib.length ? `<h2 class="text-lg font-bold mt-8 mb-3">تصفح كمان</h2><div class="flex flex-wrap gap-2">${sib.map((g) => chip(`/${OUT_DIR}/${g.dir}/`, g.kw)).join('')}</div>` : ''}
<h2 class="text-lg font-bold mt-8 mb-3">عمليات بحث مرتبطة</h2>
${tags(kws)}
</section>`;
  return { extra, faq, min, cs };
};
for (const f of filters) {
  const fc = filterContent(f);
  const trail = [{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }];
  if (f.area) trail.push(f.parent);
  trail.push({ name: f.kw, href: `/${OUT_DIR}/${f.dir}/` });
  const payTxt = f.pay === 'rtm' ? 'جاهزة للاستلام' : f.pay === 'inst' ? 'بمقدم وأقساط من المطور' : '';
  hubUrls.push(hub({
    extra: (f.guide ? guideHtml(f.guide) : '') + fc.extra, faq: fc.faq, dir: f.dir, list: f.list, trail,
    h1: `${f.kw}${(f.fam || f.sub) && !f.pay ? ' بالتقسيط' : ''}`,
    title: [`${f.kw} ${YEAR} – تبدأ من ${money(fc.min)} جنيه`, `${f.kw} ${YEAR} | الأسعار والتقسيط`, `${f.kw} ${YEAR}`, cut(f.kw, 64)].find((t) => t.length <= 64) + ` | ${BRAND}`,
    desc: cut(`${f.list.length} عرض ${f.kw}${payTxt ? ' ' + payTxt : ''}${fc.cs.length ? ' في ' + fc.cs.slice(0, 4).join(' و') : ''}، تبدأ من ${money(fc.min)} جنيه. أسعار ومساحات وخطط سداد رسمية من المطورين.`, 158),
    intro: `${f.list.length} عرض ${esc(f.kw)}${payTxt ? ' ' + payTxt : ''}، الأسعار تبدأ من ${money(fc.min)} جنيه. كل عرض فيه المساحة والسعر وخطة السداد وصور الوحدة الرسمية. <a class="g hover:underline" href="${f.parent.href}">${esc(f.parent.name)}</a>`,
  }));
}

// ---------- developer pages ----------
{
  const devHubs = [];
  for (const d of devGroups) {
    const cs = [...compounds.values()].filter((c) => devOf(c.list[0])?.en === d.en);
    const ar = [...new Set(d.list.map((p) => areaOf(p).ar))];
    const kp = kindsPhrase(d.list);
    const min = Math.min(...d.list.map((p) => Number(p.price) || Infinity));
    const rowsC = priceRows(d.list, (p) => { const c = compoundOf(p); return `<a class="g hover:underline" href="/${OUT_DIR}/${c.en}/">${esc(c.ar)}</a>`; });
    const faq = [
      { q: `إيه مشروعات ${d.ar} المتاح فيها وحدات للبيع؟`, a: cs.map((c) => `${c.ar} في ${c.area.ar} (${c.list.length} عرض)`).join('، ') + '.' },
      { q: `كام أسعار وحدات ${d.ar} ${YEAR}؟`, a: `أقل سعر متاح حاليًا في مشروعات ${d.ar} يبدأ من ${money(min)} جنيه، والتفاصيل حسب كل مشروع في الجدول.` },
      { q: `${d.ar} عندها مشروعات في أنهي مناطق؟`, a: `العروض المتاحة عندنا من ${d.ar} في ${ar.join(' و')}.` },
    ];
    const kws = [`مشروعات ${d.ar}`, `${d.ar} للتطوير العقاري`, `أسعار ${d.ar} ${YEAR}`, `${d.enName}`, ...cs.map((c) => c.ar), ...ar.map((x) => `${d.ar} ${x}`)];
    const extra = `<section class="border-t border-white/10 pt-8 mt-10 leading-8">
<h2 class="text-xl font-bold mb-3">أسعار مشروعات ${esc(d.ar)} ${YEAR}</h2>
${table('المشروع', rowsC)}
<h2 class="text-lg font-bold mt-8 mb-3">عمليات بحث مرتبطة بـ ${esc(d.ar)}</h2>
${tags(kws)}
</section>`;
    const dir = `developers/${d.en}`;
    devHubs.push(d);
    hubUrls.push(hub({
      extra, faq, dir, list: d.list,
      h1: `مشروعات ${d.ar} (${d.enName}) – ${kp} للبيع`,
      title: cut(`مشروعات ${d.ar} ${YEAR} – أسعار ${kp} للبيع`, 64) + ` | ${BRAND}`,
      desc: cut(`${d.list.length} عرض في مشروعات ${d.ar}: ${cs.map((c) => c.ar).join('، ')}. ${kp} للبيع تبدأ من ${money(min)} جنيه بأنظمة سداد رسمية.`, 158),
      intro: `وحدات للبيع في ${cs.length} ${cs.length > 2 ? 'مشروعات' : 'مشروع'} من ${esc(d.ar)} في ${esc(ar.join(' و'))}، الأسعار تبدأ من ${money(min)} جنيه.`,
      trail: [{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }, { name: 'المطورين', href: `/${OUT_DIR}/developers/` }, { name: `مشروعات ${d.ar}`, href: `/${OUT_DIR}/${dir}/` }],
      links: cs.map((c) => chip(`/${OUT_DIR}/${c.en}/`, `${c.ar} (${c.list.length})`)).join(''),
    }));
  }
  // developers index
  fs.mkdirSync(path.join(OUT_DIR, 'developers'), { recursive: true });
  const dCanon = `${SITE}/${OUT_DIR}/developers/`;
  fs.writeFileSync(path.join(OUT_DIR, 'developers', 'index.html'), `${head(`شركات التطوير العقاري ومشروعاتها – وحدات للبيع | ${BRAND}`, `وحدات للبيع في مشروعات ${devHubs.map((d) => d.ar).join(' و')} بالأسعار وخطط السداد الرسمية.`, dCanon, img(props[0]?.img))}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-8">
${crumbs([{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }, { name: 'المطورين', href: `/${OUT_DIR}/developers/` }])}
<h1 class="text-2xl md:text-3xl font-bold mb-6">شركات التطوير العقاري – مشروعات ووحدات للبيع</h1>
<div class="grid gap-4 md:grid-cols-2">
${devHubs.map((d) => `<a href="/${OUT_DIR}/developers/${d.en}/" class="block border border-white/10 rounded-xl p-5 hover:border-white/30"><h2 class="text-xl font-bold mb-1">${esc(d.ar)}</h2><p class="text-sm text-white/60">${esc(d.enName)} · ${d.list.length} عرض</p></a>`).join('\n')}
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
fs.writeFileSync(path.join(OUT_DIR, 'index.html'), `${head(`شقق وفيلات ومحلات للبيع بالتقسيط في مصر | ${BRAND}`, 'عقارات للبيع بالتقسيط واستلام فوري في التجمع الخامس والمقطم و6 أكتوبر والشيخ زايد والعاصمة الإدارية والساحل الشمالي من هايد بارك وبالم هيلز وماونتن فيو والغنيم.', `${SITE}/${OUT_DIR}/`, img(props[0]?.img))}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-8">
${crumbs([{ name: 'الرئيسية', href: '/' }, { name: 'عقارات للبيع', href: `/${OUT_DIR}/` }])}
<h1 class="text-2xl md:text-3xl font-bold mb-4">شقق وفيلات ومحلات للبيع بالتقسيط في مصر</h1>
<div class="flex flex-wrap gap-2 mb-4">${areaChips}</div>
<div class="flex flex-wrap gap-2 mb-4">${filters.filter((f) => !f.area).map((f) => chip(`/${OUT_DIR}/${f.dir}/`, f.kw)).join('')}</div>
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
fs.mkdirSync('about', { recursive: true });
const aboutTitle = `من نحن – ${BIZ.nameAr} (Ascend Real Estate) | سجل تجاري ${BIZ.cr}`;
const aboutDesc = `${BIZ.nameAr} وسيط عقاري مسجل بالسجل التجاري رقم ${BIZ.cr} ورقم تسجيل ضريبي ${BIZ.tax}. عروض رسمية من المطورين في التجمع الخامس والمقطم و6 أكتوبر والعاصمة والساحل الشمالي.`;
fs.writeFileSync('about/index.html', `${head(aboutTitle, aboutDesc, `${SITE}/about/`, img(props[0]?.img))}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-8 leading-8">
${crumbs([{ name: 'الرئيسية', href: '/' }, { name: 'من نحن', href: '/about/' }])}
<h1 class="text-2xl md:text-3xl font-bold mb-4">من نحن – ${esc(BIZ.nameAr)} (Ascend Real Estate)</h1>
<p class="mb-4">Ascend Real Estate منشأة وساطة وتسويق عقاري مسجلة رسميًا في مصر، بيديرها ${esc(BIZ.owner)}، ولها مقر رئيسي في منوف وفرعين في التجمع الخامس والشيخ زايد. بنعرض وحدات المطورين بأسعارهم وخطط سدادهم الرسمية، وبنساعدك تقارن بين المشروعات وتختار الوحدة المناسبة لميزانيتك.</p>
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

// ---------- IndexNow key file ----------
fs.writeFileSync(`${INDEXNOW_KEY}.txt`, INDEXNOW_KEY);

// ---------- sitemap ----------
const urls = [`${SITE}/`, `${SITE}/${OUT_DIR}/`, ...hubUrls, `${SITE}/about/`, ...props.map(urlOf)];
fs.writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u, i) => `  <url>
    <loc>${u}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${i < 2 + hubUrls.length ? 'daily' : 'weekly'}</changefreq>
    <priority>${i === 0 ? '1.0' : i < 2 + hubUrls.length ? '0.9' : '0.8'}</priority>
  </url>`).join('\n')}
</urlset>
`);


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
  const latest = [...props].reverse().slice(0, 12);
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
<p class="mb-8"><a href="/${OUT_DIR}/" class="text-ascend-green font-bold">كل العقارات للبيع ←</a></p>
<div class="rounded-2xl border border-ascend-cardBorder p-5 text-sm text-ascend-muted leading-7">
<strong class="text-white">${esc(BIZ.nameAr)} – منشأة مسجلة رسميًا:</strong> سجل تجاري رقم ${BIZ.cr} (${esc(BIZ.crOffice)}) · رقم التسجيل الضريبي ${BIZ.tax} · النشاط: ${esc(BIZ.activity)}. <a href="/about/" class="text-ascend-green">من نحن</a>
</div>
</div>
</section>
`;
  home = between(home, 'seo-hubs', hubsBlock, (h, b) => h.includes('<!-- Footer -->') ? h.replace('<!-- Footer -->', `${b}\n<!-- Footer -->`) : h.replace('<footer', `${b}\n<footer`));
  if (home !== before) fs.writeFileSync('index.html', home);
}

// ---------- IndexNow payload (sent by the workflow after deploy) ----------
fs.writeFileSync('indexnow.json', JSON.stringify({ host: 'ascendrealestates.com', key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList: urls }));

console.log(`Built ${props.length} property pages, ${hubUrls.length} hub pages, index and sitemap.`);
