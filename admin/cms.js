// Renders the editable parts of index.html from content.json.
// index.html keeps its hand-made layout; only the regions between
// <!-- cms:KEY --> and <!-- /cms:KEY --> markers are regenerated.
// Every value is HTML-escaped and every path, colour and id is whitelisted,
// so content can never inject markup or scripts into the public page.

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

const IMG_RE = /^img\/[a-z0-9][a-z0-9-]*$/;
const EXT_RE = /^(webp|jpg)$/;
const LQIP_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i;
const POS_RE = /^\d{1,3}% \d{1,3}%$/;
const IG_RE = /^[A-Za-z0-9._]{1,30}$/;
const ID_RE = /^[a-z][a-z0-9-]{0,40}$/;
const HEX_RE = /^#[0-9a-f]{6}$/i;
export const RESERVED_IDS = ['home', 'autorka', 'proces', 'kontakt'];
const LAYOUTS = ['three', 'two', 'pair'];

export function checkImage(im, what = 'fotka') {
  if (!im || !IMG_RE.test(im.img || '')) throw new Error(`Chybí ${what}`);
  if (!EXT_RE.test(im.ext || '')) throw new Error(`Neplatný formát: ${what}`);
  if (im.lqip && !LQIP_RE.test(im.lqip)) throw new Error(`Neplatný náhled: ${what}`);
}
export function checkPiece(p) {
  checkImage(p, 'fotka kusu');
  if (!str(p.name?.cs)) throw new Error('Každý kus musí mít název');
}
export function checkCollection(col) {
  if (!str(col.title)) throw new Error('Každá kolekce musí mít název');
  if (!ID_RE.test(col.id || '') || RESERVED_IDS.includes(col.id)) throw new Error(`Neplatné id kolekce: ${col.id}`);
  if (!HEX_RE.test(col.bg || '') || !HEX_RE.test(col.fg || '')) throw new Error(`${col.title}: neplatná barva`);
  if (!LAYOUTS.includes(col.layout)) throw new Error(`${col.title}: neplatné rozložení`);
  checkImage(col.cover, `úvodní fotka kolekce ${col.title}`);
  if (col.side) checkImage(col.side, `fotka vedle textu (${col.title})`);
  (col.gallery || []).forEach(g => checkImage(g, `fotka galerie (${col.title})`));
}

const sec = d => String(Math.round(d * 100) / 100).replace(/^0/, '') + 's';
const delay = d => (d ? ` style="--d:${sec(d)}"` : '');

// <img> with responsive sources and the blurred placeholder
function img(im, sizes, alt) {
  const src = w => esc(`${im.img}-${w}.${im.ext}`);
  const st = [im.lqip && `background-image:url(${im.lqip})`, POS_RE.test(im.pos || '') && im.pos !== '50% 50%' && `object-position:${im.pos}`].filter(Boolean);
  return `<img src="${src(960)}" srcset="${src(480)} 480w, ${src(960)} 960w, ${src(1440)} 1440w" sizes="${sizes}"${st.length ? ` style="${st.join(';')}"` : ''} alt="${esc(alt)}" loading="lazy">`;
}
const full = im => esc(`${im.img}-1440.${im.ext}`);
const num = i => String(i).padStart(2, '0');

// paragraphs: the first one is the lead, d(i) gives each reveal delay
function paras(list, d) {
  const out = [];
  list.filter(has).forEach((t, i) => {
    out.push(`<p class="${i ? '' : 'lead '}rv"${delay(d(i))}>`);
    const { cs, en } = pair(t);
    if (!en || cs === en) out.push(`  ${esc(cs || en)}`);
    else out.push(`  <span lang="cs">${esc(cs)}</span>`, `  <span lang="en">${esc(en)}</span>`);
    out.push(`</p>`);
  });
  return out;
}
const indent = (lines, n) => lines.map(l => ' '.repeat(n) + l);

/* ---------------- collections ---------------- */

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

function pieceHtml(p, i, col) {
  checkPiece(p);
  const name = pair(p.name);
  const cap = name.cs === col.title ? col.title : `${name.cs} · ${col.title}`;
  const out = [
    `<figure class="piece rv"${delay((i % 3) * .1)} data-full="${full(p)}" data-cap="${esc(cap)}">`,
    `  <div class="ph">${img(p, col.layout === 'three' ? SIZES.three : SIZES.two, str(p.alt) || `${name.cs} – ${col.title}`)}<span class="zoom" aria-hidden="true">＋</span></div>`,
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

const TECH_SUMMARY = `<summary><span lang="cs">Technické informace</span><span lang="en">Technical details</span><span class="pl" aria-hidden="true"></span></summary>`;
const MOSAIC_DELAY = [0, .1, .2, .15];

function collectionHtml(col, i, total) {
  checkCollection(col);
  const n = num(i + 1);
  const pieces = col.pieces || [];
  const tech = (col.tech || []).filter(r => has(r.k) && has(r.v)).map(r => `<div><b>${bi(r.k)}</b>${biSpan(r.v)}</div>`);
  const ps = (col.paragraphs || []).filter(has);
  const story = paras(ps, j => (j ? .02 + j * .06 : 0));
  if (has(col.badge)) story.push(`<span class="badge rv" style="--d:${sec(.02 + ps.length * .06)}">${bi(col.badge)}</span>`);
  const isPair = col.layout === 'pair';

  const out = [
    `<!-- ================= ${n} ${col.title.toUpperCase().replace(/-{2,}/g, '-')} ================= -->`,
    `<section class="chapter" id="${col.id}" data-bg="${col.bg}" data-fg="${col.fg}">`,
    `  <div class="cover">`,
    `    <div class="bgimg" data-parallax>${img(col.cover, '100vw', str(col.cover.alt) || col.title)}</div>`,
    `    <div class="t">`,
    `      <span class="num">${n} / ${num(total)} · ${bi(has(col.kicker) ? col.kicker : { cs: 'Kolekce', en: 'Collection' })}</span>`,
    `      <h2 class="split">${esc(col.title)}</h2>`,
    has(col.subtitle) && `      <span class="script">${bi(col.subtitle)}</span>`,
    `    </div>`,
    `  </div>`,
    `  <div class="story${col.side ? '' : ' solo'}">`,
    `    <div class="text">`,
    ...indent(story, 6),
    `    </div>`,
    col.side && `    <div class="side"><div class="rv-img" data-full="${full(col.side)}" data-cap="${esc(col.title)}">${img(col.side, '(max-width: 900px) 92vw, 45vw', str(col.side.alt) || col.title)}</div></div>`,
    `  </div>`,
  ];
  if (pieces.length || (isPair && tech.length)) {
    out.push(`  <div class="pieces${col.layout === 'three' ? '' : ' two'}${isPair ? ' pair' : ''}">`,
      ...indent(pieces.flatMap((p, j) => pieceHtml(p, j, col)), 4));
    if (isPair && tech.length) out.push(
      `    <div class="tech rv" style="--d:.1s; padding:0">`,
      `      <details open>`,
      `        ${TECH_SUMMARY}`,
      `        <div class="body" style="grid-template-columns:1fr">`,
      ...indent(tech, 10),
      `        </div>`,
      `      </details>`,
      `    </div>`);
    out.push(`  </div>`);
  }
  const gallery = col.gallery || [];
  if (gallery.length) out.push(`  <div class="mosaic">`,
    ...gallery.map((g, j) => `    <div class="rv-img${j % 2 ? '' : ' tall'}"${delay(MOSAIC_DELAY[j % 4])} data-full="${full(g)}" data-cap="${esc(str(g.cap) || col.title)}">${img(g, '(max-width: 900px) 50vw, 33vw', str(g.alt) || col.title)}</div>`),
    `  </div>`);
  if (!isPair && tech.length) out.push(
    `  <div class="tech">`,
    `    <details class="rv">`,
    `      ${TECH_SUMMARY}`,
    `      <div class="body">`,
    ...indent(tech, 8),
    `      </div>`,
    `    </details>`,
    `  </div>`);
  else out.push(`  <div style="height:clamp(90px,12vw,160px)"></div>`);
  out.push(`</section>`);
  return out.filter(l => typeof l === 'string');
}

/* ---------------- other sections ---------------- */

const PHONE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>';
const IG_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/></svg>';

function contactHtml(c) {
  const email = str(c.email), phone = str(c.phone), ig = str(c.instagram).replace(/^@/, '');
  if (!EMAIL_RE.test(email)) throw new Error('Neplatný e-mail');
  if (ig && !IG_RE.test(ig)) throw new Error('Neplatný Instagram účet');
  const tel = phone.replace(/[^\d+]/g, '');
  const out = [
    `<a class="mail rv" style="--d:.2s" href="mailto:${esc(email)}">${esc(email)}<span class="copied"><span lang="cs">zkopírováno</span><span lang="en">copied</span></span></a>`,
    `<div class="row rv" style="--d:.26s">`,
  ];
  if (tel) out.push(`  <a href="tel:${esc(tel)}">${PHONE_SVG}${esc(phone)}</a>`);
  if (ig) out.push(`  <a href="https://www.instagram.com/${esc(ig)}/" target="_blank" rel="noopener">${IG_SVG}@${esc(ig)}</a>`);
  out.push(`</div>`);
  return out;
}

function contactIntroHtml(c) {
  const out = [];
  if (has(c.script)) out.push(`<span class="script rv">${bi(c.script)}</span>`);
  out.push(`<h2 class="rv" style="--d:.08s">${bi(has(c.heading) ? c.heading : { cs: 'Ozvěte se mi', en: 'Get in touch' })}</h2>`);
  out.push(...paras([c.lead || {}], () => .14));
  return out;
}

function heroHtml(h) {
  const t = pair(h.tagline);
  return [
    `<div class="script">${bi(h.script)}</div>`,
    `<p class="tag" data-type-cs="${esc(t.cs)}" data-type-en="${esc(t.en || t.cs)}"><span class="tx"></span><span class="caret"></span></p>`,
  ];
}

// paragraphs followed by a list of pills (awards, techniques)
function textAndList(ps, items, cls, fmt) {
  ps = (ps || []).filter(has);
  items = (items || []).filter(has);
  const out = paras(ps, i => .16 + i * .06);
  if (items.length) out.push(`<ul class="${cls} rv"${delay(.16 + ps.length * .06)}>`, ...items.map(x => `  <li>${fmt(x)}</li>`), `</ul>`);
  return out;
}

function quoteHtml(a) {
  const q = pair(a.quote);
  const out = [`<p class="quote" data-words>`];
  if (!q.en || q.cs === q.en) out.push(`  <span lang="cs">${esc(q.cs || q.en)}</span>`, `  <span lang="en">${esc(q.cs || q.en)}</span>`);
  else out.push(`  <span lang="cs">${esc(q.cs)}</span>`, `  <span lang="en">${esc(q.en)}</span>`);
  if (has(a.quoteNote)) out.push(`  <small>${bi(a.quoteNote)}</small>`);
  out.push(`</p>`);
  return out;
}

/* ---------------- regions ---------------- */

function regions(content) {
  const cols = content.collections || [];
  const ids = new Set();
  for (const c of cols) {
    if (ids.has(c.id)) throw new Error(`Dvě kolekce mají stejné id: ${c.id}`);
    ids.add(c.id);
  }
  const site = content.site || {}, about = site.about || {}, proc = site.process || {};
  return {
    'nav/links': () => cols.map(c => `<a href="#${c.id}">${esc(c.title)}</a>`),
    'nav/sheet': () => cols.map((c, i) => `<a href="#${c.id}">${esc(c.title)}<small>${num(i + 1)}</small></a>`),
    'nav/dots': () => cols.map(c => `<a href="#${c.id}" data-label-cs="${esc(c.title)}" data-label-en="${esc(c.title)}"><span></span></a>`),
    hero: () => heroHtml(site.hero || {}),
    about: () => textAndList(about.paragraphs, about.awards, 'awards', rich),
    'about/quote': () => quoteHtml(about),
    collections: () => cols.flatMap((c, i) => [...(i ? [''] : []), ...collectionHtml(c, i, cols.length)]),
    process: () => textAndList(proc.paragraphs, proc.chips, 'chips', bi),
    'contact/intro': () => contactIntroHtml(content.contact || {}),
    contact: () => contactHtml(content.contact || {}),
  };
}

// Replaces every marked region; throws if a region is missing so a broken
// template can never be published.
export function render(html, content) {
  for (const [key, gen] of Object.entries(regions(content))) {
    const k = key.replace(/[/-]/g, m => '\\' + m);
    const re = new RegExp(`(\\n([ \\t]*)<!-- cms:${k} -->\\n)[\\s\\S]*?(\\n[ \\t]*<!-- /cms:${k} -->)`);
    if (!re.test(html)) throw new Error(`V šabloně chybí oblast ${key}`);
    const body = gen().map(l => (l ? l : null));
    html = html.replace(re, (_, open, ind, close) => open + body.map(l => (l == null ? '' : ind + l)).join('\n') + close);
  }
  return html;
}

// every image path the page references, used to clean up removed photos
export const usedImages = html => new Set(html.match(/img\/[a-z0-9-]+-(480|960|1440)\.(webp|jpg)/g) || []);

// a fresh id for a new collection, unique and not clashing with fixed sections
export function collectionId(title, taken) {
  const base = 'k-' + (str(title).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'kolekce');
  const clean = base.replace(/^k-([a-z])/, '$1');
  let id = clean, n = 2;
  while (taken.includes(id) || RESERVED_IDS.includes(id)) id = `${clean}-${n++}`;
  return id;
}
