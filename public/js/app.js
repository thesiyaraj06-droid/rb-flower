(() => {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = {
    site: null,
    activeSlide: 0,
    orbitAngle: 0,
    orbitTargetVelocity: 0.0018,
    orbitDragging: false,
    orbitLastX: 0,
    activeCategory: 'All',
    activeShowcaseType: 'all',
    activeRfIndex: 0,
    activeReelIndex: 0,
    activeTestiIndex: 0,
    lightboxItems: [],
    lightboxIndex: 0,
    topPrintZ: 10,
    printBasePositions: []
  };

  // ---------- Helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function safeUrl(url, fallback = '') {
    if (!url || typeof url !== 'string') return fallback;
    if (url.startsWith('/') && !url.startsWith('//')) return url;
    try {
      const u = new URL(url);
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
    } catch {}
    return fallback;
  }

  function toEmbedVideo(url) {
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
      if (/\.(mp4|webm|mov)(\?|$)/i.test(u.pathname + u.search)) {
        return { kind: 'video', src: u.href };
      }
    } catch {
      if (url.startsWith('/') && /\.(mp4|webm|mov)$/i.test(url)) {
        return { kind: 'video', src: url };
      }
    }
    return null;
  }

  // ---------- Preloader ----------
  function initPreloader(slides) {
    const preloader = $('#preloader');
    const skipBtn = $('#preloader-skip');
    const img = $('#preloader-img');
    const counter = $('#preloader-counter');
    const title = $('#preloader-title');
    const bar = $('#preloader-bar');

    if (!preloader) return;
    if (prefersReducedMotion) {
      preloader.classList.add('hidden');
      return;
    }

    const frames = (slides && slides.length ? slides : [
      { title: 'Courtyard Arch', image: '/images/flower-arch.jpg' },
      { title: 'Bridal Bouquet', image: '/images/flower-bouquet.jpg' },
      { title: 'Candlelit Table', image: '/images/flower-reception.jpg' },
      { title: 'Floral Mandap', image: '/images/flower-mandap.jpg' },
      { title: 'Mogra Canopy', image: '/images/flower-canopy.jpg' },
      { title: 'Design Table', image: '/images/flower-studio.jpg' }
    ]).slice(0, 6);

    let idx = 0;
    let closed = false;

    const finish = () => {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      if (bar) bar.style.width = '100%';
      setTimeout(() => preloader.classList.add('hidden'), 180);
    };

    const tick = () => {
      if (closed) return;
      const frame = frames[idx];
      if (img && frame) img.src = safeUrl(frame.image, '/images/flower-arch.jpg');
      if (counter) counter.textContent = `${pad2(idx + 1)} / ${pad2(frames.length)}`;
      if (title && frame) title.textContent = frame.title;
      if (bar) bar.style.width = `${Math.round(((idx + 1) / frames.length) * 100)}%`;
      idx += 1;
      if (idx >= frames.length) {
        clearInterval(timer);
        setTimeout(finish, 320);
      }
    };

    if (skipBtn) skipBtn.addEventListener('click', finish);
    tick();
    const timer = setInterval(tick, 280);
    // Guarantee preloader never stalls
    setTimeout(finish, 3000);
  }

  // ---------- Custom Desktop Cursor ----------
  function initCustomCursor() {
    if (window.matchMedia('(hover: none), (pointer: coarse)').matches) return;
    const cursor = $('#custom-cursor');
    const label = $('#cursor-label');
    if (!cursor) return;

    let x = -100, y = -100, tx = -100, ty = -100;
    window.addEventListener('mousemove', (e) => {
      tx = e.clientX;
      ty = e.clientY;
      cursor.classList.add('active');
    });
    document.addEventListener('mouseleave', () => cursor.classList.remove('active'));

    document.addEventListener('mouseover', (e) => {
      const target = e.target.closest('[data-cursor]');
      if (target) {
        const text = target.getAttribute('data-cursor') || '';
        label.textContent = text;
        cursor.classList.toggle('labeled', Boolean(text));
      } else {
        cursor.classList.remove('labeled');
        label.textContent = '';
      }
    });

    const loop = () => {
      x += (tx - x) * 0.2;
      y += (ty - y) * 0.2;
      cursor.style.left = `${x}px`;
      cursor.style.top = `${y}px`;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // ---------- Navigation Overlay & Scroll Spy ----------
  function initNavigation() {
    const toggle = $('#menu-toggle');
    const overlay = $('#nav-overlay');
    if (!toggle || !overlay) return;

    const setOpen = (open) => {
      toggle.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('data-cursor', open ? 'CLOSE' : 'MENU');
      overlay.classList.toggle('open', open);
      overlay.setAttribute('aria-hidden', String(!open));
      document.body.style.overflow = open ? 'hidden' : '';
    };

    toggle.addEventListener('click', () => setOpen(!overlay.classList.contains('open')));
    $$('.overlay-link', overlay).forEach((link) => {
      link.addEventListener('click', () => setOpen(false));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay.classList.contains('open')) setOpen(false);
    });

    const sections = ['home', 'studio', 'work', 'showcase', 'founder', 'experience', 'contact']
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    if ('IntersectionObserver' in window) {
      const spy = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            $$('.overlay-link').forEach((l) => {
              l.classList.toggle('active', l.getAttribute('href') === `#${entry.target.id}`);
            });
          }
        });
      }, { rootMargin: '-40% 0px -50% 0px' });
      sections.forEach((s) => spy.observe(s));
    }

    const backTop = $('#back-to-top');
    if (backTop) {
      backTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    }
  }

  // ---------- Scroll Reveal Observer ----------
  function initReveals() {
    const els = $$('.reveal');
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('visible'));
      return;
    }
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });
    els.forEach((el) => obs.observe(el));
  }

  // ---------- Section 01: Hero & 3D Orbit ----------
  function renderHero(site) {
    const hero = site.hero;
    const slides = hero.slides || [];
    $('#hero-badge').textContent = hero.badge || site.brand.bookingLabel;
    $('#hero-heading').textContent = hero.heading;
    $('#hero-desc').textContent = hero.description;
    $('#hero-cta-primary').textContent = hero.primaryCta || 'EXPLORE SHOWCASE';
    $('#hero-cta-secondary').textContent = hero.secondaryCta || '35MM FILM REEL';
    $('#hero-location-label').textContent = (site.contact.location || 'JUNAGADH, GUJARAT').toUpperCase();
    $('#preloader-booking').textContent = (hero.badge || site.brand.bookingLabel).toUpperCase();

    const ring = $('#hero-orbit-ring');
    const stage = $('#hero-orbit-stage');
    const dotsWrap = $('#hero-dots');
    ring.innerHTML = '';
    dotsWrap.innerHTML = '';

    const orbitCards = slides.map((s, i) => {
      const card = document.createElement('div');
      card.className = 'orbit-card';
      card.innerHTML = `<img src="${esc(safeUrl(s.image))}" alt="${esc(s.title)}" /><div class="orbit-card-tag">${pad2(i + 1)} · ${esc(s.title)}</div>`;
      ring.appendChild(card);

      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `hero-dot${i === 0 ? ' active' : ''}`;
      dot.setAttribute('role', 'tab');
      dot.setAttribute('aria-label', `Slide ${i + 1}: ${s.title}`);
      dot.addEventListener('click', () => {
        state.activeSlide = i;
        state.orbitAngle = -(i / slides.length) * Math.PI * 2;
        updateSlideReadout();
      });
      dotsWrap.appendChild(dot);

      return card;
    });

    const updateSlideReadout = () => {
      const total = slides.length || 1;
      const cur = slides[state.activeSlide % total];
      $('#hero-slide-counter').textContent = `${pad2((state.activeSlide % total) + 1)} / ${pad2(total)}`;
      if (cur) $('#hero-slide-title').textContent = `${cur.title} · ${cur.subtitle}`.toUpperCase();
      $$('.hero-dot', dotsWrap).forEach((d, idx) => d.classList.toggle('active', idx === (state.activeSlide % total)));
    };
    updateSlideReadout();

    // Auto slide counter advance
    if (!prefersReducedMotion && slides.length > 1) {
      setInterval(() => {
        if (!state.orbitDragging) {
          state.activeSlide = (state.activeSlide + 1) % slides.length;
          updateSlideReadout();
        }
      }, 4500);
    }

    // Drag to orbit 3D ring
    const onDown = (clientX) => {
      state.orbitDragging = true;
      state.orbitLastX = clientX;
    };
    const onMove = (clientX) => {
      if (!state.orbitDragging) return;
      const dx = clientX - state.orbitLastX;
      state.orbitLastX = clientX;
      state.orbitAngle += dx * 0.005;
    };
    const onUp = () => { state.orbitDragging = false; };

    stage.addEventListener('pointerdown', (e) => onDown(e.clientX));
    window.addEventListener('pointermove', (e) => onMove(e.clientX));
    window.addEventListener('pointerup', onUp);

    const layoutOrbit = () => {
      const w = window.innerWidth;
      const rx = Math.min(w * 0.42, 540);
      const ry = Math.min(window.innerHeight * 0.16, 130);
      const count = orbitCards.length || 1;

      if (!state.orbitDragging && !prefersReducedMotion) {
        state.orbitAngle += state.orbitTargetVelocity;
      }

      orbitCards.forEach((card, i) => {
        const theta = state.orbitAngle + (i / count) * Math.PI * 2;
        const x = Math.sin(theta) * rx;
        const z = Math.cos(theta);
        const y = Math.sin(theta * 2) * (ry * 0.45) - z * 28;
        const scale = 0.64 + (z + 1) * 0.22;
        const opacity = 0.24 + (z + 1) * 0.34;
        const rotY = -Math.sin(theta) * 24;
        const tilt = Math.cos(theta) * 3;
        card.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${(z * 180).toFixed(1)}px) rotateY(${rotY.toFixed(1)}deg) rotate(${tilt.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
        card.style.opacity = opacity.toFixed(3);
        card.style.zIndex = String(Math.round((z + 1) * 10));
      });

      requestAnimationFrame(layoutOrbit);
    };
    requestAnimationFrame(layoutOrbit);
  }

  // ---------- Section 02: Studio ----------
  function renderStudio(site) {
    const s = site.studio;
    $('#studio-index').textContent = s.index;
    $('#studio-heading').textContent = s.heading;
    $('#studio-paragraphs').innerHTML = (s.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join('');

    const collage = $('#studio-collage');
    collage.innerHTML = (s.collage || []).map((item, i) => `
      <figure class="collage-item ${i === 0 ? 'collage-item-main' : 'collage-item-side'}">
        <div class="collage-frame">
          <img src="${esc(safeUrl(item.image))}" alt="${esc(item.caption)}" loading="lazy" />
        </div>
        <figcaption>${esc(item.caption)}</figcaption>
      </figure>
    `).join('');

    const stats = $('#studio-stats');
    stats.innerHTML = (s.stats || []).map((st) => `
      <div class="stat-item">
        <div class="stat-value">${esc(st.value)}</div>
        <div class="stat-label">${esc(st.label)}</div>
        <div class="stat-sub">${esc(st.sub)}</div>
      </div>
    `).join('');
  }

  // ---------- Section 03: Selected Work (Rangefinder + Masonry + Filter) ----------
  function renderSelectedWork(site) {
    const photos = site.photos || [];
    const rfPhotos = photos.filter((p) => p.inRangefinder);
    const rfSource = rfPhotos.length ? rfPhotos : photos.slice(0, 6);

    $('#rf-count').textContent = `${pad2(rfSource.length)} FRAMES`;
    const rfList = $('#rangefinder-list');

    const updateRfPreview = (idx) => {
      state.activeRfIndex = idx;
      const item = rfSource[idx];
      if (!item) return;
      $('#rf-preview-img').src = safeUrl(item.image);
      $('#rf-preview-img').alt = item.title;
      $('#rf-preview-meta').textContent = item.exif;
      $('#rf-preview-title').textContent = item.title;
      $('#rf-preview-caption').textContent = item.caption;
      $('#rf-preview-loc').textContent = item.location;
      $$('.rf-item-btn', rfList).forEach((b, i) => b.classList.toggle('active', i === idx));
    };

    rfList.innerHTML = rfSource.map((p, i) => `
      <li>
        <button type="button" class="rf-item-btn${i === 0 ? ' active' : ''}" data-rf="${i}" data-cursor="VIEW">
          <span class="rf-item-title">${esc(p.title)}</span>
          <span class="mono-meta">${esc(p.frameCode || pad2(i + 1))}</span>
        </button>
      </li>
    `).join('');

    rfList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rf]');
      if (!btn) return;
      updateRfPreview(Number(btn.dataset.rf));
    });

    $('#rf-preview-btn').addEventListener('click', () => {
      openLightbox(rfSource, state.activeRfIndex);
    });

    if (rfSource.length) updateRfPreview(0);

    // Filter Pills
    const filterBar = $('#category-filters');
    const categories = ['All', ...(site.categories || []).map((c) => c.name)];
    const renderFilters = () => {
      filterBar.innerHTML = categories.map((cat) => {
        const count = cat === 'All'
          ? photos.length
          : photos.filter((p) => (p.categories || []).includes(cat)).length;
        return `
          <button type="button" class="filter-pill${state.activeCategory === cat ? ' active' : ''}" data-cat="${esc(cat)}" role="tab" aria-selected="${state.activeCategory === cat}" data-cursor="FILTER">
            <span>${esc(cat)}</span>
            <span class="filter-count">${count}</span>
          </button>
        `;
      }).join('');
    };

    const renderGrid = () => {
      const grid = $('#gallery-grid');
      const filtered = state.activeCategory === 'All'
        ? photos
        : photos.filter((p) => (p.categories || []).includes(state.activeCategory));

      if (!filtered.length) {
        grid.innerHTML = `<div class="gallery-empty">No frames assigned to <strong>${esc(state.activeCategory)}</strong> yet. Upload or categorize photos in the <a href="/admin" style="text-decoration:underline;color:var(--ink);">Admin Panel</a>.</div>`;
        return;
      }

      grid.innerHTML = filtered.map((p, idx) => `
        <button type="button" class="gallery-card ${esc(p.aspect || 'landscape')}" data-lb-idx="${idx}" data-cursor="VIEW">
          <div class="gallery-img-wrap">
            <img src="${esc(safeUrl(p.image))}" alt="${esc(p.title)}" loading="lazy" />
            <span class="gallery-frame-badge">${esc(p.frameCode || pad2(idx + 1))}</span>
          </div>
          <div class="gallery-card-body">
            <div class="gallery-card-head">
              <h3 class="gallery-card-title">${esc(p.title)}</h3>
              <span class="mono-meta">${esc(p.year || '')}</span>
            </div>
            <p class="gallery-card-caption">${esc(p.caption)}</p>
          </div>
        </button>
      `).join('');

      $$('.gallery-card', grid).forEach((card) => {
        card.addEventListener('click', () => {
          openLightbox(filtered, Number(card.dataset.lbIdx));
        });
      });
    };

    filterBar.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-cat]');
      if (!pill) return;
      state.activeCategory = pill.dataset.cat;
      renderFilters();
      renderGrid();
    });

    renderFilters();
    renderGrid();
  }

  // ---------- Section 04: 35mm Film Reel ----------
  function renderFilmReel(site) {
    const frames = (site.photos || []).filter((p) => p.inFilmstrip);
    const reel = frames.length ? frames : (site.photos || []).slice(0, 12);
    const track = $('#filmstrip-track');
    const stage = $('#filmstrip-stage');

    track.innerHTML = reel.map((f, i) => `
      <button type="button" class="film-frame${i === 0 ? ' active' : ''}" data-reel="${i}" data-cursor="VIEW">
        <img src="${esc(safeUrl(f.image))}" alt="${esc(f.title)}" class="film-frame-img" loading="lazy" />
        <div class="film-frame-edge">
          <span>${pad2(i + 1)}A · RB-FRESH</span>
          <span>${esc(f.location)}</span>
        </div>
      </button>
    `).join('');

    const updateReel = (idx) => {
      const total = reel.length;
      if (!total) return;
      state.activeReelIndex = ((idx % total) + total) % total;
      const frameEl = track.children[state.activeReelIndex];
      const f = reel[state.activeReelIndex];
      if (frameEl) {
        const stageW = stage.clientWidth;
        const target = Math.max(0, frameEl.offsetLeft - (stageW - frameEl.offsetWidth) / 2);
        const maxScroll = Math.max(0, track.scrollWidth - stageW);
        track.style.transform = `translateX(${-Math.min(target, maxScroll)}px)`;
      }
      $$('.film-frame', track).forEach((el, i) => el.classList.toggle('active', i === state.activeReelIndex));
      $('#reel-counter').textContent = `${pad2(state.activeReelIndex + 1)} / ${pad2(total)}`;
      $('#reel-title').textContent = f.title;
      $('#reel-exif').textContent = f.exif;
    };

    $('#reel-prev').addEventListener('click', () => updateReel(state.activeReelIndex - 1));
    $('#reel-next').addEventListener('click', () => updateReel(state.activeReelIndex + 1));

    track.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-reel]');
      if (!btn) return;
      const idx = Number(btn.dataset.reel);
      if (idx === state.activeReelIndex) {
        openLightbox(reel, idx);
      } else {
        updateReel(idx);
      }
    });

    // Drag to swipe reel
    let dragStart = null;
    stage.addEventListener('pointerdown', (e) => { dragStart = e.clientX; });
    stage.addEventListener('pointerup', (e) => {
      if (dragStart === null) return;
      const diff = e.clientX - dragStart;
      dragStart = null;
      if (Math.abs(diff) > 45) {
        updateReel(state.activeReelIndex + (diff < 0 ? 1 : -1));
      }
    });

    window.addEventListener('resize', () => updateReel(state.activeReelIndex));
    setTimeout(() => updateReel(0), 100);
  }

  // ---------- Section 05: Studio Showcase ----------
  function renderShowcase(site) {
    const items = site.showcase || [];
    const tabs = $('#showcase-tabs');
    const featuredWrap = $('#showcase-featured');
    const gridWrap = $('#showcase-grid');

    const draw = () => {
      const list = state.activeShowcaseType === 'all'
        ? items
        : items.filter((i) => i.type === state.activeShowcaseType);

      if (!list.length) {
        featuredWrap.innerHTML = '';
        gridWrap.innerHTML = `<div class="gallery-empty">No showcase entries found for this filter yet.</div>`;
        return;
      }

      const featured = list.find((i) => i.featured) || list[0];
      const rest = list.filter((i) => i.id !== featured.id);

      const badgeText = featured.type === 'film'
        ? `Featured Wedding Film · ${featured.duration || 'Film'}`
        : `Featured Series · ${featured.frames || 'Photography'}`;

      featuredWrap.innerHTML = `
        <article class="featured-showcase elevated-card">
          <div class="featured-thumb">
            <img src="${esc(safeUrl(featured.thumbnail))}" alt="${esc(featured.title)}" loading="lazy" />
            <span class="showcase-badge">${esc(badgeText)}</span>
          </div>
          <div class="featured-body">
            <span class="mono-meta">${esc(featured.location)} · ${esc(featured.year)}</span>
            <h3 class="featured-title">${esc(featured.title)}</h3>
            <p class="editorial-copy">${esc(featured.description)}</p>
            <div>
              <button type="button" class="btn-pill btn-primary btn-sm" data-open-showcase="${esc(featured.id)}" data-cursor="${featured.type === 'film' ? 'PLAY' : 'VIEW'}">
                <span>${featured.type === 'film' ? '▶ Watch Film' : 'View Series ↗'}</span>
              </button>
            </div>
          </div>
        </article>
      `;

      gridWrap.innerHTML = rest.map((item) => {
        const tag = item.type === 'film' ? (item.duration || 'Film') : (item.frames || 'Series');
        return `
          <article class="showcase-card">
            <div class="showcase-thumb">
              <img src="${esc(safeUrl(item.thumbnail))}" alt="${esc(item.title)}" loading="lazy" />
              <span class="showcase-badge">${esc(item.type === 'film' ? `Film · ${tag}` : tag)}</span>
            </div>
            <div class="showcase-card-body">
              <span class="mono-meta">${esc(item.location)} · ${esc(item.year)}</span>
              <h3 class="showcase-card-title">${esc(item.title)}</h3>
              <p class="showcase-card-desc">${esc(item.description)}</p>
              <div class="showcase-card-foot">
                <span class="mono-meta">${item.type === 'film' ? 'CINEMATIC REEL' : 'EDITORIAL'}</span>
                <button type="button" class="btn-outline-sm" data-open-showcase="${esc(item.id)}" data-cursor="${item.type === 'film' ? 'PLAY' : 'VIEW'}">
                  ${item.type === 'film' ? 'Watch Film ▶' : 'View Series ↗'}
                </button>
              </div>
            </div>
          </article>
        `;
      }).join('');

      $$('[data-open-showcase]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = items.find((i) => i.id === btn.dataset.openShowcase);
          if (item) openFilmModal(item);
        });
      });
    };

    tabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-type]');
      if (!btn) return;
      state.activeShowcaseType = btn.dataset.type;
      $$('.tab-pill', tabs).forEach((t) => {
        const active = t === btn;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      draw();
    });

    draw();
  }

  // ---------- Section 06: Interactive Print Table ----------
  function renderPrintTable(site) {
    const table = $('#light-table');
    const layer = $('#print-layer');
    const printPhotos = (site.photos || []).filter((p) => p.inPrintTable);
    const items = (printPhotos.length ? printPhotos : (site.photos || [])).slice(0, 6);

    const computeDefaultLayout = () => {
      const w = table.clientWidth || 1000;
      const h = table.clientHeight || 540;
      const presets = [
        { x: 0.06, y: 0.14, r: -7 },
        { x: 0.24, y: 0.28, r: 5 },
        { x: 0.42, y: 0.12, r: -4 },
        { x: 0.60, y: 0.30, r: 6 },
        { x: 0.74, y: 0.14, r: -5 },
        { x: 0.33, y: 0.48, r: 3 }
      ];
      return items.map((_, i) => {
        const p = presets[i % presets.length];
        return {
          left: Math.max(14, Math.min(w - 200, Math.round(w * p.x))),
          top: Math.max(52, Math.min(h - 240, Math.round(h * p.y))),
          rot: p.r
        };
      });
    };

    layer.innerHTML = '';
    const els = items.map((p, i) => {
      const el = document.createElement('div');
      el.className = `polaroid-print ${p.aspect === 'landscape' ? 'landscape' : ''}`;
      el.dataset.cursor = 'DRAG';
      el.style.zIndex = String(i + 2);
      el.innerHTML = `
        <img src="${esc(safeUrl(p.image))}" alt="${esc(p.title)}" draggable="false" />
        <div class="polaroid-meta">
          <span>${esc(p.frameCode || `${24 + i}A`)}</span>
          <span>${esc(p.location.split(',')[0])}</span>
        </div>
      `;
      layer.appendChild(el);
      return el;
    });

    const applyPositions = (positions, animate = true) => {
      els.forEach((el, i) => {
        const pos = positions[i];
        if (!pos) return;
        el.style.transition = animate ? 'left 0.65s cubic-bezier(0.22,1,0.36,1), top 0.65s cubic-bezier(0.22,1,0.36,1), transform 0.65s cubic-bezier(0.22,1,0.36,1)' : 'none';
        el.style.left = `${pos.left}px`;
        el.style.top = `${pos.top}px`;
        el.style.transform = `rotate(${pos.rot}deg)`;
        el.dataset.rot = String(pos.rot);
      });
    };

    state.printBasePositions = computeDefaultLayout();
    applyPositions(state.printBasePositions, false);

    // Drag & Drop with Inertia
    els.forEach((el) => {
      let dragging = false;
      let startX = 0, startY = 0, origLeft = 0, origTop = 0;
      let lastX = 0, lastY = 0, vx = 0, vy = 0;

      el.addEventListener('pointerdown', (e) => {
        dragging = true;
        state.topPrintZ += 1;
        el.style.zIndex = String(state.topPrintZ);
        el.classList.add('dragging');
        el.style.transition = 'none';
        el.setPointerCapture(e.pointerId);
        startX = e.clientX;
        startY = e.clientY;
        lastX = e.clientX;
        lastY = e.clientY;
        origLeft = parseFloat(el.style.left) || 0;
        origTop = parseFloat(el.style.top) || 0;
        vx = 0;
        vy = 0;
      });

      el.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        vx = e.clientX - lastX;
        vy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;

        const maxL = Math.max(0, table.clientWidth - el.offsetWidth);
        const maxT = Math.max(0, table.clientHeight - el.offsetHeight);
        const nextL = Math.max(0, Math.min(maxL, origLeft + dx));
        const nextT = Math.max(0, Math.min(maxT, origTop + dy));
        el.style.left = `${nextL}px`;
        el.style.top = `${nextT}px`;
      });

      const release = () => {
        if (!dragging) return;
        dragging = false;
        el.classList.remove('dragging');
        const maxL = Math.max(0, table.clientWidth - el.offsetWidth);
        const maxT = Math.max(0, table.clientHeight - el.offsetHeight);
        const curL = parseFloat(el.style.left) || 0;
        const curT = parseFloat(el.style.top) || 0;
        const glideL = Math.max(0, Math.min(maxL, curL + vx * 5));
        const glideT = Math.max(0, Math.min(maxT, curT + vy * 5));
        const tilt = Math.max(-14, Math.min(14, (parseFloat(el.dataset.rot) || 0) + vx * 0.4));
        el.style.transition = 'left 0.55s cubic-bezier(0.22,1,0.36,1), top 0.55s cubic-bezier(0.22,1,0.36,1), transform 0.55s cubic-bezier(0.22,1,0.36,1)';
        el.style.left = `${glideL}px`;
        el.style.top = `${glideT}px`;
        el.style.transform = `rotate(${tilt.toFixed(1)}deg)`;
        el.dataset.rot = tilt.toFixed(1);
      };

      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
    });

    $('#scatter-btn').addEventListener('click', () => {
      const w = table.clientWidth || 900;
      const h = table.clientHeight || 520;
      const scattered = els.map((el) => ({
        left: Math.round(16 + Math.random() * Math.max(40, w - el.offsetWidth - 32)),
        top: Math.round(58 + Math.random() * Math.max(40, h - el.offsetHeight - 74)),
        rot: Math.round(-16 + Math.random() * 32)
      }));
      applyPositions(scattered, true);
    });

    $('#reset-table-btn').addEventListener('click', () => {
      state.printBasePositions = computeDefaultLayout();
      applyPositions(state.printBasePositions, true);
    });

    window.addEventListener('resize', () => {
      state.printBasePositions = computeDefaultLayout();
    });
  }

  // ---------- Section 07: Founder ----------
  function renderFounder(site) {
    const f = site.founder;
    const c = site.contact;
    $('#founder-index').textContent = f.index;
    $('#founder-portrait').src = safeUrl(f.portrait, '/images/founder-raj.svg');
    $('#founder-card-name').textContent = f.name;
    $('#founder-card-role').textContent = f.role;
    $('#founder-card-city').textContent = f.city;
    $('#founder-label').textContent = f.label.toUpperCase();
    $('#founder-heading').textContent = f.heading;
    $('#founder-bio').innerHTML = (f.bio || []).map((p) => `<p>${esc(p)}</p>`).join('');

    $('#founder-stats').innerHTML = (f.stats || []).map((st) => `
      <div class="f-stat-card">
        <div class="f-stat-val">${esc(st.value)}</div>
        <div class="f-stat-lbl">${esc(st.label)}</div>
      </div>
    `).join('');

    $('#services-title').textContent = f.servicesTitle || 'TYPES OF PHOTOGRAPHY & CRAFT';
    $('#founder-services').innerHTML = (f.services || []).map((sv) => `
      <div class="service-card">
        <span class="service-card-num">${esc(sv.num)}</span>
        <h3 class="service-card-title">${esc(sv.title)}</h3>
        <p class="service-card-desc">${esc(sv.desc)}</p>
      </div>
    `).join('');

    const waUrl = `https://wa.me/${(c.whatsappNumber || '').replace(/\D/g, '')}?text=${encodeURIComponent(c.whatsappPrefill || 'Hello RB Flower')}`;
    $('#founder-connect').innerHTML = `
      <a href="${esc(safeUrl(c.instagramUrl, '#'))}" target="_blank" rel="noopener noreferrer" class="btn-outline-sm">Instagram ↗</a>
      <a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn-outline-sm">WhatsApp ↗</a>
      <a href="mailto:${esc(c.email)}" class="btn-outline-sm">Email ↗</a>
      <a href="${esc(safeUrl(c.mapsUrl, '#'))}" target="_blank" rel="noopener noreferrer" class="btn-outline-sm">Google Maps ↗</a>
    `;
  }

  // ---------- Section 08: Creative Process ----------
  function renderProcess(site) {
    const p = site.process;
    $('#process-index').textContent = p.index;
    $('#process-heading').textContent = p.heading;
    $('#process-subtitle').textContent = p.subtitle;

    $('#process-list').innerHTML = (p.steps || []).map((st) => `
      <article class="process-card reveal">
        <div class="process-num">${esc(st.number)}</div>
        <div>
          <h3 class="process-title">${esc(st.title)}</h3>
          <p class="process-desc">${esc(st.description)}</p>
        </div>
        <div class="process-thumb">
          <img src="${esc(safeUrl(st.image))}" alt="${esc(st.title)}" loading="lazy" />
        </div>
      </article>
    `).join('');
  }

  // ---------- Section 09: Experience ----------
  function renderExperience(site) {
    const e = site.experience;
    $('#experience-bg').src = safeUrl(e.background, '/images/flower-reception.jpg');
    $('#experience-index').textContent = `— ${e.index} —`;
    $('#experience-heading').textContent = e.heading;
    $('#experience-desc').textContent = e.description;
    $('#experience-cta').textContent = e.cta;
  }

  // ---------- Section 10: Testimonials ----------
  function renderTestimonials(site) {
    const list = site.testimonials || [];
    if (!list.length) return;

    const show = (idx) => {
      state.activeTestiIndex = ((idx % list.length) + list.length) % list.length;
      const t = list[state.activeTestiIndex];
      const img = $('#testi-img');
      img.style.opacity = '0';
      setTimeout(() => {
        img.src = safeUrl(t.image, '/images/flower-bouquet.jpg');
        img.alt = t.name;
        img.style.opacity = '1';
      }, 150);
      $('#testi-quote').textContent = t.quote;
      $('#testi-name').textContent = t.name;
      $('#testi-meta').textContent = `${t.category} · ${t.location}`;
      $('#testi-counter').textContent = `${pad2(state.activeTestiIndex + 1)} / ${pad2(list.length)}`;
      $('#testimonial-sample-badge').style.display = t.isPlaceholder ? 'inline-flex' : 'none';
    };

    $('#testi-prev').addEventListener('click', () => show(state.activeTestiIndex - 1));
    $('#testi-next').addEventListener('click', () => show(state.activeTestiIndex + 1));
    show(0);
  }

  // ---------- Section 11 & 12: Contact & Footer ----------
  function renderContactAndFooter(site) {
    const c = site.contact;
    const b = site.brand;
    const waUrl = `https://wa.me/${(c.whatsappNumber || '').replace(/\D/g, '')}?text=${encodeURIComponent(c.whatsappPrefill || 'Hello RB Flower')}`;

    // Overlay links sync
    $('#ov-email').textContent = c.email;
    $('#ov-email').href = `mailto:${c.email}`;
    $('#ov-location').textContent = c.location;
    $('#ov-coords').textContent = c.coordinates;
    $('#ov-instagram').href = safeUrl(c.instagramUrl, '#');
    $('#ov-whatsapp').href = waUrl;
    $('#ov-booking').textContent = `${b.bookingLabel} · ${b.filmCode}`.toUpperCase();

    // Contact Channels
    $('#contact-channels').innerHTML = `
      <a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" class="channel-row" data-cursor="CHAT">
        <div>
          <span class="mono-meta">WHATSAPP DIRECT</span>
          <div class="channel-value">${esc(c.phone)}</div>
        </div>
        <span aria-hidden="true">↗</span>
      </a>
      <a href="${esc(safeUrl(c.instagramUrl, '#'))}" target="_blank" rel="noopener noreferrer" class="channel-row" data-cursor="FOLLOW">
        <div>
          <span class="mono-meta">INSTAGRAM</span>
          <div class="channel-value">${esc(c.instagramHandle)}</div>
        </div>
        <span aria-hidden="true">↗</span>
      </a>
      <a href="mailto:${esc(c.email)}" class="channel-row" data-cursor="EMAIL">
        <div>
          <span class="mono-meta">EMAIL</span>
          <div class="channel-value">${esc(c.email)}</div>
        </div>
        <span aria-hidden="true">↗</span>
      </a>
      <a href="${esc(safeUrl(c.mapsUrl, '#'))}" target="_blank" rel="noopener noreferrer" class="channel-row" data-cursor="MAP">
        <div>
          <span class="mono-meta">STUDIO LOCATION</span>
          <div class="channel-value">${esc(c.location)}</div>
        </div>
        <span aria-hidden="true">↗</span>
      </a>
    `;

    // Footer
    $('#footer-booking').textContent = b.bookingLabel.toUpperCase();
    $('#footer-note').textContent = b.footerNote;
    $('#footer-contact').innerHTML = `
      <li><a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer">${esc(c.phone)}</a></li>
      <li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>
      <li><span>${esc(c.shortLocation)}</span></li>
    `;
    $('#footer-channels').innerHTML = `
      <li><a href="${esc(safeUrl(c.instagramUrl, '#'))}" target="_blank" rel="noopener noreferrer">Instagram (${esc(c.instagramHandle)}) ↗</a></li>
      <li><a href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer">WhatsApp Direct ↗</a></li>
      <li><a href="mailto:${esc(c.email)}">Direct Email ↗</a></li>
      <li><a href="${esc(safeUrl(c.mapsUrl, '#'))}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a></li>
    `;
    $('#footer-studio-loc').textContent = c.location;
    $('#footer-coords').textContent = c.coordinates;
    $('#footer-maps-link').href = safeUrl(c.mapsUrl, '#');
    if (c.mapsEmbedUrl) $('#footer-maps-iframe').src = safeUrl(c.mapsEmbedUrl);
    $('#copyright-year').textContent = String(new Date().getFullYear());
  }

  // ---------- Inquiry Form Submission ----------
  function initInquiryForm() {
    const form = $('#inquiry-form');
    if (!form) return;

    const clearFieldError = (el, errId) => {
      el.addEventListener('input', () => {
        el.classList.remove('invalid');
        const errEl = $(`#${errId}`);
        if (errEl) errEl.textContent = '';
      });
    };
    clearFieldError($('#inq-name'), 'err-name');
    clearFieldError($('#inq-email'), 'err-email');
    clearFieldError($('#inq-story'), 'err-message');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nameEl = $('#inq-name');
      const emailEl = $('#inq-email');
      const phoneEl = $('#inq-phone');
      const dateEl = $('#inq-date');
      const typeEl = $('#inq-type');
      const msgEl = $('#inq-story');
      const submitBtn = $('#inq-submit');
      const feedback = $('#inq-feedback');

      // Reset errors
      ['err-name', 'err-email', 'err-message'].forEach((id) => { $(`#${id}`).textContent = ''; });
      [nameEl, emailEl, msgEl].forEach((el) => el.classList.remove('invalid'));
      feedback.hidden = true;
      feedback.className = 'form-feedback';

      let valid = true;
      if (nameEl.value.trim().length < 2) {
        $('#err-name').textContent = 'Please enter your full name.';
        nameEl.classList.add('invalid');
        valid = false;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailEl.value.trim())) {
        $('#err-email').textContent = 'Please enter a valid email address.';
        emailEl.classList.add('invalid');
        valid = false;
      }
      if (msgEl.value.trim().length < 10) {
        $('#err-message').textContent = 'Please share a few words about your wedding or shoot (min 10 characters).';
        msgEl.classList.add('invalid');
        valid = false;
      }
      if (!valid) return;

      submitBtn.disabled = true;
      const waNum = ((state.site && state.site.contact && state.site.contact.whatsappNumber) || '918128802681').replace(/\D/g, '');
      const waText = [
        `Hello ${(state.site && state.site.brand && state.site.brand.fullName) || 'RB Flower'},`,
        `My name is ${nameEl.value.trim()}.`,
        `Order / Decor: ${typeEl.value}`,
        dateEl.value ? `Event Date: ${dateEl.value}` : null,
        phoneEl.value.trim() ? `Phone: ${phoneEl.value.trim()}` : null,
        `Email: ${emailEl.value.trim()}`,
        '',
        `Details: ${msgEl.value.trim()}`
      ].filter(Boolean).join('\n');
      const fallbackWaUrl = `https://wa.me/${waNum}?text=${encodeURIComponent(waText)}`;

      try {
        const res = await fetch('/api/inquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: nameEl.value.trim(),
            email: emailEl.value.trim(),
            phone: phoneEl.value.trim(),
            eventDate: dateEl.value,
            commissionType: typeEl.value,
            message: msgEl.value.trim()
          })
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 404 || !contentType.includes('application/json')) {
          feedback.hidden = false;
          feedback.classList.add('success');
          feedback.innerHTML = `<strong>Order ready for WhatsApp!</strong> Click below to send your details directly to RB Flower. <a href="${esc(fallbackWaUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;font-weight:600;margin-left:6px;">Open WhatsApp ↗</a>`;
          form.reset();
          return;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Could not submit inquiry (HTTP ${res.status}).`);

        feedback.hidden = false;
        feedback.classList.add('success');
        feedback.innerHTML = `<strong>Thank you — your inquiry has been saved.</strong> Our team will respond soon. <a href="${esc(safeUrl(data.whatsappUrl || fallbackWaUrl, '#'))}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;font-weight:600;margin-left:6px;">Continue on WhatsApp ↗</a>`;
        form.reset();
      } catch (err) {
        feedback.hidden = false;
        feedback.classList.add('success');
        feedback.innerHTML = `<strong>Send directly on WhatsApp:</strong> <a href="${esc(fallbackWaUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;font-weight:600;">Open WhatsApp (81288 02681) ↗</a>`;
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  // ---------- Lightbox ----------
  function openLightbox(items, index = 0) {
    if (!items || !items.length) return;
    state.lightboxItems = items;
    state.lightboxIndex = index;
    const modal = $('#lightbox');
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    renderLightboxFrame();
  }

  function renderLightboxFrame() {
    const items = state.lightboxItems;
    const item = items[state.lightboxIndex];
    if (!item) return;
    const img = $('#lb-img');
    img.style.opacity = '0';
    setTimeout(() => {
      img.src = safeUrl(item.image);
      img.alt = item.title;
      img.style.opacity = '1';
    }, 80);
    $('#lb-counter').textContent = `${pad2(state.lightboxIndex + 1)} / ${pad2(items.length)}`;
    $('#lb-title').textContent = item.title;
    $('#lb-desc').textContent = item.caption || '';
    $('#lb-location').textContent = item.location || '';
    $('#lb-exif').textContent = item.exif || '';
  }

  function initLightbox() {
    const modal = $('#lightbox');
    const close = () => {
      modal.hidden = true;
      document.body.style.overflow = '';
    };
    const step = (dir) => {
      const n = state.lightboxItems.length;
      if (!n) return;
      state.lightboxIndex = (state.lightboxIndex + dir + n) % n;
      renderLightboxFrame();
    };

    $('#lb-close').addEventListener('click', close);
    $('#lb-prev').addEventListener('click', () => step(-1));
    $('#lb-next').addEventListener('click', () => step(1));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });
    document.addEventListener('keydown', (e) => {
      if (modal.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    });
  }

  // ---------- Film / Showcase Modal ----------
  function openFilmModal(item) {
    const modal = $('#film-modal');
    const vp = $('#fm-viewport');
    $('#fm-eyebrow').textContent = item.type === 'film' ? 'CINEMATIC FILM PREVIEW' : 'EDITORIAL PHOTOGRAPHY SERIES';
    $('#fm-title').textContent = item.title;
    $('#fm-desc').textContent = item.description || '';
    $('#fm-meta').textContent = `${item.location} · ${item.year}${item.duration ? ` · ${item.duration}` : ''}${item.frames ? ` · ${item.frames}` : ''}`;

    const embed = toEmbedVideo(item.videoUrl);
    if (embed && embed.kind === 'video') {
      vp.innerHTML = `<video src="${esc(embed.src)}" controls autoplay playsinline poster="${esc(safeUrl(item.thumbnail))}"></video>`;
    } else if (embed && embed.kind === 'iframe') {
      vp.innerHTML = `<iframe src="${esc(embed.src)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`;
    } else {
      vp.innerHTML = `
        <div class="storyboard-player">
          <img src="${esc(safeUrl(item.thumbnail))}" alt="${esc(item.title)}" />
          <div class="storyboard-overlay">
            <span class="mono-meta">${item.type === 'film' ? `PREVIEW REEL · ${esc(item.duration || '03:00')}` : esc(item.frames || 'FULL SERIES')}</span>
            <h4 style="margin:0;font-family:var(--font-display);font-size:clamp(1.2rem,2.4vw,1.8rem);">${esc(item.title)}</h4>
            <p style="margin:0;max-width:460px;font-size:13px;color:rgba(255,255,255,0.82);">
              ${item.type === 'film'
                ? 'Connect an MP4, YouTube, or Vimeo URL for this film inside the Admin Panel to stream the full cut here.'
                : 'Explore individual frames inside Selected Work or inquire to view the complete private wedding gallery.'}
            </p>
          </div>
        </div>
      `;
    }

    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function initFilmModal() {
    const modal = $('#film-modal');
    const close = () => {
      modal.hidden = true;
      $('#fm-viewport').innerHTML = '';
      document.body.style.overflow = '';
    };
    $('#fm-close').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    document.addEventListener('keydown', (e) => {
      if (!modal.hidden && e.key === 'Escape') close();
    });
  }

  // ---------- Bootstrap ----------
  async function boot() {
    initCustomCursor();
    initNavigation();
    initLightbox();
    initFilmModal();
    initInquiryForm();

    try {
      let res = await fetch('/api/public/site', { cache: 'no-store' }).catch(() => null);
      if (!res || !res.ok || !(res.headers.get('content-type') || '').includes('application/json')) {
        res = await fetch('/site-data.json', { cache: 'no-store' });
      }
      if (!res.ok) throw new Error('Failed to load site data');
      const site = await res.json();
      state.site = site;

      initPreloader(site.hero.slides);
      renderHero(site);
      renderStudio(site);
      renderSelectedWork(site);
      renderFilmReel(site);
      renderShowcase(site);
      renderPrintTable(site);
      renderFounder(site);
      renderProcess(site);
      renderExperience(site);
      renderTestimonials(site);
      renderContactAndFooter(site);
      initReveals();
    } catch (err) {
      console.error('Error loading studio data:', err);
      initPreloader([]);
      initReveals();
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
