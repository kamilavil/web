(() => {
  const doc = document.documentElement;
  const body = document.body;
  body.classList.remove('no-js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---- language ---- */
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const setLang = l => {
    doc.lang = l; store.set('kv-lang', l);
    typeTag();
  };
  $$('.lang button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));

  /* ---- split headings into letters ---- */
  $$('.split').forEach(h => {
    const text = h.textContent; h.setAttribute('aria-label', text); h.textContent = '';
    // letters are grouped per word so a line never breaks inside a word
    let i = 0;
    text.split(' ').forEach((word, wi) => {
      if (wi) { const sp = document.createElement('span'); sp.className = 'sp'; h.appendChild(sp); i++; }
      const wd = document.createElement('span'); wd.className = 'wd'; wd.setAttribute('aria-hidden', 'true');
      [...word].forEach(c => {
        const s = document.createElement('span'); s.className = 'ch'; s.textContent = c;
        s.style.setProperty('--i', i++); wd.appendChild(s);
      });
      h.appendChild(wd);
    });
  });

  /* ---- typewriter tagline ---- */
  let typeTimer;
  function typeTag() {
    const p = $('.hero .tag'); if (!p) return;
    const tx = $('.tx', p);
    const full = p.dataset['type' + (doc.lang === 'cs' ? 'Cs' : 'En')];
    clearTimeout(typeTimer);
    if (reduce) { tx.textContent = full; return; }
    let i = 0; tx.textContent = '';
    const step = () => { tx.textContent = full.slice(0, ++i); if (i < full.length) typeTimer = setTimeout(step, 38 + Math.random() * 40); };
    typeTimer = setTimeout(step, tx.dataset.started ? 150 : 1300);
    tx.dataset.started = 1;
  }

  /* ---- word-by-word quote ---- */
  $$('[data-words] > span[lang]').forEach(s => {
    const words = s.textContent.trim().split(/\s+/);
    s.textContent = '';
    words.forEach((w, i) => { if (i) s.append(' '); const e = document.createElement('span'); e.className = 'w'; e.textContent = w; s.append(e); });
  });

  /* ---- reveal on scroll ---- */
  // reveal once the photo is decoded (max 700 ms), so it never wipes in as an empty box
  const ready = el => {
    const img = el.querySelector('img');
    if (!img || (img.complete && img.naturalWidth)) return Promise.resolve();
    return Promise.race([img.decode().catch(() => {}), new Promise(r => setTimeout(r, 700))]);
  };
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    ready(e.target).then(() => e.target.classList.add('in'));
  }), { rootMargin: '0px 0px -12% 0px', threshold: .05 });
  $$('.rv, .rv-img, .cover').forEach(el => io.observe(el));

  /* ---- active section: body colours, dots, nav ---- */
  const sections = $$('main > section[id]');
  const setActive = sec => {
    body.style.setProperty('--bg', sec.dataset.bg);
    body.style.setProperty('--fg', sec.dataset.fg);
  };
  const so = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && setActive(e.target)), { rootMargin: '-50% 0px -50% 0px' });
  sections.forEach(s => so.observe(s));

  /* ---- scroll: progress bar, header, parallax, quote ---- */
  const bar = $('header.bar'), prog = $('.progress');
  const covers = $$('[data-parallax]');
  const blobs = $$('.blob');
  const quoteWords = () => $$('.quote span[lang]:not([hidden]) .w').filter(w => w.offsetParent);
  let ticking = false;
  function onScroll() {
    const y = scrollY, h = innerHeight, max = doc.scrollHeight - h;
    prog.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    bar.classList.toggle('solid', y > h * .7);
    if (!reduce) {
      covers.forEach(c => {
        const r = c.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > h) return;
        const p = (r.top + r.height / 2 - h / 2) / h; // -1..1 around centre
        c.style.transform = `translate3d(0, ${p * -12}%, 0) scale(1.05)`;
      });
      if (y < h) blobs.forEach(b => b.style.translate = `0 ${y * b.dataset.depth * -.35}px`);
    }
    const q = $('.quote');
    const qr = q?.getBoundingClientRect();
    if (qr && qr.top < h && qr.bottom > 0) {
      const words = quoteWords();
      const t = Math.min(1, Math.max(0, (h * .85 - qr.top) / (h * .55)));
      const lit = Math.round(t * words.length);
      words.forEach((w, i) => w.classList.toggle('lit', reduce || i < lit));
    }
    ticking = false;
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll);

  /* ---- hero pointer light + blob drift ---- */
  const hero = $('.hero');
  if (hero && fine && !reduce) {
    hero.addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      hero.style.setProperty('--mx', x * 100 + '%'); hero.style.setProperty('--my', y * 100 + '%');
      blobs.forEach(b => b.style.transform = `translate(${(x - .5) * 40 * b.dataset.depth}px, ${(y - .5) * 40 * b.dataset.depth}px)`);
    });
  }

  /* ---- tilt on piece cards (desktop only) ---- */
  if (fine && !reduce) $$('.piece').forEach(p => {
    const ph = $('.ph', p);
    p.addEventListener('pointermove', e => {
      const r = ph.getBoundingClientRect();
      ph.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 8 + 'deg');
      ph.style.setProperty('--rx', ((e.clientY - r.top) / r.height - .5) * -8 + 'deg');
    });
    p.addEventListener('pointerleave', () => { ph.style.setProperty('--rx', '0deg'); ph.style.setProperty('--ry', '0deg'); });
  });

  /* ---- mobile menu ---- */
  const burger = $('.burger'), sheet = $('.sheet');
  const menu = open => { body.classList.toggle('menu-open', open); burger.setAttribute('aria-expanded', open); sheet.setAttribute('aria-hidden', !open); };
  burger.addEventListener('click', () => menu(!body.classList.contains('menu-open')));
  $$('.sheet a').forEach((a, i) => { a.style.transitionDelay = (.15 + i * .05) + 's'; a.addEventListener('click', () => menu(false)); });

  /* ---- copy e-mail on desktop click with modifier-free hint ---- */
  const mail = $('.mail');
  mail?.addEventListener('click', () => {
    if (navigator.clipboard) navigator.clipboard.writeText(mail.href.replace('mailto:', '')).then(() => {
      mail.classList.add('ok'); setTimeout(() => mail.classList.remove('ok'), 1800);
    }).catch(() => {});
  });

  /* ---- works tabs: art design / fine art / exhibitions ---- */
  const tabs = $$('[data-tab]');
  if (tabs.length) {
    const pick = (key, push) => {
      if (!tabs.some(t => t.dataset.tab === key)) key = tabs[0].dataset.tab;
      tabs.forEach(t => t.setAttribute('aria-selected', t.dataset.tab === key));
      $$('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== key);
      if (push) history.replaceState(null, '', '#' + key);
    };
    tabs.forEach(t => t.addEventListener('click', () => pick(t.dataset.tab, true)));
    pick(location.hash.slice(1));
    addEventListener('hashchange', () => pick(location.hash.slice(1)));
  }

  /* ---- copy button (press bio): copies the paragraphs in the current language ---- */
  $$('[data-copy]').forEach(b => b.addEventListener('click', () => {
    const paras = $$(`${b.dataset.copy} p`);
    const text = paras.map(p => ($$('[lang]', p).find(s => s.offsetParent) || p).textContent.trim()).join('\n\n');
    navigator.clipboard?.writeText(text).then(() => { b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1800); }).catch(() => {});
  }));

  /* ---- lightbox ---- */
  const lb = $('.lb'), lbImg = $('img', lb), lbCap = $('.cap', lb);
  let group = [], idx = 0, lastFocus;
  const items = $$('[data-full]');
  function show(i) {
    idx = (i + group.length) % group.length;
    const el = group[idx], thumb = $('img', el);
    // show the already downloaded size at once, swap to the sharp one when it lands
    lbImg.src = thumb?.currentSrc || el.dataset.full; lbImg.alt = thumb?.alt || '';
    const img = new Image();
    img.onload = () => { if (group[idx] === el) lbImg.src = el.dataset.full; };
    img.src = el.dataset.full;
    lbCap.innerHTML = `${el.dataset.cap || ''}<small>${idx + 1} / ${group.length}</small>`;
    group.forEach((g, j) => { if (Math.abs(j - idx) === 1) new Image().src = g.dataset.full; });
  }
  function open(el) {
    group = $$('[data-full]', el.closest('section'));
    lastFocus = document.activeElement;
    lb.classList.add('open'); doc.style.overflow = 'hidden';
    show(group.indexOf(el));
    $('.x', lb).focus();
  }
  function close() { lb.classList.remove('open'); doc.style.overflow = ''; lastFocus?.focus(); }
  items.forEach(el => {
    el.tabIndex = 0; el.setAttribute('role', 'button');
    el.addEventListener('click', () => open(el));
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(el); } });
  });
  $('.x', lb).addEventListener('click', close);
  $('.prev', lb).addEventListener('click', () => show(idx - 1));
  $('.next', lb).addEventListener('click', () => show(idx + 1));
  lb.addEventListener('click', e => { if (e.target === lb || e.target.classList.contains('stage')) close(); });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && body.classList.contains('menu-open')) menu(false);
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(idx - 1);
    if (e.key === 'ArrowRight') show(idx + 1);
  });
  let sx = null;
  lb.addEventListener('touchstart', e => sx = e.touches[0].clientX, { passive: true });
  lb.addEventListener('touchend', e => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1));
  });

  /* ---- warm the cache: after first paint pull the remaining lazy photos one by one ---- */
  addEventListener('load', () => {
    const lazy = $$('img[loading="lazy"]'); let i = 0;
    const next = () => { if (i < lazy.length) { lazy[i++].loading = 'eager'; setTimeout(next, 150); } };
    setTimeout(next, 600);
  });

  /* ---- init ---- */
  const saved = store.get('kv-lang');
  setLang(saved === 'en' ? 'en' : 'cs');
  onScroll();
})();
