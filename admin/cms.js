// Builds every public page of kamilavil.com from content.json.
// The admin calls buildSite() in the browser before publishing, tools/build.mjs
// calls the same function locally. Every value is HTML-escaped and every path,
// colour, id and URL is whitelisted, so content can never inject markup or
// scripts into the public pages.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

const str = v => (typeof v === 'string' ? v.trim() : '');
const pair = o => ({ cs: str(o?.cs), en: str(o?.en) });
const has = o => !!(str(o?.cs) || str(o?.en));

// bilingual text: one plain text when both languages match, otherwise a pair of lang spans
const biWith = f => o => {
  const { cs, en } = pair(o);
  if (!en || cs === en) return f(cs);
  if (!cs) return f(en);
  return `<span lang="cs">${f(cs)}</span><span lang="en">${f(en)}</span>`;
};
export const bi = biWith(esc);
// **bold** is the only markup allowed, and only after escaping
const rich = biWith(s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'));
// same as bi, but always a single element so CSS that targets a child span keeps working
const biSpan = o => (/^<span lang/.test(bi(o)) ? bi(o) : `<span>${bi(o)}</span>`);
const T = (cs, en) => bi({ cs, en });

const IMG_RE = /^img\/[a-z0-9][a-z0-9-]*$/;
const EXT_RE = /^(webp|jpg)$/;
const LQIP_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i;
const POS_RE = /^\d{1,3}% \d{1,3}%$/;
const IG_RE = /^[A-Za-z0-9._]{1,30}$/;
const ID_RE = /^[a-z][a-z0-9-]{0,40}$/;
const HEX_RE = /^#[0-9a-f]{6}$/i;
const URL_RE = /^https:\/\/[^\s"'<>\\]+$/;
const LAYOUTS = ['three', 'two', 'pair'];

export const SITE = 'https://kamilavil.com';
// category key -> tab id on /prace/ and labels
export const CATEGORIES = {
  design: { tab: 'art-design', cs: 'Art design', en: 'Art design' },
  'fine-art': { tab: 'fine-art', cs: 'Fine art', en: 'Fine art' },
  exhibition: { tab: 'vystavy', cs: 'Výstavy', en: 'Exhibitions' },
};
export const workPath = w => `prace/${w.id}/index.html`;
const workUrl = w => `/prace/${w.id}/`;
const isExh = w => w.category === 'exhibition';

export function checkImage(im, what = 'fotka') {
  if (!im || !IMG_RE.test(im.img || '')) throw new Error(`Chybí ${what}`);
  if (!EXT_RE.test(im.ext || '')) throw new Error(`Neplatný formát: ${what}`);
  if (im.lqip && !LQIP_RE.test(im.lqip)) throw new Error(`Neplatný náhled: ${what}`);
}
export function checkPiece(p) {
  checkImage(p, 'fotka kusu');
  if (!str(p.name?.cs)) throw new Error('Každý kus musí mít název');
}
export function checkWork(w) {
  if (!str(w.title)) throw new Error('Každá práce musí mít název');
  if (!ID_RE.test(w.id || '')) throw new Error(`Neplatné id práce: ${w.id}`);
  if (!CATEGORIES[w.category]) throw new Error(`${w.title}: neplatná kategorie`);
  if (!HEX_RE.test(w.bg || '') || !HEX_RE.test(w.fg || '')) throw new Error(`${w.title}: neplatná barva`);
  if (!LAYOUTS.includes(w.layout)) throw new Error(`${w.title}: neplatné rozložení`);
  checkImage(w.cover, `úvodní fotka (${w.title})`);
  if (w.side) checkImage(w.side, `fotka vedle textu (${w.title})`);
  (w.gallery || []).forEach(g => checkImage(g, `fotka galerie (${w.title})`));
}

const sec = d => String(Math.round(d * 100) / 100).replace(/^0/, '') + 's';
const delay = d => (d ? ` style="--d:${sec(d)}"` : '');
const num = i => String(i).padStart(2, '0');
const indent = (lines, n) => lines.map(l => ' '.repeat(n) + l);

// <img> with responsive sources and the blurred placeholder
function img(im, sizes, alt, { eager = false, small = false } = {}) {
  const src = w => esc(`/${im.img}-${w}.${im.ext}`);
  const st = [im.lqip && `background-image:url(${im.lqip})`, POS_RE.test(im.pos || '') && im.pos !== '50% 50%' && `object-position:${im.pos}`].filter(Boolean);
  const set = small ? `${src(480)} 480w, ${src(960)} 960w` : `${src(480)} 480w, ${src(960)} 960w, ${src(1440)} 1440w`;
  return `<img src="${src(small ? 480 : 960)}" srcset="${set}" sizes="${sizes}"${st.length ? ` style="${st.join(';')}"` : ''} alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`;
}
const full = im => esc(`/${im.img}-1440.${im.ext}`);

// paragraphs: the first one is the lead, d(i) gives each reveal delay
function paras(list, d, { lead = true, fmt = esc } = {}) {
  const out = [];
  list.filter(has).forEach((t, i) => {
    out.push(`<p class="${i || !lead ? '' : 'lead '}rv"${delay(d(i))}>`);
    const { cs, en } = pair(t);
    if (!en || cs === en) out.push(`  ${fmt(cs || en)}`);
    else out.push(`  <span lang="cs">${fmt(cs)}</span>`, `  <span lang="en">${fmt(en)}</span>`);
    out.push(`</p>`);
  });
  return out;
}
const fmtRich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
const PHONE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>';
const IG_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/></svg>';
const MAIL_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m3 6 9 7 9-7"/></svg>';
const FOLDER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10v6M9 13l3 3 3-3"/></svg>';
const FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' x2='1'%3E%3Cstop offset='0' stop-color='%2389d957'/%3E%3Cstop offset='1' stop-color='%23c9e265'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath fill='url(%23g)' d='M32 4c15 0 28 9 28 27S47 60 31 60 4 49 4 32 17 4 32 4z'/%3E%3Ctext x='32' y='43' text-anchor='middle' font-family='Arial' font-weight='700' font-size='30' fill='%23fff'%3EKV%3C/text%3E%3C/svg%3E";

/* ---------------- page shell ---------------- */

const NAV = [
  { key: 'prace', href: '/prace/', cs: 'Práce', en: 'Work' },
  { key: 'o-mne', href: '/o-mne/', cs: 'O mně', en: 'About' },
  { key: 'press', href: '/press/', cs: 'Press', en: 'Press' },
  { key: 'kontakt', href: '#kontakt', cs: 'Kontakt', en: 'Contact' },
];
const navLink = (n, current, extra = '') => `<a href="${n.href}"${n.key === current ? ' aria-current="page"' : ''}>${T(n.cs, n.en)}${extra}</a>`;

function jsonLd(content) {
  const c = content.contact || {}, ig = str(c.instagram).replace(/^@/, '');
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person', '@id': `${SITE}/#kamila`, name: 'Kamila Vil',
        jobTitle: 'Sklářská výtvarnice a designérka',
        description: 'Sklářská výtvarnice a designérka. Autorské sklo, art design a fine art.',
        url: `${SITE}/`, image: `${SITE}/img/portrait-960.webp`,
        ...(EMAIL_RE.test(str(c.email)) && { email: `mailto:${str(c.email)}` }),
        ...(ig && IG_RE.test(ig) && { sameAs: [`https://www.instagram.com/${ig}/`] }),
        knowsAbout: ['Sklo', 'Glass art', 'Foukané sklo', 'Autorský design'],
      },
      { '@type': 'WebSite', '@id': `${SITE}/#web`, url: `${SITE}/`, name: 'Kamila Vil', inLanguage: ['cs', 'en'], about: { '@id': `${SITE}/#kamila` } },
    ],
  };
  // JSON inside <script>: escape "<" so no value can close the tag
  return `<script type="application/ld+json">\n${JSON.stringify(data, null, 2).replace(/</g, '\\u003c')}\n</script>`;
}

function page(content, { url, title, description, current, body, home = false, preload }) {
  const t = esc(title), d = esc(description);
  return [
    `<!doctype html>`,
    `<html lang="cs">`,
    `<head>`,
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`,
    `<link rel="canonical" href="${SITE}${url}">`,
    `<title>${t}</title>`,
    `<meta name="description" content="${d}">`,
    `<meta name="theme-color" content="#89d957">`,
    `<meta name="author" content="Kamila Vil">`,
    `<meta name="robots" content="index, follow, max-image-preview:large">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Kamila Vil">`,
    `<meta property="og:url" content="${SITE}${url}">`,
    `<meta property="og:locale" content="cs_CZ">`,
    `<meta property="og:locale:alternate" content="en_US">`,
    `<meta property="og:title" content="${t}">`,
    `<meta property="og:description" content="${d}">`,
    `<meta property="og:image" content="${SITE}/og-image.jpg?v=2">`,
    `<meta property="og:image:type" content="image/jpeg">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="Kamila Vil – portfolio, autorské skleněné vázy">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${t}">`,
    `<meta name="twitter:description" content="${d}">`,
    `<meta name="twitter:image" content="${SITE}/og-image.jpg?v=2">`,
    `<link rel="icon" href="${FAVICON}">`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`,
    `<link rel="preconnect" href="https://fonts.googleapis.com">`,
    `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>`,
    `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Quicksand:wght@500;600;700&family=Inter:wght@400;500;600&display=swap">`,
    `<link rel="preload" href="/fonts/BethEllenCZ.woff2" as="font" type="font/woff2" crossorigin>`,
    preload && `<link rel="preload" as="image" href="${esc(`/${preload.img}-960.${preload.ext}`)}" imagesrcset="${esc(`/${preload.img}-480.${preload.ext}`)} 480w, ${esc(`/${preload.img}-960.${preload.ext}`)} 960w, ${esc(`/${preload.img}-1440.${preload.ext}`)} 1440w" imagesizes="100vw">`,
    `<link rel="stylesheet" href="/assets/site.css">`,
    home && jsonLd(content),
    `</head>`,
    `<body class="no-js">`,
    `<div class="progress" aria-hidden="true"></div>`,
    ``,
    `<header class="bar">`,
    `  <a class="logo" href="/">Kamila Vil <i>glass</i></a>`,
    `  <nav class="links" aria-label="Menu">`,
    ...NAV.map(n => `    ${navLink(n, current)}`),
    `  </nav>`,
    `  <div class="lang" role="group" aria-label="Jazyk / Language">`,
    `    <button type="button" data-lang="cs">CZ</button>`,
    `    <button type="button" data-lang="en">EN</button>`,
    `  </div>`,
    `  <button class="burger" type="button" aria-label="Menu" aria-expanded="false"><span></span><span></span><span></span></button>`,
    `</header>`,
    ``,
    `<div class="sheet" aria-hidden="true">`,
    `  <a href="/"${home ? ' aria-current="page"' : ''}>${T('Úvod', 'Home')}</a>`,
    ...NAV.map(n => `  ${navLink(n, current)}`),
    `</div>`,
    ``,
    `<main>`,
    ...body,
    ``,
    ...contactSection(content.contact || {}),
    `</main>`,
    ``,
    `<footer>`,
    `  <span>© ${new Date().getFullYear()} Kamila Vil · ${T('Sklo · Autorský design · Materiálové experimenty', 'Glass · Author design · Material experiments')}</span>`,
    `  <a href="https://weissar.dev">web: weissar.dev</a>`,
    `</footer>`,
    ``,
    `<div class="lb" role="dialog" aria-modal="true" aria-label="Galerie">`,
    `  <div class="stage">`,
    `    <img alt="">`,
    `    <button class="x" type="button" aria-label="Zavřít"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`,
    `    <button class="prev" type="button" aria-label="Předchozí"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 5l-7 7 7 7"/></svg></button>`,
    `    <button class="next" type="button" aria-label="Další"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 5l7 7-7 7"/></svg></button>`,
    `  </div>`,
    `  <div class="cap"></div>`,
    `</div>`,
    ``,
    `<script src="/assets/site.js"></script>`,
    `</body>`,
    `</html>`,
    ``,
  ].filter(l => typeof l === 'string').join('\n');
}

/* ---------------- shared sections ---------------- */

function contactSection(c) {
  const email = str(c.email), phone = str(c.phone), ig = str(c.instagram).replace(/^@/, '');
  if (!EMAIL_RE.test(email)) throw new Error('Neplatný e-mail');
  if (ig && !IG_RE.test(ig)) throw new Error('Neplatný Instagram účet');
  const tel = phone.replace(/[^\d+]/g, '');
  const out = [
    `<!-- ================= CONTACT ================= -->`,
    `<section class="contact" id="kontakt" data-bg="#89d957" data-fg="#0d141a">`,
    `  <span class="fb f1" aria-hidden="true"></span><span class="fb f2" aria-hidden="true"></span>`,
    `  <div class="wrap">`,
  ];
  if (has(c.script)) out.push(`    <span class="script rv">${bi(c.script)}</span>`);
  out.push(`    <h2 class="rv" style="--d:.08s">${bi(has(c.heading) ? c.heading : { cs: 'Ozvěte se mi', en: 'Get in touch' })}</h2>`);
  out.push(...indent(paras([c.lead || {}], () => .14), 4));
  out.push(`    <a class="mail rv" style="--d:.2s" href="mailto:${esc(email)}">${esc(email)}<span class="copied">${T('zkopírováno', 'copied')}</span></a>`,
    `    <div class="row rv" style="--d:.26s">`);
  if (tel) out.push(`      <a href="tel:${esc(tel)}">${PHONE_SVG}${esc(phone)}</a>`);
  if (ig) out.push(`      <a href="https://www.instagram.com/${esc(ig)}/" target="_blank" rel="noopener">${IG_SVG}@${esc(ig)}</a>`);
  out.push(`    </div>`, `  </div>`, `</section>`);
  return out;
}

function workCard(w, i) {
  const cat = CATEGORIES[w.category];
  const meta = [has(w.kicker) ? bi(w.kicker) : T(cat.cs, cat.en), str(w.year) && esc(w.year)].filter(Boolean).join(' · ');
  return [
    `<a class="work rv"${delay((i % 3) * .08)} href="${workUrl(w)}">`,
    `  <div class="ph">${img(w.cover, '(max-width: 600px) 92vw, (max-width: 900px) 46vw, 30vw', str(w.cover.alt) || w.title, { small: true })}<span class="go">${ARROW}</span></div>`,
    `  <h3>${esc(w.title)}</h3>`,
    `  <span class="meta">${meta}</span>`,
    `</a>`,
  ];
}

function exhItem(w, i) {
  return [
    `<li class="rv"${delay(Math.min(i, 4) * .05)}>`,
    `  <a href="${workUrl(w)}">`,
    `    <span class="when">${has(w.date) ? bi(w.date) : esc(str(w.year))}</span>`,
    `    <div>`,
    `      <h3>${esc(w.title)}</h3>`,
    has(w.place) && `      <span class="where">${bi(w.place)}</span>`,
    has(w.kicker) && `      <span class="kind">${bi(w.kicker)}</span>`,
    `    </div>`,
    `    <span class="th">${img(w.cover, '150px', str(w.cover.alt) || w.title, { small: true })}</span>`,
    `  </a>`,
    `</li>`,
  ].filter(l => typeof l === 'string');
}

function aboutPhoto(a, sizes) {
  const p = a.portrait;
  if (p) checkImage(p, 'portrét');
  return [
    `<div class="photo">`,
    p && `  <div class="rv-img">${img(p, sizes, str(p.alt) || 'Kamila Vil')}</div>`,
    `  <div class="sticker" aria-hidden="true">`,
    `    <svg viewBox="0 0 128 128"><defs><path id="circ" d="M64 64 m-46 0 a46 46 0 1 1 92 0 a46 46 0 1 1 -92 0"/></defs>`,
    `      <text><textPath href="#circ">sklo · glass · design · umprum · </textPath></text>`,
    `      <path d="M64 46c10 0 18 6 18 18s-8 18-18 18-18-7-18-18 8-18 18-18z" fill="#fff"/>`,
    `    </svg>`,
    `  </div>`,
    `</div>`,
  ].filter(l => typeof l === 'string');
}

function quoteHtml(a) {
  if (!has(a.quote)) return [];
  const q = pair(a.quote);
  const out = [`<p class="quote" data-words>`];
  out.push(`  <span lang="cs">${esc(q.cs || q.en)}</span>`, `  <span lang="en">${esc(q.en || q.cs)}</span>`);
  if (has(a.quoteNote)) out.push(`  <small>${bi(a.quoteNote)}</small>`);
  out.push(`</p>`);
  return out;
}

function pills(items, cls, fmt, d) {
  items = (items || []).filter(has);
  return items.length ? [`<ul class="${cls} rv"${delay(d)}>`, ...items.map(x => `  <li>${fmt(x)}</li>`), `</ul>`] : [];
}

/* ---------------- home ---------------- */

function homePage(content) {
  const site = content.site || {}, h = site.hero || {}, a = site.about || {};
  const works = content.works || [];
  const featured = works.filter(w => !isExh(w) && w.featured !== false);
  const exhibitions = works.filter(isExh);
  const t = pair(h.tagline);
  const blobs = (h.blobs || []).slice(0, 4);
  const DEPTH = ['0.6', '-0.5', '0.4', '-0.8'];
  blobs.forEach(b => checkImage(b, 'fotka v úvodu'));
  const firstPara = (a.paragraphs || []).filter(has).slice(0, 1);

  const body = [
    `<!-- ================= HERO ================= -->`,
    `<section class="hero" id="home" data-bg="#89d957" data-fg="#0d141a">`,
    ...blobs.map((b, i) => `  <div class="blob b${i + 1}" data-depth="${DEPTH[i]}"><img src="${esc(`/${b.img}-480.${b.ext}`)}"${b.lqip ? ` style="background-image:url(${b.lqip})"` : ''} alt=""${i < 2 ? ' fetchpriority="high"' : ''}></div>`),
    `  <div>`,
    `    <h1 aria-label="Kamila Vil" class="split">Kamila Vil</h1>`,
    `    <div class="script">${bi(h.script)}</div>`,
    `    <p class="tag" data-type-cs="${esc(t.cs)}" data-type-en="${esc(t.en || t.cs)}"><span class="tx"></span><span class="caret"></span></p>`,
    `  </div>`,
    `  <a class="scroll-cue" href="#autorka">${T('Posunout', 'Scroll')}</a>`,
    `</section>`,
    ``,
    `<!-- ================= ABOUT (teaser) ================= -->`,
    `<section class="about teaser" id="autorka" data-bg="#fbfbf6" data-fg="#0d141a">`,
    `  <div class="wrap grid">`,
    ...indent(aboutPhoto(a, '(max-width: 900px) 90vw, 40vw'), 4),
    `    <div>`,
    `      <div class="eyebrow rv">${T('Autorka', 'About')}</div>`,
    `      <h2 class="h2 rv" style="--d:.08s">Kamila Vil</h2>`,
    ...indent(paras(firstPara, () => .16), 6),
    ...indent(pills(a.awards, 'awards', rich, .22), 6),
    `      <a class="more rv" style="--d:.28s" href="/o-mne/">${T('Více o mně', 'More about me')} ${ARROW}</a>`,
    `    </div>`,
    `  </div>`,
    ...indent(quoteHtml(a), 2),
    `</section>`,
  ];

  if (featured.length) body.push(
    ``,
    `<!-- ================= SELECTED WORK ================= -->`,
    `<section class="home-works" id="prace" data-bg="#fbfbf6" data-fg="#0d141a">`,
    `  <div class="wrap">`,
    `    <div class="block-head">`,
    `      <div>`,
    `        <div class="eyebrow rv">${T('Práce', 'Work')}</div>`,
    `        <h2 class="h2 rv" style="--d:.08s">${T('Vybrané práce', 'Selected work')}</h2>`,
    `      </div>`,
    `      <a class="more rv" href="/prace/">${T('Všechny práce', 'All work')} ${ARROW}</a>`,
    `    </div>`,
    `    <div class="works${featured.length === 4 ? ' n4' : ''}">`,
    ...indent(featured.flatMap(workCard), 6),
    `    </div>`,
    `  </div>`,
    `</section>`);

  if (exhibitions.length) body.push(
    ``,
    `<!-- ================= EXHIBITIONS ================= -->`,
    `<section class="home-works" id="vystavy" data-bg="#fbfbf6" data-fg="#0d141a">`,
    `  <div class="wrap">`,
    `    <div class="block-head">`,
    `      <div>`,
    `        <div class="eyebrow rv">${T('Výstavy', 'Exhibitions')}</div>`,
    `        <h2 class="h2 rv" style="--d:.08s">${T('Výstavy', 'Exhibitions')}</h2>`,
    `      </div>`,
    `      <a class="more rv" href="/prace/#vystavy">${T('Všechny výstavy', 'All exhibitions')} ${ARROW}</a>`,
    `    </div>`,
    `    <ul class="exh">`,
    ...indent(exhibitions.slice(0, 3).flatMap(exhItem), 6),
    `    </ul>`,
    `  </div>`,
    `</section>`);

  return page(content, {
    url: '/', home: true, current: '',
    title: 'Kamila Vil – sklo a autorský design',
    description: 'Kamila Vil – sklářská výtvarnice a designérka. Art design, fine art a výstavy: ' + works.filter(w => !isExh(w)).map(w => w.title).join(', ') + '.',
    body,
  });
}

/* ---------------- work listing ---------------- */

function worksPage(content) {
  const works = content.works || [];
  const by = k => works.filter(w => w.category === k);
  const intro = content.site?.works?.intro || {};
  const panels = Object.entries(CATEGORIES).map(([k, cat]) => {
    const list = by(k);
    const blurb = has(intro[k]) ? [`  <p class="panel-intro">${bi(intro[k])}</p>`] : [];
    const inner = !list.length
      ? [`  <p class="empty">${T('Připravujeme…', 'Coming soon…')}</p>`]
      : k === 'exhibition'
        ? [`  <ul class="exh">`, ...indent(list.flatMap(exhItem), 4), `  </ul>`]
        : [`  <div class="works">`, ...indent(list.flatMap(workCard), 4), `  </div>`];
    return [`<div data-panel="${cat.tab}" role="tabpanel" aria-label="${esc(cat.cs)}">`, ...blurb, ...inner, `</div>`];
  });
  const body = [
    `<!-- ================= WORK ================= -->`,
    `<section class="page" id="prace" data-bg="#fbfbf6" data-fg="#0d141a">`,
    `  <div class="page-head" style="padding-left:0;padding-right:0">`,
    `    <div class="wrap">`,
    `      <div class="eyebrow rv">Kamila Vil</div>`,
    `      <h1 class="rv" style="--d:.06s">${T('Práce', 'Work')}</h1>`,
    `      <div class="tabs rv" style="--d:.14s" role="tablist">`,
    ...Object.entries(CATEGORIES).map(([k, cat]) => `        <button type="button" role="tab" data-tab="${cat.tab}" aria-selected="false">${T(cat.cs, cat.en)}<small>${by(k).length}</small></button>`),
    `      </div>`,
    `    </div>`,
    `  </div>`,
    `  <div class="wrap">`,
    ...indent(panels.flat(), 4),
    `  </div>`,
    `</section>`,
  ];
  return page(content, {
    url: '/prace/', current: 'prace',
    title: 'Práce – Kamila Vil',
    description: 'Art design, fine art a výstavy sklářské výtvarnice Kamily Vil.',
    body,
  });
}

/* ---------------- work detail ---------------- */

const STATUS = {
  order: { cs: 'na objednávku', en: 'to order' },
  sold: { cs: 'prodáno', en: 'sold' },
};
function price(p) {
  if (p.status === 'sale' && str(p.price)) return ` <span class="price">${esc(p.price)}</span>`;
  if (STATUS[p.status]) return ` <span class="price ask">${bi(STATUS[p.status])}</span>`;
  return '';
}
const SIZES = {
  three: '(max-width: 600px) 92vw, (max-width: 900px) 46vw, 30vw',
  two: '(max-width: 600px) 92vw, (max-width: 900px) 46vw, 45vw',
};

function pieceHtml(p, i, w) {
  checkPiece(p);
  const name = pair(p.name);
  const cap = name.cs === w.title ? w.title : `${name.cs} · ${w.title}`;
  const out = [
    `<figure class="piece rv"${delay((i % 3) * .1)} data-full="${full(p)}" data-cap="${esc(cap)}">`,
    `  <div class="ph">${img(p, w.layout === 'three' ? SIZES.three : SIZES.two, str(p.alt) || `${name.cs} – ${w.title}`)}<span class="zoom" aria-hidden="true">＋</span></div>`,
    `  <figcaption>`,
    `    <h3>${bi(name)}${price(p)}</h3>`,
  ];
  const specs = (p.specs || []).filter(s => has(s.k) && has(s.v));
  if (specs.length) {
    out.push(`    <dl>`);
    specs.forEach(s => out.push(`      <dt>${bi(s.k)}</dt><dd>${bi(s.v)}</dd>`));
    out.push(`    </dl>`);
  }
  if (has(p.note)) out.push(`    <p class="note">${bi(p.note)}</p>`);
  out.push(`  </figcaption>`, `</figure>`);
  return out;
}

const TECH_SUMMARY = `<summary>${T('Technické informace', 'Technical details')}<span class="pl" aria-hidden="true"></span></summary>`;
const MOSAIC_DELAY = [0, .1, .2, .15];

function workPage(content, w, next) {
  checkWork(w);
  const cat = CATEGORIES[w.category];
  const pieces = w.pieces || [];
  const tech = (w.tech || []).filter(r => has(r.k) && has(r.v)).map(r => `<div><b>${bi(r.k)}</b>${biSpan(r.v)}</div>`);
  const ps = (w.paragraphs || []).filter(has);
  const facts = [
    has(w.date) && `<span><b>${T('Termín', 'Dates')}</b>${bi(w.date)}</span>`,
    has(w.place) && `<span><b>${T('Místo', 'Venue')}</b>${bi(w.place)}</span>`,
    !has(w.date) && str(w.year) && `<span><b>${T('Rok', 'Year')}</b>${esc(w.year)}</span>`,
  ].filter(Boolean);
  const story = [];
  if (facts.length) story.push(`<div class="facts rv">${facts.join('')}</div>`);
  story.push(...paras(ps, j => (j ? .02 + j * .06 : 0)));
  if (has(w.badge)) story.push(`<span class="badge rv" style="--d:${sec(.02 + ps.length * .06)}">${bi(w.badge)}</span>`);
  const isPair = w.layout === 'pair';
  const kicker = has(w.kicker) ? bi(w.kicker) : '';

  const body = [
    `<!-- ================= ${esc(w.title.toUpperCase()).replace(/-{2,}/g, '-')} ================= -->`,
    `<section class="chapter" id="${w.id}" data-bg="${w.bg}" data-fg="${w.fg}">`,
    `  <div class="cover">`,
    `    <div class="bgimg" data-parallax>${img(w.cover, '100vw', str(w.cover.alt) || w.title, { eager: true })}</div>`,
    `    <div class="t">`,
    `      <a class="back" href="/prace/#${cat.tab}">${BACK}${T(cat.cs, cat.en)}</a>`,
    `      <span class="num">${[kicker, str(w.year) && esc(w.year)].filter(Boolean).join(' · ') || T(cat.cs, cat.en)}</span>`,
    `      <h1 class="split">${esc(w.title)}</h1>`,
    has(w.subtitle) && `      <span class="script">${bi(w.subtitle)}</span>`,
    `    </div>`,
    `  </div>`,
    `  <div class="story${w.side ? '' : ' solo'}">`,
    `    <div class="text">`,
    ...indent(story, 6),
    `    </div>`,
    w.side && `    <div class="side"><div class="rv-img" data-full="${full(w.side)}" data-cap="${esc(w.title)}">${img(w.side, '(max-width: 900px) 92vw, 45vw', str(w.side.alt) || w.title)}</div></div>`,
    `  </div>`,
  ];
  if (pieces.length || (isPair && tech.length)) {
    body.push(`  <div class="pieces${w.layout === 'three' ? '' : ' two'}${isPair ? ' pair' : ''}">`,
      ...indent(pieces.flatMap((p, j) => pieceHtml(p, j, w)), 4));
    if (isPair && tech.length) body.push(
      `    <div class="tech rv" style="--d:.1s; padding:0">`,
      `      <details open>`,
      `        ${TECH_SUMMARY}`,
      `        <div class="body" style="grid-template-columns:1fr">`,
      ...indent(tech, 10),
      `        </div>`,
      `      </details>`,
      `    </div>`);
    body.push(`  </div>`);
  }
  const gallery = w.gallery || [];
  if (gallery.length) body.push(`  <div class="mosaic">`,
    ...gallery.map((g, j) => `    <div class="rv-img${j % 2 ? '' : ' tall'}"${delay(MOSAIC_DELAY[j % 4])} data-full="${full(g)}" data-cap="${esc(str(g.cap) || w.title)}">${img(g, '(max-width: 900px) 50vw, 33vw', str(g.alt) || w.title)}</div>`),
    `  </div>`);
  if (!isPair && tech.length) body.push(
    `  <div class="tech">`,
    `    <details class="rv">`,
    `      ${TECH_SUMMARY}`,
    `      <div class="body">`,
    ...indent(tech, 8),
    `      </div>`,
    `    </details>`,
    `  </div>`);
  else body.push(`  <div style="height:clamp(90px,12vw,160px)"></div>`);
  if (next && next !== w) body.push(
    `  <a class="next-work" href="${workUrl(next)}">`,
    `    ${img(next.cover, '100vw', str(next.cover.alt) || next.title)}`,
    `    <span class="t"><small>${isExh(next) ? T('Další výstava', 'Next exhibition') : T('Další práce', 'Next work')}</small><strong>${esc(next.title)}</strong></span>`,
    `  </a>`);
  body.push(`</section>`);

  const desc = pair(ps[0] || {}).cs || `${w.title} – ${cat.cs}, Kamila Vil`;
  return page(content, {
    url: workUrl(w), current: 'prace', preload: w.cover,
    title: `${w.title} – Kamila Vil`,
    description: desc.length > 160 ? desc.slice(0, 157).replace(/\s+\S*$/, '') + '…' : desc,
    body: body.filter(l => typeof l === 'string'),
  });
}

/* ---------------- about + CV ---------------- */

function aboutPage(content) {
  const site = content.site || {}, a = site.about || {}, proc = site.process || {};
  const works = content.works || [];
  const photos = (proc.photos || []).slice(0, 2);
  photos.forEach(p => checkImage(p, 'fotka ve sklárně'));

  const cv = (site.cv || []).map(s => ({ title: s.title, items: (s.items || []).filter(it => has(it.text)).map(it => ({ y: str(it.year), html: rich(it.text) })) }));
  const awards = (a.awards || []).filter(has);
  if (awards.length) cv.push({ title: { cs: 'Ocenění', en: 'Awards' }, items: awards.map(x => ({ y: '', html: rich(x) })) });
  const exh = works.filter(isExh);
  if (exh.length) cv.push({
    title: { cs: 'Výstavy', en: 'Exhibitions' },
    items: exh.map(w => ({ y: str(w.year), html: `<a href="${workUrl(w)}"><b>${esc(w.title)}</b></a>${has(w.place) ? `, ${bi(w.place)}` : ''}` })),
  });

  const body = [
    `<!-- ================= ABOUT ================= -->`,
    `<section class="about" id="autorka" data-bg="#fbfbf6" data-fg="#0d141a" style="padding-top:clamp(120px,14vw,180px)">`,
    `  <div class="wrap grid">`,
    ...indent(aboutPhoto(a, '(max-width: 900px) 90vw, 40vw'), 4),
    `    <div>`,
    `      <div class="eyebrow rv">${T('O mně', 'About')}</div>`,
    `      <h1 class="h2 rv" style="--d:.08s">Kamila Vil</h1>`,
    ...indent(paras(a.paragraphs || [], i => .16 + i * .06, { fmt: fmtRich }), 6),
    `    </div>`,
    `  </div>`,
    ...indent(quoteHtml(a), 2),
    `</section>`,
    ``,
    `<!-- ================= PROCESS ================= -->`,
    `<section class="process" id="proces" data-bg="#fbfbf6" data-fg="#0d141a">`,
    `  <div class="wrap grid">`,
    `    <div class="pics">`,
    ...photos.map((p, i) => `      <div class="rv-img p${i + 1}"${i ? ' style="--d:.2s"' : ''} data-full="${full(p)}" data-cap="${esc(str(p.cap) || 'Kamila Vil')}">${img(p, i ? '(max-width: 900px) 46vw, 24vw' : '(max-width: 900px) 64vw, 32vw', str(p.alt) || 'Kamila Vil')}</div>`),
    `    </div>`,
    `    <div>`,
    `      <div class="eyebrow rv">${T('Proces', 'Process')}</div>`,
    `      <h2 class="h2 rv" style="--d:.08s">${T('Ve sklárně', 'In the studio')}</h2>`,
    ...indent(paras(proc.paragraphs || [], i => .16 + i * .06), 6),
    ...indent(pills(proc.chips, 'chips', bi, .16 + (proc.paragraphs || []).filter(has).length * .06), 6),
    `    </div>`,
    `  </div>`,
    `</section>`,
  ];
  if (cv.some(s => s.items.length)) body.push(
    ``,
    `<!-- ================= CV ================= -->`,
    `<section class="cv-wrap" id="cv" data-bg="#fbfbf6" data-fg="#0d141a">`,
    `  <div class="wrap">`,
    `    <div class="eyebrow rv">CV</div>`,
    `    <h2 class="h2 rv" style="--d:.08s">${T('Životopis', 'Curriculum vitae')}</h2>`,
    `    <div class="cv">`,
    ...cv.filter(s => s.items.length).flatMap(s => [
      `      <section class="rv">`,
      `        <h2>${bi(s.title)}</h2>`,
      `        <ul>`,
      ...s.items.map(it => s.items.some(x => x.y) ? `          <li><span class="y">${esc(it.y)}</span><span>${it.html}</span></li>` : `          <li class="ny"><span>${it.html}</span></li>`),
      `        </ul>`,
      `      </section>`,
    ]),
    `    </div>`,
    `  </div>`,
    `</section>`);

  return page(content, {
    url: '/o-mne/', current: 'o-mne',
    title: 'O mně – Kamila Vil',
    description: pair((a.paragraphs || [])[0] || {}).cs || 'Kamila Vil – sklářská výtvarnice a designérka.',
    body,
  });
}

/* ---------------- press ---------------- */

function pressPage(content) {
  const site = content.site || {}, pr = site.press || {}, a = site.about || {}, c = content.contact || {};
  const drive = str(pr.drive);
  if (drive && !URL_RE.test(drive)) throw new Error('Odkaz na press materiály musí začínat https://');
  const ps = (pr.paragraphs || []).filter(has);
  const email = str(c.email), phone = str(c.phone), tel = phone.replace(/[^\d+]/g, '');
  const body = [
    `<!-- ================= PRESS ================= -->`,
    `<section class="page" id="press" data-bg="#fbfbf6" data-fg="#0d141a">`,
    `  <div class="page-head" style="padding-left:0;padding-right:0">`,
    `    <div class="wrap">`,
    `      <div class="eyebrow rv">${T('Pro média', 'For the media')}</div>`,
    `      <h1 class="rv" style="--d:.06s">Press</h1>`,
    ps[0] && `      <p class="lead rv" style="--d:.12s">${bi(ps[0])}</p>`,
    `    </div>`,
    `  </div>`,
    `  <div class="wrap press-grid">`,
    `    <div>`,
    drive
      ? `      <a class="drive rv" href="${esc(drive)}" target="_blank" rel="noopener"><span class="ic">${FOLDER_SVG}</span><span class="tx"><strong>${T('Press kit ke stažení', 'Download the press kit')}</strong><span class="sub">${T('Tiskové zprávy a fotografie · Google Disk', 'Press releases and photos · Google Drive')}</span></span><span class="arr">${ARROW}</span></a>`
      : `      <div class="drive off rv"><span class="ic">${FOLDER_SVG}</span><span class="tx"><strong>${T('Press kit připravujeme', 'Press kit coming soon')}</strong><span class="sub">${T('Mezitím mi napište, materiály ráda pošlu.', 'In the meantime write to me, I am happy to send materials.')}</span></span></div>`,
    ...indent(paras(ps.slice(1), i => .08 + i * .06, { lead: false }), 6),
    `      <div class="press-contact rv">`,
    EMAIL_RE.test(email) && `        <a class="more solid" href="mailto:${esc(email)}">${MAIL_SVG}${esc(email)}</a>`,
    tel && `        <a class="more" href="tel:${esc(tel)}">${PHONE_SVG}${esc(phone)}</a>`,
    `      </div>`,
    `    </div>`,
    `    <div class="bio rv" style="--d:.1s" id="bio">`,
    `      <h2>${T('Krátké bio', 'Short bio')}<button class="copy" type="button" data-copy="#bio"><span class="def-t">${T('Kopírovat', 'Copy')}</span><span class="ok-t">${T('Zkopírováno', 'Copied')}</span></button></h2>`,
    ...indent(paras(a.paragraphs || [], () => 0, { lead: false, fmt: s => esc(s).replace(/\*\*(.+?)\*\*/g, '$1') }).map(l => l.replace(' class="rv"', '')), 6),
    `    </div>`,
    `  </div>`,
    `</section>`,
  ].filter(l => typeof l === 'string');
  return page(content, {
    url: '/press/', current: 'press',
    title: 'Press – Kamila Vil',
    description: 'Press kit Kamily Vil: tiskové zprávy, fotografie ve vysokém rozlišení a krátké bio ke stažení.',
    body,
  });
}

/* ---------------- whole site ---------------- */

function sitemap(paths, date) {
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...paths.map(p => `  <url><loc>${SITE}${p}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`),
    `</urlset>`,
    ``,
  ].join('\n');
}

// order used for "next work" links: within a category, wrapping around
function nextIn(works, w) {
  const same = works.filter(x => x.category === w.category);
  return same[(same.indexOf(w) + 1) % same.length];
}

// Every generated file as { path: text }. `date` (YYYY-MM-DD) goes to the sitemap.
export function buildSite(content, { date = '' } = {}) {
  const works = content.works || [];
  const ids = new Set();
  for (const w of works) {
    if (ids.has(w.id)) throw new Error(`Dvě práce mají stejné id: ${w.id}`);
    ids.add(w.id);
  }
  const files = {
    'index.html': homePage(content),
    'prace/index.html': worksPage(content),
    'o-mne/index.html': aboutPage(content),
    'press/index.html': pressPage(content),
  };
  for (const w of works) files[workPath(w)] = workPage(content, w, nextIn(works, w));
  files['sitemap.xml'] = sitemap(['/', '/prace/', ...works.map(workUrl), '/o-mne/', '/press/'], date);
  return files;
}

// every image path the pages reference, used to clean up removed photos
export const usedImages = files => new Set(Object.values(files).flatMap(h => h.match(/img\/[a-z0-9-]+-(480|960|1440)\.(webp|jpg)/g) || []));

// a fresh id for a new work, unique among the others
export function workId(title, taken) {
  const clean = str(title).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30).replace(/^([^a-z])/, 'p-$1') || 'prace';
  let id = clean, n = 2;
  while (taken.includes(id)) id = `${clean}-${n++}`;
  return id;
}
