// Builds one static, indexable page per property from properties.json,
// a /properties/ index page, sitemap.xml, and a homepage meta description.
// Runs in GitHub Actions on every change to properties.json. No dependencies.
import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://ascendrealestates.com';
const PHONE = '201004104887';
const OUT_DIR = 'properties';
const HOME_DESC = 'Ascend Real Estate - وساطة عقارية معتمدة: شقق وفيلات وشاليهات ومكاتب للبيع بالتقسيط في التجمع الخامس ومستقبل سيتي و6 أكتوبر والساحل الشمالي من كبار المطورين. Apartments, villas and chalets for sale in Egypt.';

const props = JSON.parse(fs.readFileSync('properties.json', 'utf8'));
const today = new Date().toISOString().slice(0, 10);

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const cut = (s, n) => { s = plain(s); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const money = (n) => Number(n || 0).toLocaleString('en-US');
const slugOf = (p) => {
  const base = plain(p.titleEn || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70);
  return (base ? base + '-' : '') + p.id;
};
const urlOf = (p) => `${SITE}/${OUT_DIR}/${slugOf(p)}.html`;
const typeAr = { villa: 'فيلا', apartment: 'شقة', duplex: 'دوبلكس', penthouse: 'بنتهاوس', office: 'مكتب' };
const actionAr = { buy: 'للبيع', rent: 'للإيجار' };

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
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700&display=swap" rel="stylesheet">
<style>body{font-family:'Cairo',sans-serif;background:#0b0f0d;color:#e8ece9}.g{color:#22e584}.bg-g{background:#22e584}</style>
</head>`;

const nav = `<header class="border-b border-white/10"><div class="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
<a href="/" class="text-2xl font-bold g">ASCEND</a>
<nav class="flex gap-4 text-sm"><a href="/" class="hover:underline">الرئيسية</a><a href="/${OUT_DIR}/" class="hover:underline">كل العقارات</a></nav>
</div></header>`;

const footer = `<footer class="border-t border-white/10 mt-12"><div class="max-w-5xl mx-auto px-4 py-6 text-sm text-white/60">
Ascend Real Estate · <a href="tel:+${PHONE}" class="hover:underline">01004104887</a> · <a href="mailto:sales@ascendrealestates.com" class="hover:underline">sales@ascendrealestates.com</a>
</div></footer>`;

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const f of fs.readdirSync(OUT_DIR)) if (f.endsWith('.html')) fs.unlinkSync(path.join(OUT_DIR, f));

for (const p of props) {
  const images = (Array.isArray(p.images) && p.images.length ? p.images : [p.img]).filter(Boolean);
  const title = `${plain(p.title)} | Ascend Real Estate`;
  const desc = cut(`${plain(p.title)}. ${p.description || ''}`, 160);
  const canonical = urlOf(p);
  const wa = `https://wa.me/${PHONE}?text=${encodeURIComponent('مهتم بالعقار: ' + plain(p.title) + ' ' + canonical)}`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: plain(p.title),
    alternateName: plain(p.titleEn) || undefined,
    description: plain(p.description),
    url: canonical,
    image: images,
    datePosted: today,
    offers: { '@type': 'Offer', price: Number(p.price) || undefined, priceCurrency: 'EGP', availability: 'https://schema.org/InStock' },
    address: { '@type': 'PostalAddress', addressLocality: plain(p.locationEn || p.location), addressCountry: 'EG' },
    floorSize: p.area ? { '@type': 'QuantitativeValue', value: Number(p.area), unitCode: 'MTK' } : undefined,
    numberOfRooms: p.beds || undefined,
    numberOfBathroomsTotal: p.baths || undefined,
  };
  const html = `${head(title, desc, canonical, images[0])}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-8">
<p class="text-sm text-white/60 mb-2">${esc(p.category || typeAr[p.type] || '')} ${esc(actionAr[p.action] || '')} · ${esc(p.location)}</p>
<h1 class="text-2xl md:text-3xl font-bold mb-4">${esc(p.title)}</h1>
<p class="text-2xl font-bold g mb-6">يبدأ من ${money(p.price)} جنيه</p>
<div class="grid gap-3 ${images.length > 1 ? 'md:grid-cols-2' : ''} mb-6">
${images.map((src, i) => `<img src="${esc(src)}" alt="${esc(plain(p.title))} - صورة ${i + 1}" class="w-full rounded-xl object-cover max-h-[420px]" loading="${i ? 'lazy' : 'eager'}">`).join('\n')}
</div>
<ul class="flex flex-wrap gap-4 mb-6 text-white/80">
${p.beds ? `<li>${esc(p.beds)} غرف</li>` : ''}${p.baths ? `<li>${esc(p.baths)} حمام</li>` : ''}${p.area ? `<li>${esc(p.area)} م²</li>` : ''}
</ul>
<div class="flex flex-wrap gap-3 mb-8">
<a href="${wa}" class="bg-g text-black font-bold px-6 py-3 rounded-xl">استفسر على واتساب</a>
<a href="/property.html?id=${encodeURIComponent(p.id)}" class="border border-white/20 px-6 py-3 rounded-xl">كل التفاصيل والصور</a>
</div>
<section class="leading-8 mb-10">
<h2 class="text-xl font-bold mb-3">تفاصيل العقار</h2>
<p>${esc(p.description).replace(/\n/g, '<br>')}</p>
</section>
${p.titleEn || p.descriptionEn ? `<section lang="en" dir="ltr" class="leading-7 border-t border-white/10 pt-8">
<h2 class="text-xl font-bold mb-2">${esc(p.titleEn || '')}</h2>
<p class="text-sm text-white/60 mb-3">${esc(p.locationEn || '')} · Starting from EGP ${money(p.price)}</p>
<p>${esc(p.descriptionEn || '').replace(/\n/g, '<br>')}</p>
</section>` : ''}
</main>
${footer}
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u' + '003c')}</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUT_DIR, slugOf(p) + '.html'), html);
}

// Index of all properties (internal links for crawling).
const cards = props.map((p) => `<a href="/${OUT_DIR}/${slugOf(p)}.html" class="block rounded-xl border border-white/10 overflow-hidden hover:border-white/30">
<img src="${esc(p.img || (p.images || [])[0] || '')}" alt="${esc(plain(p.title))}" class="w-full h-48 object-cover" loading="lazy">
<div class="p-4"><h2 class="font-bold mb-1">${esc(p.title)}</h2><p class="text-sm text-white/60">${esc(p.location)}</p><p class="g font-bold mt-2">يبدأ من ${money(p.price)} جنيه</p></div></a>`).join('\n');
fs.writeFileSync(path.join(OUT_DIR, 'index.html'), `${head('عقارات للبيع بالتقسيط في مصر | Ascend Real Estate', 'كل العقارات المتاحة من Ascend Real Estate: شقق وفيلات وشاليهات ومكاتب للبيع بالتقسيط في التجمع الخامس ومستقبل سيتي و6 أكتوبر والساحل الشمالي.', `${SITE}/${OUT_DIR}/`, props[0]?.img)}
<body>
${nav}
<main class="max-w-5xl mx-auto px-4 py-8">
<h1 class="text-2xl md:text-3xl font-bold mb-6">عقارات للبيع بالتقسيط في مصر</h1>
<div class="grid gap-4 md:grid-cols-3">
${cards}
</div>
</main>
${footer}
</body>
</html>
`);

// Sitemap.
const urls = [`${SITE}/`, `${SITE}/${OUT_DIR}/`, ...props.map(urlOf)];
fs.writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u, i) => `  <url>
    <loc>${u}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${i < 2 ? 'daily' : 'weekly'}</changefreq>
    <priority>${i === 0 ? '1.0' : i === 1 ? '0.9' : '0.8'}</priority>
  </url>`).join('\n')}
</urlset>
`);

// Homepage meta description (added once, never duplicated).
if (fs.existsSync('index.html')) {
  let home = fs.readFileSync('index.html', 'utf8');
  if (!/<meta\s+name=["']description["']/i.test(home)) {
    home = home.replace(/<\/title>/i, `</title>\n    <meta name="description" content="${esc(HOME_DESC)}">`);
    fs.writeFileSync('index.html', home);
  }
}

console.log(`Built ${props.length} property pages, index and sitemap.`);
