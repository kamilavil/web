// Renders the editable parts of index.html from content.json.
// index.html keeps its hand-made layout; only the regions between
// <!-- cms:KEY --> and <!-- /cms:KEY --> markers are regenerated.
// Every value is HTML-escaped and every path is whitelisted, so content
// can never inject markup or scripts into the public page.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

const str = v => (typeof v === 'string' ? v.trim() : '');
const pair = o => ({ cs: str(o?.cs), en: str(o?.en) });
const has = o => !!(str(o?.cs) || str(o?.en));

// bilingual text: one plain text when both languages match, otherwise a pair of lang spans
export const bi = o => {
  const { cs, en } = pair(o);
  if (!en || cs === en) return esc(cs);
  if (!cs) return esc(en);
  return `<span lang="cs">${esc(cs)}</span><span lang="en">${esc(en)}</span>`;
};
// same, but always a single element so CSS that targets a child span keeps working
const biSpan = o => (/^<span lang/.test(bi(o)) ? bi(o) : `<span>${bi(o)}</span>`);

const IMG_RE = /^img\/[a-z0-9][a-z0-9-]*$/;
const EXT_RE = /^(webp|jpg)$/;
const LQIP_RE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i;
const POS_RE = /^\d{1,3}% \d{1,3}%$/;
const IG_RE = /^[A-Za-z0-9._]{1,30}$/;

export function checkPiece(p) {
  if (!IMG_RE.test(p.img || '')) throw new Error(`Neplatná cesta k fotce: ${p.img}`);
  if (!EXT_RE.test(p.ext || '')) throw new Error(`Neplatný formát fotky: ${p.ext}`);
  if (p.lqip && !LQIP_RE.test(p.lqip)) throw new Error('Neplatný náhled fotky');
  if (!str(p.name?.cs)) throw new Error('Každý kus musí mít název');
}

const delay = (i, step, base = 0) => {
  const d = Math.round((base + i * step) * 100) / 100;
  return d ? ` style="--d:${String(d).replace(/^0/, '')}s"` : '';
};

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

function pieceHtml(p, i, col, ind) {
  checkPiece(p);
  const src = w => `${p.img}-${w}.${p.ext}`;
  const name = pair(p.name);
  const cap = name.cs === col.title ? col.title : `${name.cs} · ${col.title}`;
  const alt = str(p.alt) || `${name.cs} – ${col.title}`;
  const st = [p.lqip && `background-image:url(${p.lqip})`, POS_RE.test(p.pos || '') && p.pos !== '50% 50%' && `object-position:${p.pos}`].filter(Boolean);
  const lqip = st.length ? ` style="${st.join(';')}"` : '';
  const out = [
    `<figure class="piece rv"${delay(i % 3, .1)} data-full="${esc(src(1440))}" data-cap="${esc(cap)}">`,
    `  <div class="ph"><img src="${esc(src(960))}" srcset="${esc(src(480))} 480w, ${esc(src(960))} 960w, ${esc(src(1440))} 1440w" sizes="${SIZES[col.layout] || SIZES.three}"${lqip} alt="${esc(alt)}" loading="lazy"><span class="zoom" aria-hidden="true">＋</span></div>`,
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
  return out.map(l => ind + l);
}

function storyHtml(col, ind) {
  const out = [];
  const paras = (col.paragraphs || []).filter(has);
  const steps = [0, .08, .14, .2, .26, .32, .38];
  paras.forEach((t, i) => {
    const d = steps[Math.min(i, steps.length - 1)];
    out.push(`<p class="${i ? '' : 'lead '}rv"${d ? ` style="--d:${String(d).replace(/^0/, '')}s"` : ''}>`);
    const { cs, en } = pair(t);
    if (!en || cs === en) out.push(`  ${esc(cs || en)}`);
    else out.push(`  <span lang="cs">${esc(cs)}</span>`, `  <span lang="en">${esc(en)}</span>`);
    out.push(`</p>`);
  });
  if (has(col.badge)) {
    const d = steps[Math.min(paras.length, steps.length - 1)];
    out.push(`<span class="badge rv" style="--d:${String(d).replace(/^0/, '')}s">${bi(col.badge)}</span>`);
  }
  return out.map(l => ind + l);
}

const techHtml = (col, ind) =>
  (col.tech || []).filter(r => has(r.k) && has(r.v)).map(r => `${ind}<div><b>${bi(r.k)}</b>${biSpan(r.v)}</div>`);

const subHtml = (col, ind) => [`${ind}<span class="script">${bi(col.subtitle)}</span>`];

const PHONE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>';
const IG_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/></svg>';

function contactHtml(c, ind) {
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
  return out.map(l => ind + l);
}

function regions(content) {
  const r = {};
  for (const col of content.collections) {
    r[`${col.id}/sub`] = ind => subHtml(col, ind);
    r[`${col.id}/story`] = ind => storyHtml(col, ind);
    r[`${col.id}/tech`] = ind => techHtml(col, ind);
    r[`${col.id}/pieces`] = ind => (col.pieces || []).flatMap((p, i) => pieceHtml(p, i, col, ind));
  }
  r.contact = ind => contactHtml(content.contact || {}, ind);
  return r;
}

// Replaces every marked region; throws if a region is missing so a broken
// template can never be published.
export function render(html, content) {
  const gens = regions(content);
  for (const [key, gen] of Object.entries(gens)) {
    const k = key.replace(/[/-]/g, m => '\\' + m);
    const re = new RegExp(`(\\n([ \\t]*)<!-- cms:${k} -->\\n)[\\s\\S]*?(\\n[ \\t]*<!-- /cms:${k} -->)`);
    if (!re.test(html)) throw new Error(`V šabloně chybí oblast ${key}`);
    html = html.replace(re, (_, open, ind, close) => open + gen(ind).join('\n') + close);
  }
  return html;
}

// every image path the page references, used to clean up removed photos
export const usedImages = html => new Set(html.match(/img\/[a-z0-9-]+-(480|960|1440)\.(webp|jpg)/g) || []);
