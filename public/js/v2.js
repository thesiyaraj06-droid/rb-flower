(() => {
  'use strict';

  const DRAFT_KEY = 'rb_flower_v2_draft';
  const SUPA_LS_KEY = 'rb_flower_supabase_cfg';

  const state = {
    data: null,
    heroIdx: 0,
    heroTimer: null,
    activeCat: 'All',
    search: '',
    scType: 'all',
    revIdx: 0,
    activePalette: 0,
    lbItems: [],
    lbIdx: 0,
    printZ: 10,
    sbClient: null
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => {
    const d = document.createElement('div');
    d.textContent = v == null ? '' : String(v);
    return d.innerHTML;
  };
  const safeUrl = (u, fb = '') => {
    if (!u || typeof u !== 'string') return fb;
    if ((u.startsWith('/') && !u.startsWith('//')) || u.startsWith('./') || u.startsWith('data:image/')) return u;
    try {
      const p = new URL(u);
      if (p.protocol === 'http:' || p.protocol === 'https:') return p.href;
    } catch {}
    return fb;
  };
  const waHref = (num, text) => `https://wa.me/${String(num || '918128802681').replace(/\D/g, '')}?text=${encodeURIComponent(text || 'Hello RB Flower Junagadh!')}`;
  const pad2 = (n) => String(n).padStart(2, '0');

  function getSupaConfig() {
    const base = window.RB_SUPABASE_CONFIG || {};
    let ls = {};
    try { ls = JSON.parse(localStorage.getItem(SUPA_LS_KEY) || '{}'); } catch {}
    const url = (base.url || ls.url || '').trim();
    const anonKey = (base.anonKey || ls.anonKey || '').trim();
    return {
      url,
      anonKey,
      tableSite: base.tableSite || 'rb_flower_site',
      tableOrders: base.tableOrders || 'rb_flower_orders',
      storageBucket: base.storageBucket || 'rb-flowers'
    };
  }

  function initSupabase() {
    const cfg = getSupaConfig();
    if (!cfg.url || !cfg.anonKey || !window.supabase?.createClient) return null;
    try {
      state.sbClient = window.supabase.createClient(cfg.url, cfg.anonKey);
      return state.sbClient;
    } catch {
      return null;
    }
  }

  async function loadSiteData() {
    // 1. Optional preview draft (?preview=draft)
    const params = new URLSearchParams(window.location.search);
    if (params.get('preview') === 'draft') {
      try {
        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
        if (draft && draft.brand) return draft;
      } catch {}
    }

    // 2. Supabase Cloud (live edits from Netlify /admin)
    const sb = initSupabase();
    if (sb) {
      try {
        const cfg = getSupaConfig();
        const { data: row, error } = await sb.from(cfg.tableSite).select('data').eq('id', 'main').maybeSingle();
        if (!error && row && row.data && row.data.brand) return row.data;
      } catch {}
    }

    // 3. Static / Local Node.js JSON
    const res = await fetch('/site-data-v2.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('Unable to load site-data-v2.json');
    return res.json();
  }

  function highlightHeading(text, word) {
    const safeText = esc(text || '');
    if (!word) return safeText;
    const safeWord = esc(word);
    return safeText.includes(safeWord) ? safeText.replace(safeWord, `<em>${safeWord}</em>`) : safeText;
  }

  function toVideoEmbed(url) {
    if (!url) return null;
    try {
      const u = new URL(url);
      if (u.hostname.includes('youtube.com') && u.searchParams.get('v')) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${u.searchParams.get('v')}?autoplay=1&rel=0` };
      }
      if (u.hostname.includes('youtu.be')) {
        const id = u.pathname.replace('/', '');
        if (id) return { kind: 'iframe', src: `https://www.youtube.com/embed/${id}?autoplay=1&rel=0` };
      }
      if (u.hostname.includes('vimeo.com')) {
        const id = u.pathname.split('/').filter(Boolean).pop();
        if (id) return { kind: 'iframe', src: `https://player.vimeo.com/video/${id}?autoplay=1` };
      }
      if (/\.(mp4|webm|mov)(\?|$)/i.test(u.pathname + u.search)) return { kind: 'video', src: u.href };
    } catch {
      if (url.startsWith('/') && /\.(mp4|webm|mov)$/i.test(url)) return { kind: 'video', src: url };
    }
    return null;
  }

  function renderAll(d) {
    const waNum = d.contact?.whatsapp || '918128802681';

    // Meta / SEO sync
    if (d.meta?.seo?.title) document.title = d.meta.seo.title;
    if (d.meta?.seo?.description) $('#meta-desc')?.setAttribute('content', d.meta.seo.description);
    if (d.meta?.seo?.keywords) $('#meta-keywords')?.setAttribute('content', d.meta.seo.keywords);

    // Announcement Bar
    const bar = d.meta?.announcementBar || {};
    const barEl = $('#v2-announce');
    if (barEl) {
      barEl.style.display = bar.enabled === false ? 'none' : 'flex';
      $('#v2-announce-text').textContent = bar.text || '';
      const aLink = $('#v2-announce-link');
      aLink.textContent = `${bar.ctaText || 'Book on WhatsApp'} ↗`;
      aLink.href = safeUrl(bar.ctaLink, waHref(waNum, 'Hello RB Flower Junagadh, I want to book flowers!'));
    }

    // Brand / Header / Footer
    const logo = safeUrl(d.brand?.logo, '/images/rb-logo-gold.svg');
    $('#v2-nav-logo').src = logo;
    $('#v2-foot-logo').src = logo;
    $('#v2-nav-name').textContent = d.brand?.name || 'RB FLOWER';
    $('#v2-foot-name').textContent = d.brand?.name || 'RB FLOWER';
    $('#v2-nav-sub').textContent = d.brand?.subtitle || 'PATEL FLOWER · JUNAGADH';
    $('#v2-foot-sub').textContent = d.brand?.subtitle || 'PATEL FLOWER · JUNAGADH';
    $('#v2-nav-wa').href = waHref(waNum, 'Hello RB Flower Junagadh, I would love to inquire about flowers.');
    $('#v2-wa-fab').href = waHref(waNum, 'Hello RB Flower Junagadh! I want to order fresh flowers / decor.');
    $('#v2-year').textContent = String(new Date().getFullYear());

    // Section 01: Hero
    const hero = d.hero || {};
    const slides = hero.slides || [];
    $('#v2-hero-eyebrow').textContent = hero.eyebrow || '';
    $('#v2-hero-title').innerHTML = highlightHeading(hero.heading, hero.highlightWord);
    $('#v2-hero-sub').textContent = hero.subheading || '';
    $('#v2-hero-cta1').textContent = `${hero.primaryCta || 'Explore Catalog'} ↗`;
    $('#v2-hero-cta2').textContent = hero.secondaryCta || 'Order on WhatsApp';
    $('#v2-hero-cta2').href = waHref(waNum, 'Hello RB Flower Junagadh, I want to place a flower order.');
    $('#v2-hero-stats').innerHTML = (hero.microStats || []).map((st) => `
      <div>
        <div class="v2-hstat-val">${esc(st.value)}</div>
        <div class="v2-hstat-lbl">${esc(st.label)}</div>
      </div>
    `).join('');

    const bgWrap = $('#v2-hero-bg');
    bgWrap.innerHTML = slides.map((s, i) => `
      <div class="v2-hero-slide${i === 0 ? ' active' : ''}">
        <img src="${esc(safeUrl(s.image))}" alt="${esc(s.title)}" />
      </div>
    `).join('');

    const drawSlide = (i) => {
      if (!slides.length) return;
      state.heroIdx = ((i % slides.length) + slides.length) % slides.length;
      const s = slides[state.heroIdx];
      $$('.v2-hero-slide', bgWrap).forEach((el, k) => el.classList.toggle('active', k === state.heroIdx));
      $('#v2-slide-img').src = safeUrl(s.image);
      $('#v2-slide-img').alt = s.title;
      $('#v2-slide-tag').textContent = s.tag || 'Floral';
      $('#v2-slide-title').textContent = s.title;
      $('#v2-slide-sub').textContent = s.subtitle;
      $('#v2-slide-dots').innerHTML = slides.map((_, k) => `<button type="button" class="v2-pdot${k === state.heroIdx ? ' active' : ''}" aria-label="Slide ${k + 1}" data-sl="${k}"></button>`).join('');
      $$('[data-sl]').forEach((b) => { b.onclick = () => drawSlide(Number(b.dataset.sl)); });
    };
    $('#v2-slide-prev').onclick = () => drawSlide(state.heroIdx - 1);
    $('#v2-slide-next').onclick = () => drawSlide(state.heroIdx + 1);
    drawSlide(0);
    clearInterval(state.heroTimer);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && slides.length > 1) {
      state.heroTimer = setInterval(() => drawSlide(state.heroIdx + 1), 5200);
    }

    const ticker = hero.ticker || [];
    const doubled = [...ticker, ...ticker];
    $('#v2-ticker-track').innerHTML = doubled.map((t) => `<span class="v2-ticker-item">${esc(t)}</span>`).join('');

    // Section 02: About
    const ab = d.about || {};
    $('#v2-about-eyebrow').textContent = ab.eyebrow || '02 / OUR HERITAGE';
    $('#v2-about-title').textContent = ab.heading || '';
    $('#v2-about-paras').innerHTML = (ab.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join('');
    $('#v2-about-media').innerHTML = (ab.images || []).slice(0, 2).map((im) => `
      <figure class="v2-about-fig">
        <div class="v2-img-frame"><img src="${esc(safeUrl(im.src))}" alt="${esc(im.caption)}" loading="lazy" /></div>
        <figcaption>${esc(im.caption)}</figcaption>
      </figure>
    `).join('');
    $('#v2-about-stats').innerHTML = (ab.stats || []).map((st) => `
      <div class="v2-stat-box">
        <div class="v2-stat-num">${esc(st.value)}</div>
        <div class="v2-stat-lbl">${esc(st.label)}</div>
        <div class="v2-stat-sub">${esc(st.sub || '')}</div>
      </div>
    `).join('');

    // Section 03: Flower Catalog
    const cats = d.categories && d.categories.length ? d.categories : ['All'];
    const catalog = d.catalog || [];
    const renderCatalog = () => {
      $('#v2-cat-filters').innerHTML = cats.map((c) => {
        const active = state.activeCat === c;
        return `<button type="button" class="v2-chip${active ? ' active' : ''}" data-cat="${esc(c)}" role="tab" aria-selected="${active}">${esc(c)}</button>`;
      }).join('');
      $$('[data-cat]').forEach((b) => {
        b.onclick = () => { state.activeCat = b.dataset.cat; renderCatalog(); };
      });

      const q = state.search.trim().toLowerCase();
      const filtered = catalog.filter((item) => {
        const okCat = state.activeCat === 'All' || item.category === state.activeCat;
        const okQ = !q || `${item.name} ${item.category} ${item.desc} ${item.tag}`.toLowerCase().includes(q);
        return okCat && okQ;
      });

      const grid = $('#v2-catalog-grid');
      if (!filtered.length) {
        grid.innerHTML = `<div class="v2-card" style="grid-column:1/-1;padding:48px;text-align:center;color:var(--muted)">No matching flowers found. Try another category or message us on WhatsApp for custom designs!</div>`;
        return;
      }
      grid.innerHTML = filtered.map((it, idx) => `
        <article class="v2-card v2-product-card">
          <div class="v2-product-media" data-open-lb="${idx}">
            <img src="${esc(safeUrl(it.image))}" alt="${esc(it.name)}" loading="lazy" />
            ${it.tag ? `<span class="v2-badge">${esc(it.tag)}</span>` : ''}
          </div>
          <div class="v2-product-body">
            <span class="v2-mono v2-product-cat">${esc(it.category)}</span>
            <h3 class="v2-product-title">${esc(it.name)}</h3>
            <p class="v2-product-desc">${esc(it.desc)}</p>
            <div class="v2-product-foot">
              <span class="v2-price">${esc(it.price || 'Custom Quote')}</span>
              <a href="${esc(waHref(waNum, `Hello RB Flower Junagadh, I want to order: ${it.name} (${it.price || 'Quote'})`))}" target="_blank" rel="noopener noreferrer" class="v2-btn v2-btn-gold v2-btn-sm">Order ↗</a>
            </div>
          </div>
        </article>
      `).join('');

      $$('[data-open-lb]', grid).forEach((el) => {
        el.onclick = () => openLightbox(filtered.map((x) => ({
          image: x.image,
          title: x.name,
          meta: `${x.category} · ${x.price || 'Custom Quote'}`,
          waText: `Hello RB Flower Junagadh, I want to order: ${x.name} (${x.price || 'Quote'})`
        })), Number(el.dataset.openLb), waNum);
      });
    };
    $('#v2-cat-search').oninput = (e) => { state.search = e.target.value; renderCatalog(); };
    renderCatalog();

    // Section 04: Showcase
    const showcase = d.showcase || [];
    const renderShowcase = () => {
      const list = state.scType === 'all' ? showcase : showcase.filter((x) => x.type === state.scType);
      const featWrap = $('#v2-sc-featured');
      const gridWrap = $('#v2-sc-grid');
      if (!list.length) {
        featWrap.innerHTML = '';
        gridWrap.innerHTML = `<div class="v2-card" style="grid-column:1/-1;padding:40px;text-align:center">No items in this tab yet.</div>`;
        return;
      }
      const feat = list.find((x) => x.featured) || list[0];
      const rest = list.filter((x) => x.id !== feat.id);
      featWrap.innerHTML = `
        <article class="v2-card v2-showcase-featured">
          <div class="v2-showcase-thumb">
            <img src="${esc(safeUrl(feat.image))}" alt="${esc(feat.title)}" loading="lazy" />
            <span class="v2-badge">${esc(feat.badge || feat.type)}</span>
          </div>
          <div class="v2-showcase-featured-body">
            <span class="v2-mono" style="color:var(--gold)">${esc(feat.location)} · ${esc(feat.year)}</span>
            <h3 class="v2-sec-title" style="font-size:clamp(1.7rem,2.8vw,2.5rem)">${esc(feat.title)}</h3>
            <p style="margin:0;color:var(--ivory-muted);font-size:14.5px">${esc(feat.desc)}</p>
            <div><button type="button" class="v2-btn v2-btn-gold v2-btn-sm" data-open-sc="${esc(feat.id)}">${feat.type === 'reel' ? '▶ Watch Reel' : 'View Showcase ↗'}</button></div>
          </div>
        </article>
      `;
      gridWrap.innerHTML = rest.map((it) => `
        <article class="v2-card v2-showcase-card">
          <div class="v2-showcase-thumb">
            <img src="${esc(safeUrl(it.image))}" alt="${esc(it.title)}" loading="lazy" />
            <span class="v2-badge">${esc(it.badge || it.type)}</span>
          </div>
          <div class="v2-showcase-card-body">
            <span class="v2-mono" style="color:var(--gold)">${esc(it.location)} · ${esc(it.year)}</span>
            <h4 class="v2-showcase-card-title">${esc(it.title)}</h4>
            <p style="margin:0;font-size:13px;color:var(--ivory-muted);flex:1">${esc(it.desc)}</p>
            <button type="button" class="v2-btn v2-btn-outline v2-btn-sm" style="align-self:flex-start;margin-top:8px" data-open-sc="${esc(it.id)}">${it.type === 'reel' ? '▶ Watch Reel' : 'View ↗'}</button>
          </div>
        </article>
      `).join('');
      $$('[data-open-sc]').forEach((b) => {
        b.onclick = () => {
          const item = showcase.find((x) => x.id === b.dataset.openSc);
          if (item) openVideoModal(item, waNum);
        };
      });
    };
    $$('[data-sc]').forEach((tab) => {
      tab.onclick = () => {
        state.scType = tab.dataset.sc;
        $$('[data-sc]').forEach((t) => t.classList.toggle('active', t === tab));
        renderShowcase();
      };
    });
    renderShowcase();

    // Section 05: Lookbook Strip
    const reelTrack = $('#v2-reel-track');
    reelTrack.innerHTML = catalog.map((p, i) => `
      <button type="button" class="v2-reel-frame" data-reel-lb="${i}">
        <img src="${esc(safeUrl(p.image))}" alt="${esc(p.name)}" loading="lazy" />
        <div class="v2-reel-edge">
          <span>${pad2(i + 1)}A · ${esc(p.name)}</span>
          <span>RB</span>
        </div>
      </button>
    `).join('');
    $$('[data-reel-lb]', reelTrack).forEach((btn) => {
      btn.onclick = () => openLightbox(catalog.map((x) => ({
        image: x.image,
        title: x.name,
        meta: `${x.category} · ${x.price || 'Custom Quote'}`,
        waText: `Hello RB Flower Junagadh, I liked "${x.name}" from your Lookbook.`
      })), Number(btn.dataset.reelLb), waNum);
    });
    $('#v2-reel-prev').onclick = () => reelTrack.scrollBy({ left: -340, behavior: 'smooth' });
    $('#v2-reel-next').onclick = () => reelTrack.scrollBy({ left: 340, behavior: 'smooth' });

    // Section 06: Packages
    $('#v2-packages-grid').innerHTML = (d.packages || []).map((pk) => `
      <article class="v2-card v2-pkg-card${pk.highlight ? ' highlight' : ''}">
        <span class="v2-pkg-badge">${esc(pk.badge || 'Package')}</span>
        <h3 class="v2-pkg-name">${esc(pk.name)}</h3>
        <div class="v2-pkg-price">${esc(pk.price)}</div>
        <ul class="v2-pkg-list">${(pk.features || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
        <a href="${esc(waHref(waNum, `Hello RB Flower Junagadh, I am interested in the "${pk.name}" package (${pk.price}).`))}" target="_blank" rel="noopener noreferrer" class="v2-btn ${pk.highlight ? 'v2-btn-gold' : 'v2-btn-outline'}">Inquire Package ↗</a>
      </article>
    `).join('');

    // Section 07: Why Choose
    $('#v2-why-grid').innerHTML = (d.whyChoose || []).map((w) => `
      <article class="v2-card v2-why-card">
        <div class="v2-why-num">${esc(w.num)}</div>
        <h3 class="v2-why-title">${esc(w.title)}</h3>
        <p class="v2-why-desc">${esc(w.desc)}</p>
      </article>
    `).join('');

    // Section 08: Founder
    const f = d.founder || {};
    $('#v2-founder-eyebrow').textContent = f.eyebrow || '08 / FOUNDER & FLORAL DIRECTOR';
    $('#v2-founder-img').src = safeUrl(f.portrait, '/images/founder-raj.jpg');
    $('#v2-founder-cname').textContent = f.name || 'Raj Thesiya';
    $('#v2-founder-crole').textContent = f.role || 'Founder · RB Flower';
    $('#v2-founder-city').textContent = f.city || 'Anandpur, Junagadh';
    $('#v2-founder-name').textContent = `${f.name || 'Raj Thesiya'}.`;
    $('#v2-founder-bio').innerHTML = (f.bio || []).map((p) => `<p>${esc(p)}</p>`).join('');
    $('#v2-founder-stats').innerHTML = (f.stats || []).map((s) => `
      <div class="v2-fstat"><div class="v2-fstat-val">${esc(s.value)}</div><div class="v2-fstat-lbl">${esc(s.label)}</div></div>
    `).join('');
    $('#v2-founder-connect').innerHTML = `
      <a href="${esc(waHref(waNum, 'Hello Raj, I would love to discuss flowers for my event.'))}" target="_blank" rel="noopener noreferrer" class="v2-btn v2-btn-gold v2-btn-sm">WhatsApp ↗</a>
      <a href="${esc(safeUrl(d.contact?.instagramUrl, '#'))}" target="_blank" rel="noopener noreferrer" class="v2-btn v2-btn-outline v2-btn-sm">Instagram (${esc(d.contact?.instagramHandle || '@raj__thesiya')}) ↗</a>
      <a href="mailto:${esc(d.contact?.email || '')}" class="v2-btn v2-btn-outline v2-btn-sm">Email ↗</a>
      <a href="${esc(safeUrl(d.contact?.mapsUrl, '#'))}" target="_blank" rel="noopener noreferrer" class="v2-btn v2-btn-outline v2-btn-sm">Directions ↗</a>
    `;

    // Section 09: Process
    $('#v2-process-grid').innerHTML = (d.process || []).map((s) => `
      <article class="v2-card v2-step-card">
        <div class="v2-step-num">${esc(s.num)}</div>
        <h3 class="v2-step-title">${esc(s.title)}</h3>
        <p class="v2-step-desc">${esc(s.desc)}</p>
      </article>
    `).join('');

    // Section 10: Palettes & Interactive Mood Board
    const palettes = d.palettes || [];
    const renderPalettes = () => {
      $('#v2-palette-grid').innerHTML = palettes.map((pl, idx) => `
        <button type="button" class="v2-card v2-palette-card${idx === state.activePalette ? ' active' : ''}" data-pal="${idx}">
          <div class="v2-palette-img"><img src="${esc(safeUrl(pl.image))}" alt="${esc(pl.name)}" loading="lazy" /></div>
          <div class="v2-palette-body">
            <div class="v2-swatches">${(pl.colors || []).map((hex) => `<span class="v2-swatch" style="background:${esc(hex)}" title="${esc(hex)}"></span>`).join('')}</div>
            <div class="v2-palette-name">${esc(pl.name)}</div>
            <div class="v2-palette-flowers">${esc(pl.flowers)}</div>
          </div>
        </button>
      `).join('');
      const cur = palettes[state.activePalette];
      if (cur) $('#v2-active-palette-label').textContent = `Selected Theme: ${cur.name} — ${cur.flowers}`;
      $$('[data-pal]').forEach((b) => {
        b.onclick = () => { state.activePalette = Number(b.dataset.pal); renderPalettes(); };
      });
    };
    renderPalettes();
    setupMoodBoard(catalog.slice(0, 6));

    // Section 11: Reviews & FAQ
    const reviews = d.reviews || [];
    const drawReview = (idx) => {
      if (!reviews.length) return;
      state.revIdx = ((idx % reviews.length) + reviews.length) % reviews.length;
      const r = reviews[state.revIdx];
      $('#v2-rev-stars').textContent = '★'.repeat(Math.max(1, Math.min(5, Number(r.rating) || 5)));
      $('#v2-rev-quote').textContent = `“${r.quote}”`;
      $('#v2-rev-name').textContent = r.name;
      $('#v2-rev-event').textContent = r.event;
      $('#v2-rev-count').textContent = `${pad2(state.revIdx + 1)} / ${pad2(reviews.length)}`;
    };
    $('#v2-rev-prev').onclick = () => drawReview(state.revIdx - 1);
    $('#v2-rev-next').onclick = () => drawReview(state.revIdx + 1);
    drawReview(0);

    $('#v2-faq-list').innerHTML = (d.faqs || []).map((fq, i) => `
      <details class="v2-faq-item"${i === 0 ? ' open' : ''}>
        <summary>${esc(fq.q)}</summary>
        <p>${esc(fq.a)}</p>
      </details>
    `).join('');

    // Section 12: Contact, Order Form, Map & Footer
    const c = d.contact || {};
    $('#v2-channels').innerHTML = `
      <a href="${esc(waHref(waNum, 'Hello RB Flower Junagadh, I want to book flowers.'))}" target="_blank" rel="noopener noreferrer" class="v2-channel">
        <div><span class="v2-mono" style="color:var(--gold)">WhatsApp Direct</span><div class="v2-channel-val">${esc(c.phone)}</div></div><span>↗</span>
      </a>
      <a href="${esc(safeUrl(c.instagramUrl, '#'))}" target="_blank" rel="noopener noreferrer" class="v2-channel">
        <div><span class="v2-mono" style="color:var(--gold)">Instagram</span><div class="v2-channel-val">${esc(c.instagramHandle)}</div></div><span>↗</span>
      </a>
      <a href="mailto:${esc(c.email)}" class="v2-channel">
        <div><span class="v2-mono" style="color:var(--gold)">Email</span><div class="v2-channel-val">${esc(c.email)}</div></div><span>↗</span>
      </a>
      <a href="${esc(safeUrl(c.mapsUrl, '#'))}" target="_blank" rel="noopener noreferrer" class="v2-channel">
        <div><span class="v2-mono" style="color:var(--gold)">Address</span><div class="v2-channel-val">${esc(c.address)}</div></div><span>↗</span>
      </a>
    `;

    $('#o-type').innerHTML = cats.filter((x) => x !== 'All').map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
    $('#v2-map-addr').textContent = c.address || 'Anandpur, Thesiya Farm, Junagadh, Gujarat';
    $('#v2-map-hours').textContent = c.hours || 'Daily · 7:00 AM – 10:00 PM';
    $('#v2-map-link').href = safeUrl(c.mapsUrl, '#');
    if (c.mapsEmbedUrl) $('#v2-map-iframe').src = safeUrl(c.mapsEmbedUrl);
    $('#v2-foot-contact').innerHTML = `
      <li><a href="${esc(waHref(waNum))}" target="_blank" rel="noopener noreferrer">${esc(c.phone)}</a></li>
      <li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>
      <li><span>${esc(c.shortAddress || c.address)}</span></li>
      <li><span style="color:var(--muted)">${esc(c.hours)}</span></li>
    `;
    $('#v2-foot-ig').href = safeUrl(c.instagramUrl, '#');
    $('#v2-foot-ig').textContent = `Instagram (${c.instagramHandle}) ↗`;
    $('#v2-foot-wa').href = waHref(waNum);
  }

  function setupMoodBoard(items) {
    const table = $('#v2-mood-table');
    const layer = $('#v2-print-layer');
    layer.innerHTML = '';
    const els = items.map((p, i) => {
      const el = document.createElement('div');
      el.className = 'v2-print';
      el.style.zIndex = String(i + 2);
      el.innerHTML = `<img src="${esc(safeUrl(p.image))}" alt="${esc(p.name)}" /><div class="v2-print-cap"><span>${pad2(i + 1)}</span><span>${esc((p.name || '').split(' ')[0])}</span></div>`;
      layer.appendChild(el);
      let dragging = false, sx = 0, sy = 0, ol = 0, ot = 0;
      el.addEventListener('pointerdown', (e) => {
        dragging = true;
        el.style.zIndex = String(++state.printZ);
        el.setPointerCapture(e.pointerId);
        sx = e.clientX; sy = e.clientY;
        ol = parseFloat(el.style.left) || 0; ot = parseFloat(el.style.top) || 0;
        el.style.transition = 'none';
      });
      el.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const maxL = Math.max(0, table.clientWidth - el.offsetWidth);
        const maxT = Math.max(0, table.clientHeight - el.offsetHeight);
        el.style.left = `${Math.max(0, Math.min(maxL, ol + e.clientX - sx))}px`;
        el.style.top = `${Math.max(0, Math.min(maxT, ot + e.clientY - sy))}px`;
      });
      el.addEventListener('pointerup', () => { dragging = false; });
      return el;
    });

    const reset = () => {
      const w = table.clientWidth || 960, h = table.clientHeight || 420;
      const presets = [[0.04,0.16,-6],[0.21,0.34,5],[0.39,0.14,-4],[0.57,0.32,6],[0.73,0.16,-5],[0.31,0.52,3]];
      els.forEach((el, i) => {
        const p = presets[i % presets.length];
        el.style.transition = 'all 0.55s cubic-bezier(0.22,1,0.36,1)';
        el.style.left = `${Math.max(10, Math.min(w - 190, Math.round(w * p[0])))}px`;
        el.style.top = `${Math.max(46, Math.min(h - 190, Math.round(h * p[1])))}px`;
        el.style.transform = `rotate(${p[2]}deg)`;
      });
    };
    const scatter = () => {
      const w = table.clientWidth || 960, h = table.clientHeight || 420;
      els.forEach((el) => {
        el.style.transition = 'all 0.55s cubic-bezier(0.22,1,0.36,1)';
        el.style.left = `${Math.round(14 + Math.random() * Math.max(40, w - el.offsetWidth - 28))}px`;
        el.style.top = `${Math.round(52 + Math.random() * Math.max(40, h - el.offsetHeight - 64))}px`;
        el.style.transform = `rotate(${Math.round(-16 + Math.random() * 32)}deg)`;
      });
    };
    $('#v2-scatter-btn').onclick = scatter;
    $('#v2-reset-btn').onclick = reset;
    setTimeout(reset, 80);
  }

  function openLightbox(items, idx, waNum) {
    state.lbItems = items;
    state.lbIdx = idx;
    const draw = () => {
      const it = state.lbItems[state.lbIdx];
      if (!it) return;
      $('#v2-lb-img').src = safeUrl(it.image);
      $('#v2-lb-img').alt = it.title;
      $('#v2-lb-title').textContent = it.title;
      $('#v2-lb-meta').textContent = it.meta || '';
      $('#v2-lb-counter').textContent = `${pad2(state.lbIdx + 1)} / ${pad2(state.lbItems.length)}`;
      $('#v2-lb-wa').href = waHref(waNum, it.waText || `Hello RB Flower Junagadh, I want to inquire about ${it.title}.`);
    };
    $('#v2-lb-prev').onclick = () => { state.lbIdx = (state.lbIdx - 1 + state.lbItems.length) % state.lbItems.length; draw(); };
    $('#v2-lb-next').onclick = () => { state.lbIdx = (state.lbIdx + 1) % state.lbItems.length; draw(); };
    draw();
    $('#v2-lightbox').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function openVideoModal(item, waNum) {
    $('#v2-vm-badge').textContent = item.badge || item.type;
    $('#v2-vm-title').textContent = item.title;
    $('#v2-vm-desc').textContent = item.desc || '';
    $('#v2-vm-wa').href = waHref(waNum, `Hello RB Flower Junagadh, I want similar decor to "${item.title}".`);
    const vp = $('#v2-vm-vp');
    const emb = toVideoEmbed(item.videoUrl);
    if (emb?.kind === 'video') {
      vp.innerHTML = `<video src="${esc(emb.src)}" controls autoplay playsinline poster="${esc(safeUrl(item.image))}"></video>`;
    } else if (emb?.kind === 'iframe') {
      vp.innerHTML = `<iframe src="${esc(emb.src)}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
    } else {
      vp.innerHTML = `<img src="${esc(safeUrl(item.image))}" alt="${esc(item.title)}" class="v2-kenburns" /><div class="v2-vp-overlay"><span class="v2-mono" style="color:var(--gold-light)">${esc(item.location)} · ${esc(item.year)}</span><div style="font-size:13.5px;margin-top:4px;opacity:0.88">${item.type === 'reel' ? 'Attach an MP4, YouTube, or Vimeo URL in Admin Panel to stream this reel directly.' : 'Tap "Book Similar Decor" to customize this mandap or installation on WhatsApp.'}</div></div>`;
    }
    $('#v2-video-modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function initModalsAndChrome() {
    const lb = $('#v2-lightbox');
    const vm = $('#v2-video-modal');
    const closeLb = () => { lb.hidden = true; document.body.style.overflow = ''; };
    const closeVm = () => { vm.hidden = true; $('#v2-vm-vp').innerHTML = ''; document.body.style.overflow = ''; };
    $('#v2-lb-close').onclick = closeLb;
    $('#v2-vm-close').onclick = closeVm;
    lb.addEventListener('click', (e) => { if (e.target === lb) closeLb(); });
    vm.addEventListener('click', (e) => { if (e.target === vm) closeVm(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeLb(); closeVm(); }
      if (!lb.hidden && e.key === 'ArrowLeft') $('#v2-lb-prev').click();
      if (!lb.hidden && e.key === 'ArrowRight') $('#v2-lb-next').click();
    });

    const menu = $('#v2-mobile-menu');
    $('#v2-menu-open').onclick = () => { menu.classList.add('open'); menu.setAttribute('aria-hidden', 'false'); };
    $('#v2-menu-close').onclick = () => { menu.classList.remove('open'); menu.setAttribute('aria-hidden', 'true'); };
    $$('a', menu).forEach((a) => a.addEventListener('click', () => { menu.classList.remove('open'); }));

    window.addEventListener('scroll', () => {
      $('#v2-header').classList.toggle('scrolled', window.scrollY > 36);
    }, { passive: true });
  }

  function initOrderForm() {
    $('#v2-order-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#o-name').value.trim();
      const phone = $('#o-phone').value.trim();
      const email = $('#o-email').value.trim();
      const eventDate = $('#o-date').value;
      const orderType = $('#o-type').value;
      const message = $('#o-msg').value.trim();
      const status = $('#o-status');
      status.hidden = false;

      if (name.length < 2 || phone.length < 7 || message.length < 5) {
        status.textContent = 'Please enter your name, phone/WhatsApp number, and floral requirements.';
        return;
      }

      const waNum = state.data?.contact?.whatsapp || '918128802681';
      const waText = [
        `Hello RB Flower Junagadh (Patel Flower),`,
        `Name: ${name}`,
        `Phone: ${phone}`,
        email ? `Email: ${email}` : null,
        `Order Type: ${orderType}`,
        eventDate ? `Date: ${eventDate}` : null,
        `Details: ${message}`
      ].filter(Boolean).join('\n');
      const link = waHref(waNum, waText);

      let savedWhere = '';
      // Try Supabase first
      if (state.sbClient) {
        try {
          const cfg = getSupaConfig();
          const { error } = await state.sbClient.from(cfg.tableOrders).insert({
            full_name: name, email, phone, event_date: eventDate, order_type: orderType, message, status: 'New'
          });
          if (!error) savedWhere = 'saved to RB Flower Admin inbox & ';
        } catch {}
      } else if (!location.hostname.endsWith('netlify.app') && !location.hostname.endsWith('github.io')) {
        // Try local Node.js backend if running
        try {
          const res = await fetch('/api/inquiries', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fullName: name, email: email || 'customer@rbflower.in', phone, eventDate, commissionType: orderType, message })
          });
          if (res.ok) savedWhere = 'saved to RB Flower Admin inbox & ';
        } catch {}
      }

      status.innerHTML = `<strong>Order ${savedWhere}ready for WhatsApp!</strong> <a href="${esc(link)}" target="_blank" rel="noopener noreferrer">Send on WhatsApp (${esc(state.data?.contact?.phone || '+91 81288 02681')}) ↗</a>`;
      e.target.reset();
    });
  }

  function initReveals() {
    const els = $$('.v2-reveal');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('visible'));
      return;
    }
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('visible'); obs.unobserve(en.target); }
      });
    }, { threshold: 0.08 });
    els.forEach((el) => obs.observe(el));
  }

  async function boot() {
    const bar = $('#v2-pre-fill');
    if (bar) bar.style.width = '65%';
    initModalsAndChrome();
    initOrderForm();
    try {
      const data = await loadSiteData();
      state.data = data;
      renderAll(data);
    } catch (err) {
      console.error('Failed to load RB Flower v2 data:', err);
    } finally {
      if (bar) bar.style.width = '100%';
      setTimeout(() => $('#v2-preloader')?.classList.add('hidden'), 260);
      initReveals();
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
