(() => {
  'use strict';

  const DRAFT_KEY = 'rb_flower_v2_draft';
  const SUPA_LS_KEY = 'rb_flower_supabase_cfg';

  const state = {
    mode: 'draft', // 'supabase' | 'node' | 'draft'
    sb: null,
    user: null,
    data: null,
    orders: [],
    view: 'overview'
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => {
    const d = document.createElement('div');
    d.textContent = v == null ? '' : String(v);
    return d.innerHTML;
  };
  const uid = (p = 'id') => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  function toast(msg, err = false) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('err', err);
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.hidden = true; }, 3400);
  }

  function getSupaCfg() {
    const base = window.RB_SUPABASE_CONFIG || {};
    let ls = {};
    try { ls = JSON.parse(localStorage.getItem(SUPA_LS_KEY) || '{}'); } catch {}
    return {
      url: (base.url || ls.url || '').trim(),
      anonKey: (base.anonKey || ls.anonKey || '').trim(),
      tableSite: base.tableSite || 'rb_flower_site',
      tableOrders: base.tableOrders || 'rb_flower_orders',
      storageBucket: base.storageBucket || 'rb-flowers'
    };
  }

  // ---------- Unified Data & Upload Adapters ----------
  async function loadBaseJson() {
    const res = await fetch('/site-data-v2.json', { cache: 'no-store' });
    return res.json();
  }

  async function loadAllData() {
    if (state.mode === 'supabase' && state.sb) {
      const cfg = getSupaCfg();
      const { data: row } = await state.sb.from(cfg.tableSite).select('data').eq('id', 'main').maybeSingle();
      state.data = (row && row.data && row.data.brand) ? row.data : await loadBaseJson();
      const { data: ords } = await state.sb.from(cfg.tableOrders).select('*').order('created_at', { ascending: false });
      state.orders = (ords || []).map((o) => ({
        id: o.id,
        fullName: o.full_name,
        email: o.email || '',
        phone: o.phone || '',
        eventDate: o.event_date || '',
        orderType: o.order_type || '',
        message: o.message || '',
        status: o.status || 'New',
        createdAt: o.created_at
      }));
    } else if (state.mode === 'node') {
      const r = await fetch('/api/v2/site', { cache: 'no-store' });
      state.data = r.ok ? await r.json() : await loadBaseJson();
      const ro = await fetch('/api/admin/inquiries', { credentials: 'same-origin' });
      const rawOrds = ro.ok ? await ro.json() : [];
      state.orders = (rawOrds || []).map((o) => ({
        id: o.id,
        fullName: o.fullName,
        email: o.email || '',
        phone: o.phone || '',
        eventDate: o.eventDate || '',
        orderType: o.commissionType || '',
        message: o.message || '',
        status: o.status || 'New',
        createdAt: o.createdAt
      }));
    } else {
      try {
        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
        state.data = (draft && draft.brand) ? draft : await loadBaseJson();
      } catch {
        state.data = await loadBaseJson();
      }
      state.orders = [];
    }
    updateOrderBadge();
  }

  function updateOrderBadge() {
    const newCount = state.orders.filter((o) => o.status === 'New').length;
    const b = $('#ord-badge');
    b.textContent = String(newCount);
    b.hidden = newCount === 0;
  }

  async function saveSiteData() {
    if (state.mode === 'supabase' && state.sb) {
      const cfg = getSupaCfg();
      const { error } = await state.sb.from(cfg.tableSite).upsert({
        id: 'main',
        data: state.data,
        updated_at: new Date().toISOString()
      });
      if (error) return toast(`Cloud save failed: ${error.message}`, true);
      toast('Saved LIVE to Supabase! Refresh website to see updates.');
      return;
    }
    if (state.mode === 'node') {
      const res = await fetch('/api/admin/v2/site', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.data)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return toast(json.error || 'Save failed', true);
      toast('Saved to public/site-data-v2.json!');
      return;
    }
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(state.data));
      toast('Saved to browser draft! Click "View Site ↗" to preview.');
    } catch {
      toast('Draft too large for browser storage. Connect Supabase or Export JSON.', true);
    }
  }

  async function uploadImage(file) {
    if (state.mode === 'supabase' && state.sb) {
      const cfg = getSupaCfg();
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `rb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const { error } = await state.sb.storage.from(cfg.storageBucket).upload(path, file, { upsert: false, contentType: file.type || 'image/jpeg' });
      if (error) throw new Error(error.message);
      const { data } = state.sb.storage.from(cfg.storageBucket).getPublicUrl(path);
      return data.publicUrl;
    }
    if (state.mode === 'node') {
      const fd = new FormData();
      fd.append('image', file);
      const res = await fetch('/api/admin/upload', { method: 'POST', credentials: 'same-origin', body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Upload failed');
      return json.url;
    }
    // Draft mode: small compressed preview or reject huge files
    if (file.size > 400 * 1024) {
      throw new Error('Connect Supabase (Cloud Setup) to upload full-size images live, or paste an image URL.');
    }
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = () => reject(new Error('Could not read file'));
      fr.readAsDataURL(file);
    });
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'site-data-v2.json';
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Downloaded site-data-v2.json');
  }

  // ---------- Auth & Boot ----------
  function showAuth(kind, msg = '') {
    $('#auth-wrap').hidden = false;
    $('#admin-shell').hidden = true;
    $('#setup-form').hidden = kind !== 'setup';
    $('#login-form').hidden = kind !== 'login';
    $('#auth-extra').innerHTML = '';

    if (kind === 'setup') {
      $('#auth-badge').textContent = 'FIRST-RUN LOCAL SETUP';
      $('#auth-title').textContent = 'Create RB Flower Admin';
      $('#auth-desc').textContent = 'Create your local backend admin password once. Setup locks permanently afterward.';
    } else if (state.mode === 'supabase') {
      $('#auth-badge').textContent = '🔒 SUPABASE CLOUD AUTH';
      $('#auth-title').textContent = 'RB Flower Cloud Login';
      $('#auth-desc').textContent = msg || 'Sign in with your Supabase Admin email & password to publish instant live updates.';
      $('#auth-extra').innerHTML = `<button type="button" class="btn btn-outline btn-sm" id="clear-supa-auth">Disconnect Supabase Config</button>`;
      $('#clear-supa-auth').onclick = () => { localStorage.removeItem(SUPA_LS_KEY); location.reload(); };
    } else {
      $('#auth-badge').textContent = '🔒 PROTECTED LOGIN';
      $('#auth-title').textContent = 'RB Flower Admin Sign In';
      $('#auth-desc').textContent = msg || 'Sign in to manage all 12 sections of RB Flower.';
    }
  }

  async function enterShell() {
    $('#auth-wrap').hidden = true;
    $('#admin-shell').hidden = false;

    const dot = $('#mode-dot');
    const lbl = $('#mode-label');
    const usr = $('#mode-user');
    const lo = $('#logout-btn');
    const vs = $('#view-site-link');

    if (state.mode === 'supabase') {
      dot.className = 'mode-dot live';
      lbl.textContent = 'Supabase Cloud (Live)';
      usr.textContent = state.user?.email || '';
      lo.hidden = false;
      vs.href = '/';
    } else if (state.mode === 'node') {
      dot.className = 'mode-dot live';
      lbl.textContent = 'Local Server (Live)';
      usr.textContent = state.user?.email || '';
      lo.hidden = false;
      vs.href = '/';
    } else {
      dot.className = 'mode-dot';
      lbl.textContent = 'Draft Mode (Offline)';
      usr.textContent = 'Connect Supabase for live sync';
      lo.hidden = true;
      vs.href = '/?preview=draft';
    }

    await loadAllData();
    renderView();
  }

  async function boot() {
    // Wire password eye buttons
    $$('[data-eye]').forEach((b) => {
      b.onclick = () => {
        const inp = document.getElementById(b.dataset.eye);
        inp.type = inp.type === 'password' ? 'text' : 'password';
      };
    });

    $('#modal-close').onclick = closeModal;
    $('#modal-bg').addEventListener('click', (e) => { if (e.target === $('#modal-bg')) closeModal(); });
    $('#mobile-menu-btn').onclick = () => $('#sidebar').classList.toggle('open');
    $('#btn-export-json').onclick = exportJson;
    $('#btn-save-all').onclick = saveSiteData;
    $('#side-nav').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-view]');
      if (!btn) return;
      state.view = btn.dataset.view;
      $$('.nav-btn').forEach((n) => n.classList.toggle('active', n === btn));
      $('#sidebar').classList.remove('open');
      renderView();
    });

    $('#logout-btn').onclick = async () => {
      if (state.mode === 'supabase' && state.sb) await state.sb.auth.signOut();
      if (state.mode === 'node') await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      location.reload();
    };

    $('#setup-form').onsubmit = async (e) => {
      e.preventDefault();
      $('#su-err').hidden = true;
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: $('#su-name').value.trim(), email: $('#su-email').value.trim(), password: $('#su-pw').value })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { $('#su-err').textContent = json.error || 'Setup failed'; $('#su-err').hidden = false; return; }
      state.user = json.user;
      await enterShell();
    };

    $('#login-form').onsubmit = async (e) => {
      e.preventDefault();
      $('#li-err').hidden = true;
      const email = $('#li-email').value.trim();
      const password = $('#li-pw').value;
      if (state.mode === 'supabase' && state.sb) {
        const { data, error } = await state.sb.auth.signInWithPassword({ email, password });
        if (error) { $('#li-err').textContent = error.message; $('#li-err').hidden = false; return; }
        state.user = data.user;
        await enterShell();
        return;
      }
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { $('#li-err').textContent = json.error || 'Invalid credentials'; $('#li-err').hidden = false; return; }
      state.user = json.user;
      await enterShell();
    };

    // 1. Check Supabase Cloud config first
    const cfg = getSupaCfg();
    if (cfg.url && cfg.anonKey && window.supabase?.createClient) {
      try {
        state.mode = 'supabase';
        state.sb = window.supabase.createClient(cfg.url, cfg.anonKey);
        const { data } = await state.sb.auth.getSession();
        if (data?.session?.user) {
          state.user = data.session.user;
          return enterShell();
        }
        return showAuth('login');
      } catch {}
    }

    // 2. Check Local Node.js backend (only if not on static host)
    const isStaticHost = location.hostname.endsWith('netlify.app') || location.hostname.endsWith('github.io');
    if (!isStaticHost) {
      try {
        const res = await fetch('/api/auth/status', { credentials: 'same-origin', cache: 'no-store' });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          state.mode = 'node';
          const st = await res.json();
          if (st.setupRequired) return showAuth('setup');
          if (st.authenticated) { state.user = st.user; return enterShell(); }
          return showAuth('login');
        }
      } catch {}
    }

    // 3. Fallback: Static Preview / Draft Editor (lets user test editing + connect Supabase)
    state.mode = 'draft';
    return enterShell();
  }

  // ---------- Helpers for Modals & Image Picker ----------
  function openModal(title, html) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = html;
    $('#modal-bg').hidden = false;
  }
  function closeModal() {
    $('#modal-bg').hidden = true;
    $('#modal-body').innerHTML = '';
  }

  function wireUpload(fileId, inputId, thumbId, statusId) {
    const fileEl = $(`#${fileId}`);
    if (!fileEl) return;
    fileEl.onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const st = $(`#${statusId}`);
      st.textContent = 'Uploading...';
      try {
        const url = await uploadImage(f);
        $(`#${inputId}`).value = url;
        if (thumbId && $(`#${thumbId}`)) $(`#${thumbId}`).src = url;
        st.textContent = 'Uploaded ✓';
      } catch (err) {
        st.textContent = err.message;
      }
    };
  }

  function imgFieldHtml(id, label, val) {
    return `
      <div class="field">
        <label>${label}</label>
        <div class="upload-row">
          <img id="${id}-thumb" src="${esc(val || '/images/rb-logo-gold.svg')}" class="preview-thumb" alt="preview" />
          <div style="flex:1;min-width:180px">
            <input type="file" id="${id}-file" accept="image/*" />
            <div id="${id}-stat" class="mono" style="color:var(--gold);margin-top:4px"></div>
          </div>
        </div>
        <input id="${id}" type="text" value="${esc(val || '')}" placeholder="/images/... or https://..." />
      </div>
    `;
  }

  // ---------- View Router ----------
  function renderView() {
    const titles = {
      overview: 'Overview',
      brand: 'Brand, Announcement Bar & SEO',
      hero: '01 · Hero & Ticker',
      about: '02 · About & Stats',
      catalog: '03 · Flower Catalog & Categories',
      showcase: '04 · Mandap Showcase & Reels',
      packages: '06–07 · Packages & Why Choose Us',
      founder: '08–09 · Founder & Process',
      palettes: '10 · Wedding Color Palettes',
      reviews: '11 · Client Reviews & FAQ',
      orders: '12 · Orders Inbox',
      cloud: 'Cloud Setup (Supabase) & Backup'
    };
    $('#view-title').textContent = titles[state.view] || 'Admin';
    const root = $('#view-body');
    const draftBanner = state.mode === 'draft'
      ? `<div class="banner-note"><div><strong style="color:var(--gold-light)">Draft Preview Mode:</strong> Changes save to your browser only right now. Connect free <strong>Supabase</strong> so edits from your phone go live immediately on <code>rb-flower.netlify.app</code>!</div><button type="button" class="btn btn-gold btn-sm" id="jump-cloud">Setup Supabase →</button></div>`
      : '';

    const map = {
      overview: () => viewOverview(root, draftBanner),
      brand: () => viewBrand(root, draftBanner),
      hero: () => viewHero(root, draftBanner),
      about: () => viewAbout(root, draftBanner),
      catalog: () => viewCatalog(root, draftBanner),
      showcase: () => viewShowcase(root, draftBanner),
      packages: () => viewPackages(root, draftBanner),
      founder: () => viewFounder(root, draftBanner),
      palettes: () => viewPalettes(root, draftBanner),
      reviews: () => viewReviews(root, draftBanner),
      orders: () => viewOrders(root, draftBanner),
      cloud: () => viewCloud(root)
    };
    (map[state.view] || map.overview)();
    const jc = $('#jump-cloud');
    if (jc) jc.onclick = () => {
      state.view = 'cloud';
      $$('.nav-btn').forEach((n) => n.classList.toggle('active', n.dataset.view === 'cloud'));
      renderView();
    };
  }

  // ---------- 1. Overview ----------
  function viewOverview(root, banner) {
    const d = state.data;
    root.innerHTML = `${banner}
      <div class="kpi-grid">
        <div class="kpi"><span class="mono" style="color:var(--gold)">Flower Catalog</span><div class="kpi-val">${(d.catalog || []).length}</div></div>
        <div class="kpi"><span class="mono" style="color:var(--gold)">Hero Slides</span><div class="kpi-val">${(d.hero?.slides || []).length}</div></div>
        <div class="kpi"><span class="mono" style="color:var(--gold)">Mandap / Reels</span><div class="kpi-val">${(d.showcase || []).length}</div></div>
        <div class="kpi"><span class="mono" style="color:var(--gold)">Packages</span><div class="kpi-val">${(d.packages || []).length}</div></div>
        <div class="kpi"><span class="mono" style="color:var(--gold)">Reviews</span><div class="kpi-val">${(d.reviews || []).length}</div></div>
        <div class="kpi"><span class="mono" style="color:var(--gold)">Orders Inbox</span><div class="kpi-val">${state.orders.length}</div></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Quick Edit Shortcuts</h3></div>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <button type="button" class="btn btn-gold" data-go="catalog">Edit Flower Prices &amp; Photos</button>
          <button type="button" class="btn btn-outline" data-go="hero">Edit Hero Banner</button>
          <button type="button" class="btn btn-outline" data-go="founder">Edit Founder (Raj Thesiya)</button>
          <button type="button" class="btn btn-outline" data-go="brand">Edit WhatsApp / Address / SEO</button>
          <button type="button" class="btn btn-outline" data-go="cloud">Connect Live Supabase</button>
        </div>
      </div>
      <div class="panel">
        <p style="margin:0;font-size:13.5px">Every single change made across any tab updates <code>site-data-v2.json</code>. Remember to click <strong style="color:var(--gold-light)">Save Changes</strong> in the top bar after editing.</p>
      </div>
    `;
    $$('[data-go]', root).forEach((b) => {
      b.onclick = () => {
        state.view = b.dataset.go;
        $$('.nav-btn').forEach((n) => n.classList.toggle('active', n.dataset.view === state.view));
        renderView();
      };
    });
  }

  // ---------- 2. Brand, Bar, Contact & SEO ----------
  function viewBrand(root, banner) {
    const d = state.data;
    const bar = d.meta.announcementBar || {};
    const seo = d.meta.seo || {};
    const c = d.contact;
    root.innerHTML = `${banner}
      <div class="panel">
        <div class="panel-head"><h3>Brand &amp; Announcement Bar</h3></div>
        <div class="grid-2">
          <div class="field"><label>Brand Name</label><input id="b-name" value="${esc(d.brand.name)}" /></div>
          <div class="field"><label>Header Subtitle</label><input id="b-sub" value="${esc(d.brand.subtitle)}" /></div>
        </div>
        ${imgFieldHtml('b-logo', 'Logo Image (SVG/PNG)', d.brand.logo)}
        <div class="grid-2">
          <div class="field"><label>Top Announcement Bar Text</label><input id="b-bartxt" value="${esc(bar.text || '')}" /></div>
          <div class="field"><label>Bar CTA Text &amp; Enabled</label>
            <div style="display:flex;gap:10px;align-items:center">
              <input id="b-barcta" value="${esc(bar.ctaText || '')}" />
              <label style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap;color:var(--ivory);margin:0"><input type="checkbox" id="b-baren" ${bar.enabled !== false ? 'checked' : ''} style="width:auto" /> Show</label>
            </div>
          </div>
        </div>
        <div class="field"><label>Announcement Bar Link</label><input id="b-barlink" value="${esc(bar.ctaLink || '')}" /></div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Contact, Address &amp; Maps</h3></div>
        <div class="grid-2">
          <div class="field"><label>Phone Display</label><input id="c-phone" value="${esc(c.phone)}" /></div>
          <div class="field"><label>WhatsApp Number (digits only)</label><input id="c-wa" value="${esc(c.whatsapp)}" /></div>
          <div class="field"><label>Email</label><input id="c-email" value="${esc(c.email)}" /></div>
          <div class="field"><label>Instagram Handle</label><input id="c-igh" value="${esc(c.instagramHandle)}" /></div>
        </div>
        <div class="field"><label>Instagram URL</label><input id="c-igu" value="${esc(c.instagramUrl)}" /></div>
        <div class="grid-2">
          <div class="field"><label>Full Shop Address</label><input id="c-addr" value="${esc(c.address)}" /></div>
          <div class="field"><label>Opening Hours</label><input id="c-hours" value="${esc(c.hours)}" /></div>
        </div>
        <div class="field"><label>Google Maps URL</label><input id="c-maps" value="${esc(c.mapsUrl)}" /></div>
        <div class="field"><label>Google Maps Embed URL</label><input id="c-mapse" value="${esc(c.mapsEmbedUrl)}" /></div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Google SEO Settings</h3></div>
        <div class="field"><label>SEO Page Title</label><input id="s-title" value="${esc(seo.title || '')}" /></div>
        <div class="field"><label>SEO Meta Description</label><textarea id="s-desc" rows="2">${esc(seo.description || '')}</textarea></div>
        <div class="field"><label>SEO Keywords</label><textarea id="s-kw" rows="2">${esc(seo.keywords || '')}</textarea></div>
        <button type="button" class="btn btn-gold" id="save-brand">Apply &amp; Save</button>
      </div>
    `;
    wireUpload('b-logo-file', 'b-logo', 'b-logo-thumb', 'b-logo-stat');
    $('#save-brand').onclick = async () => {
      d.brand.name = $('#b-name').value.trim();
      d.brand.subtitle = $('#b-sub').value.trim();
      d.brand.logo = $('#b-logo').value.trim();
      d.meta.announcementBar = { enabled: $('#b-baren').checked, text: $('#b-bartxt').value.trim(), ctaText: $('#b-barcta').value.trim(), ctaLink: $('#b-barlink').value.trim() };
      d.contact = {
        ...d.contact,
        phone: $('#c-phone').value.trim(),
        whatsapp: $('#c-wa').value.replace(/\D/g, ''),
        email: $('#c-email').value.trim(),
        instagramHandle: $('#c-igh').value.trim(),
        instagramUrl: $('#c-igu').value.trim(),
        address: $('#c-addr').value.trim(),
        hours: $('#c-hours').value.trim(),
        mapsUrl: $('#c-maps').value.trim(),
        mapsEmbedUrl: $('#c-mapse').value.trim()
      };
      d.meta.seo = { title: $('#s-title').value.trim(), description: $('#s-desc').value.trim(), keywords: $('#s-kw').value.trim() };
      await saveSiteData();
    };
  }

  // ---------- 3. Hero & Ticker ----------
  function viewHero(root, banner) {
    const h = state.data.hero;
    root.innerHTML = `${banner}
      <div class="panel">
        <div class="panel-head"><h3>Hero Copy &amp; Buttons</h3></div>
        <div class="field"><label>Eyebrow Badge</label><input id="h-eye" value="${esc(h.eyebrow)}" /></div>
        <div class="grid-2">
          <div class="field"><label>Main Headline</label><input id="h-head" value="${esc(h.heading)}" /></div>
          <div class="field"><label>Gold Italic Highlight Word</label><input id="h-hl" value="${esc(h.highlightWord || '')}" /></div>
        </div>
        <div class="field"><label>Subheading</label><textarea id="h-sub" rows="2">${esc(h.subheading)}</textarea></div>
        <div class="grid-2">
          <div class="field"><label>Primary Button</label><input id="h-c1" value="${esc(h.primaryCta)}" /></div>
          <div class="field"><label>Secondary Button</label><input id="h-c2" value="${esc(h.secondaryCta)}" /></div>
        </div>
        <div class="field"><label>Scrolling Botanical Ticker (one per line)</label><textarea id="h-tick" rows="4">${esc((h.ticker || []).join('\n'))}</textarea></div>
        <button type="button" class="btn btn-gold" id="h-save">Apply &amp; Save Hero</button>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Hero Slides (${(h.slides || []).length})</h3><button type="button" class="btn btn-gold btn-sm" id="h-add-slide">+ Add Slide</button></div>
        <div class="item-grid">
          ${(h.slides || []).map((s, i) => `
            <div class="item-card">
              <img src="${esc(s.image)}" alt="${esc(s.title)}" />
              <div class="item-card-body">
                <span class="mono" style="color:var(--gold)">${esc(s.tag)}</span>
                <div class="item-title">${esc(s.title)}</div>
                <div style="font-size:12px">${esc(s.subtitle)}</div>
                <div class="item-actions">
                  <button type="button" class="btn btn-outline btn-sm" data-edit-sl="${i}">Edit</button>
                  <button type="button" class="btn btn-danger btn-sm" data-del-sl="${i}">Delete</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    $('#h-save').onclick = async () => {
      h.eyebrow = $('#h-eye').value.trim();
      h.heading = $('#h-head').value.trim();
      h.highlightWord = $('#h-hl').value.trim();
      h.subheading = $('#h-sub').value.trim();
      h.primaryCta = $('#h-c1').value.trim();
      h.secondaryCta = $('#h-c2').value.trim();
      h.ticker = $('#h-tick').value.split('\n').map((x) => x.trim()).filter(Boolean);
      await saveSiteData();
    };
    const editSlide = (idx) => {
      const s = idx >= 0 ? h.slides[idx] : { id: uid('h'), title: '', subtitle: '', tag: 'Wedding Florals', image: '/images/flower-arch.jpg' };
      openModal(idx >= 0 ? 'Edit Hero Slide' : 'Add Hero Slide', `
        ${imgFieldHtml('sl-img', 'Slide Image', s.image)}
        <div class="field"><label>Title</label><input id="sl-t" value="${esc(s.title)}" /></div>
        <div class="grid-2">
          <div class="field"><label>Subtitle</label><input id="sl-s" value="${esc(s.subtitle)}" /></div>
          <div class="field"><label>Tag</label><input id="sl-g" value="${esc(s.tag)}" /></div>
        </div>
        <button type="button" class="btn btn-gold btn-full" id="sl-ok">Save Slide</button>
      `);
      wireUpload('sl-img-file', 'sl-img', 'sl-img-thumb', 'sl-img-stat');
      $('#sl-ok').onclick = async () => {
        const next = { id: s.id, title: $('#sl-t').value.trim(), subtitle: $('#sl-s').value.trim(), tag: $('#sl-g').value.trim(), image: $('#sl-img').value.trim() };
        if (idx >= 0) h.slides[idx] = next; else h.slides.push(next);
        closeModal();
        await saveSiteData();
        renderView();
      };
    };
    $('#h-add-slide').onclick = () => editSlide(-1);
    $$('[data-edit-sl]').forEach((b) => { b.onclick = () => editSlide(Number(b.dataset.editSl)); });
    $$('[data-del-sl]').forEach((b) => { b.onclick = async () => { h.slides.splice(Number(b.dataset.delSl), 1); await saveSiteData(); renderView(); }; });
  }

  // ---------- 4. About & Stats ----------
  function viewAbout(root, banner) {
    const ab = state.data.about;
    root.innerHTML = `${banner}
      <div class="panel">
        <div class="panel-head"><h3>About RB Flower</h3></div>
        <div class="grid-2">
          <div class="field"><label>Eyebrow</label><input id="ab-eye" value="${esc(ab.eyebrow)}" /></div>
          <div class="field"><label>Heading</label><input id="ab-head" value="${esc(ab.heading)}" /></div>
        </div>
        <div class="field"><label>Paragraph 1</label><textarea id="ab-p1" rows="3">${esc(ab.paragraphs[0] || '')}</textarea></div>
        <div class="field"><label>Paragraph 2</label><textarea id="ab-p2" rows="3">${esc(ab.paragraphs[1] || '')}</textarea></div>
        <div class="grid-2">
          <div>${imgFieldHtml('ab-i1', 'Left Image', ab.images[0]?.src)}<div class="field"><label>Caption 1</label><input id="ab-c1" value="${esc(ab.images[0]?.caption || '')}" /></div></div>
          <div>${imgFieldHtml('ab-i2', 'Right Image', ab.images[1]?.src)}<div class="field"><label>Caption 2</label><input id="ab-c2" value="${esc(ab.images[1]?.caption || '')}" /></div></div>
        </div>
        <h4 class="mono" style="color:var(--gold);margin:14px 0 10px">4 Highlight Stats</h4>
        <div class="grid-2">
          ${(ab.stats || []).slice(0, 4).map((st, i) => `
            <div style="display:grid;grid-template-columns:80px 1fr 1fr;gap:8px;margin-bottom:8px">
              <input id="as-v${i}" value="${esc(st.value)}" placeholder="100%" style="padding:8px;border-radius:8px;border:1px solid var(--line);background:var(--bg)" />
              <input id="as-l${i}" value="${esc(st.label)}" placeholder="Label" style="padding:8px;border-radius:8px;border:1px solid var(--line);background:var(--bg)" />
              <input id="as-s${i}" value="${esc(st.sub || '')}" placeholder="Sub" style="padding:8px;border-radius:8px;border:1px solid var(--line);background:var(--bg)" />
            </div>
          `).join('')}
        </div>
        <button type="button" class="btn btn-gold" id="ab-save" style="margin-top:14px">Apply &amp; Save About</button>
      </div>
    `;
    wireUpload('ab-i1-file', 'ab-i1', 'ab-i1-thumb', 'ab-i1-stat');
    wireUpload('ab-i2-file', 'ab-i2', 'ab-i2-thumb', 'ab-i2-stat');
    $('#ab-save').onclick = async () => {
      ab.eyebrow = $('#ab-eye').value.trim();
      ab.heading = $('#ab-head').value.trim();
      ab.paragraphs = [$('#ab-p1').value.trim(), $('#ab-p2').value.trim()].filter(Boolean);
      ab.images = [
        { src: $('#ab-i1').value.trim(), caption: $('#ab-c1').value.trim() },
        { src: $('#ab-i2').value.trim(), caption: $('#ab-c2').value.trim() }
      ];
      ab.stats = [0, 1, 2, 3].map((i) => ({ value: $(`#as-v${i}`).value.trim(), label: $(`#as-l${i}`).value.trim(), sub: $(`#as-s${i}`).value.trim() }));
      await saveSiteData();
    };
  }

  // ---------- 5. Flower Catalog & Categories ----------
  function viewCatalog(root, banner) {
    const d = state.data;
    root.innerHTML = `${banner}
      <div class="panel">
        <div class="panel-head"><h3>Categories</h3></div>
        <div class="field">
          <label>Comma-separated categories (keep "All" first)</label>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <input id="cat-list-inp" value="${esc((d.categories || []).join(', '))}" style="flex:1;min-width:240px" />
            <button type="button" class="btn btn-outline" id="cat-save-btn">Save Categories</button>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h3>Flower Catalog (${(d.catalog || []).length})</h3>
          <button type="button" class="btn btn-gold btn-sm" id="add-flower-btn">+ Add Flower Item</button>
        </div>
        <div class="item-grid">
          ${(d.catalog || []).map((it, i) => `
            <div class="item-card">
              <img src="${esc(it.image)}" alt="${esc(it.name)}" />
              <div class="item-card-body">
                <span class="mono" style="color:var(--gold)">${esc(it.category)} · ${esc(it.price)}</span>
                <div class="item-title">${esc(it.name)}</div>
                <div style="font-size:12px">${esc(it.desc)}</div>
                <div class="item-actions">
                  <button type="button" class="btn btn-outline btn-sm" data-ed-cat="${i}">Edit</button>
                  <button type="button" class="btn btn-danger btn-sm" data-dl-cat="${i}">Delete</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    $('#cat-save-btn').onclick = async () => {
      d.categories = $('#cat-list-inp').value.split(',').map((x) => x.trim()).filter(Boolean);
      if (!d.categories.includes('All')) d.categories.unshift('All');
      await saveSiteData();
      renderView();
    };
    const openItem = (idx) => {
      const it = idx >= 0 ? d.catalog[idx] : { id: uid('c'), name: '', category: d.categories[1] || 'Wedding Florals', price: 'From ₹1,499', tag: 'Fresh Daily', image: '/images/flower-bouquet.jpg', desc: '' };
      openModal(idx >= 0 ? 'Edit Flower Item' : 'Add Flower Item', `
        ${imgFieldHtml('cf-img', 'Flower Photo', it.image)}
        <div class="field"><label>Item Name</label><input id="cf-name" value="${esc(it.name)}" /></div>
        <div class="grid-3">
          <div class="field"><label>Category</label><select id="cf-cat">${(d.categories || []).filter((x) => x !== 'All').map((c) => `<option ${c === it.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
          <div class="field"><label>Price</label><input id="cf-price" value="${esc(it.price)}" placeholder="From ₹1,999" /></div>
          <div class="field"><label>Badge Tag</label><input id="cf-tag" value="${esc(it.tag || '')}" placeholder="Bestseller" /></div>
        </div>
        <div class="field"><label>Short Description</label><textarea id="cf-desc" rows="2">${esc(it.desc)}</textarea></div>
        <button type="button" class="btn btn-gold btn-full" id="cf-ok">Save Flower Item</button>
      `);
      wireUpload('cf-img-file', 'cf-img', 'cf-img-thumb', 'cf-img-stat');
      $('#cf-ok').onclick = async () => {
        const next = { id: it.id, name: $('#cf-name').value.trim(), category: $('#cf-cat').value, price: $('#cf-price').value.trim(), tag: $('#cf-tag').value.trim(), image: $('#cf-img').value.trim(), desc: $('#cf-desc').value.trim() };
        if (!next.name || !next.image) return toast('Name and photo required', true);
        if (idx >= 0) d.catalog[idx] = next; else d.catalog.unshift(next);
        closeModal();
        await saveSiteData();
        renderView();
      };
    };
    $('#add-flower-btn').onclick = () => openItem(-1);
    $$('[data-ed-cat]').forEach((b) => { b.onclick = () => openItem(Number(b.dataset.edCat)); });
    $$('[data-dl-cat]').forEach((b) => { b.onclick = async () => { if (!confirm('Delete this flower item?')) return; d.catalog.splice(Number(b.dataset.dlCat), 1); await saveSiteData(); renderView(); }; });
  }

  // ---------- 6. Showcase & Reels ----------
  function viewShowcase(root, banner) {
    const list = state.data.showcase;
    root.innerHTML = `${banner}
      <div class="panel">
        <div class="panel-head">
          <h3>Mandap Showcase &amp; Reels (${list.length})</h3>
          <button type="button" class="btn btn-gold btn-sm" id="add-sc">+ Add Decor / Reel</button>
        </div>
        <div class="item-grid">
          ${list.map((s, i) => `
            <div class="item-card">
              <img src="${esc(s.image)}" alt="${esc(s.title)}" />
              <div class="item-card-body">
                <span class="mono" style="color:var(--gold)">${esc(s.type)}${s.featured ? ' · FEATURED' : ''}</span>
                <div class="item-title">${esc(s.title)}</div>
                <div style="font-size:12px">${esc(s.location)} · ${esc(s.year)}</div>
                <div class="item-actions">
                  <button type="button" class="btn btn-outline btn-sm" data-ed-sc="${i}">Edit</button>
                  <button type="button" class="btn btn-danger btn-sm" data-dl-sc="${i}">Delete</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    const openSc = (idx) => {
      const s = idx >= 0 ? list[idx] : { id: uid('sc'), type: 'decor', featured: false, title: '', location: 'Junagadh', year: '2026', badge: 'Signature', image: '/images/flower-mandap.jpg', videoUrl: '', desc: '' };
      openModal(idx >= 0 ? 'Edit Showcase Item' : 'Add Decor / Reel', `
        ${imgFieldHtml('sc-img', 'Cover Image', s.image)}
        <div class="grid-2">
          <div class="field"><label>Type</label><select id="sc-type"><option value="decor" ${s.type === 'decor' ? 'selected' : ''}>Decor</option><option value="reel" ${s.type === 'reel' ? 'selected' : ''}>Reel / Video</option></select></div>
          <div class="field"><label>Badge Label</label><input id="sc-badge" value="${esc(s.badge)}" /></div>
        </div>
        <div class="field"><label>Title</label><input id="sc-title" value="${esc(s.title)}" /></div>
        <div class="grid-2">
          <div class="field"><label>Location</label><input id="sc-loc" value="${esc(s.location)}" /></div>
          <div class="field"><label>Year</label><input id="sc-yr" value="${esc(s.year)}" /></div>
        </div>
        <div class="field"><label>Video URL (optional MP4 / YouTube / Vimeo)</label><input id="sc-vid" value="${esc(s.videoUrl || '')}" /></div>
        <div class="field"><label>Description</label><textarea id="sc-desc" rows="2">${esc(s.desc)}</textarea></div>
        <div class="field"><label style="display:inline-flex;gap:8px;align-items:center;color:var(--ivory)"><input type="checkbox" id="sc-feat" ${s.featured ? 'checked' : ''} style="width:auto" /> Featured Banner</label></div>
        <button type="button" class="btn btn-gold btn-full" id="sc-ok">Save Showcase Item</button>
      `);
      wireUpload('sc-img-file', 'sc-img', 'sc-img-thumb', 'sc-img-stat');
      $('#sc-ok').onclick = async () => {
        const next = { id: s.id, type: $('#sc-type').value, badge: $('#sc-badge').value.trim(), title: $('#sc-title').value.trim(), location: $('#sc-loc').value.trim(), year: $('#sc-yr').value.trim(), image: $('#sc-img').value.trim(), videoUrl: $('#sc-vid').value.trim(), desc: $('#sc-desc').value.trim(), featured: $('#sc-feat').checked };
        if (next.featured) list.forEach((x) => { x.featured = false; });
        if (idx >= 0) list[idx] = next; else list.push(next);
        closeModal();
        await saveSiteData();
        renderView();
      };
    };
    $('#add-sc').onclick = () => openSc(-1);
    $$('[data-ed-sc]').forEach((b) => { b.onclick = () => openSc(Number(b.dataset.edSc)); });
    $$('[data-dl-sc]').forEach((b) => { b.onclick = async () => { list.splice(Number(b.dataset.dlSc), 1); await saveSiteData(); renderView(); }; });
  }

  // ---------- 7. Packages & Why Choose ----------
  function viewPackages(root, banner) {
    const d = state.data;
    root.innerHTML = `${banner}
      <div class="panel">
        <div class="panel-head"><h3>Occasion Packages (${(d.packages || []).length})</h3><button type="button" class="btn btn-gold btn-sm" id="add-pk">+ Add Package</button></div>
        <div class="item-grid">
          ${(d.packages || []).map((p, i) => `
            <div class="item-card" style="padding:16px">
              <span class="mono" style="color:var(--gold)">${esc(p.badge)}${p.highlight ? ' · GOLD HIGHLIGHT' : ''}</span>
              <div class="item-title" style="margin-top:6px">${esc(p.name)}</div>
              <div style="font-family:var(--font-serif);font-size:24px;color:var(--gold-light);margin:4px 0">${esc(p.price)}</div>
              <ul style="padding-left:16px;font-size:12px;margin:6px 0">${(p.features || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
              <div class="item-actions">
                <button type="button" class="btn btn-outline btn-sm" data-ed-pk="${i}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" data-dl-pk="${i}">Delete</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Why Choose RB Flower (4 Pillars)</h3></div>
        ${(d.whyChoose || []).map((w, i) => `
          <div class="grid-3" style="margin-bottom:10px;align-items:center">
            <input id="wc-t${i}" value="${esc(w.title)}" placeholder="Title" style="padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--bg)" />
            <input id="wc-d${i}" value="${esc(w.desc)}" placeholder="Description" style="grid-column:span 2;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--bg)" />
          </div>
        `).join('')}
        <button type="button" class="btn btn-gold btn-sm" id="save-wc" style="margin-top:10px">Save Why Choose</button>
      </div>
    `;
    const openPk = (idx) => {
      const p = idx >= 0 ? d.packages[idx] : { id: uid('pk'), name: '', price: 'From ₹4,999', badge: 'New', highlight: false, features: [] };
      openModal('Edit Package', `
        <div class="grid-2">
          <div class="field"><label>Package Name</label><input id="pk-name" value="${esc(p.name)}" /></div>
          <div class="field"><label>Price</label><input id="pk-price" value="${esc(p.price)}" /></div>
        </div>
        <div class="field"><label>Badge</label><input id="pk-badge" value="${esc(p.badge)}" /></div>
        <div class="field"><label>Features (one per line)</label><textarea id="pk-feat" rows="4">${esc((p.features || []).join('\n'))}</textarea></div>
        <div class="field"><label style="display:inline-flex;gap:8px;align-items:center;color:var(--ivory)"><input type="checkbox" id="pk-hl" ${p.highlight ? 'checked' : ''} style="width:auto" /> Highlight Gold Card</label></div>
        <button type="button" class="btn btn-gold btn-full" id="pk-ok">Save Package</button>
      `);
      $('#pk-ok').onclick = async () => {
        const next = { id: p.id, name: $('#pk-name').value.trim(), price: $('#pk-price').value.trim(), badge: $('#pk-badge').value.trim(), highlight: $('#pk-hl').checked, features: $('#pk-feat').value.split('\n').map((x) => x.trim()).filter(Boolean) };
        if (idx >= 0) d.packages[idx] = next; else d.packages.push(next);
        closeModal();
        await saveSiteData();
        renderView();
      };
    };
    $('#add-pk').onclick = () => openPk(-1);
    $$('[data-ed-pk]').forEach((b) => { b.onclick = () => openPk(Number(b.dataset.edPk)); });
    $$('[data-dl-pk]').forEach((b) => { b.onclick = async () => { d.packages.splice(Number(b.dataset.dlPk), 1); await saveSiteData(); renderView(); }; });
    $('#save-wc').onclick = async () => {
      d.whyChoose = (d.whyChoose || []).map((w, i) => ({ num: w.num, title: $(`#wc-t${i}`).value.trim(), desc: $(`#wc-d${i}`).value.trim() }));
      await saveSiteData();
    };
  }

  // ---------- 8. Founder & Process ----------
  function viewFounder(root, banner) {
    const f = state.data.founder;
    const pr = state.data.process;
    root.innerHTML = `${banner}
      <div class="panel">
        <div class="panel-head"><h3>Founder Profile</h3></div>
        ${imgFieldHtml('f-img', 'Founder Portrait Photo', f.portrait)}
        <div class="grid-3">
          <div class="field"><label>Name</label><input id="f-name" value="${esc(f.name)}" /></div>
          <div class="field"><label>Role</label><input id="f-role" value="${esc(f.role)}" /></div>
          <div class="field"><label>City Label</label><input id="f-city" value="${esc(f.city)}" /></div>
        </div>
        <div class="field"><label>Bio Paragraph 1</label><textarea id="f-p1" rows="3">${esc(f.bio[0] || '')}</textarea></div>
        <div class="field"><label>Bio Paragraph 2</label><textarea id="f-p2" rows="3">${esc(f.bio[1] || '')}</textarea></div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>5-Step Process</h3></div>
        ${pr.map((s, i) => `
          <div class="grid-3" style="margin-bottom:10px">
            <input id="pr-t${i}" value="${esc(s.title)}" placeholder="Step Title" style="padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--bg)" />
            <input id="pr-d${i}" value="${esc(s.desc)}" placeholder="Step Description" style="grid-column:span 2;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--bg)" />
          </div>
        `).join('')}
        <button type="button" class="btn btn-gold" id="f-save" style="margin-top:10px">Apply &amp; Save Founder &amp; Process</button>
      </div>
    `;
    wireUpload('f-img-file', 'f-img', 'f-img-thumb', 'f-img-stat');
    $('#f-save').onclick = async () => {
      f.portrait = $('#f-img').value.trim();
      f.name = $('#f-name').value.trim();
      f.role = $('#f-role').value.trim();
      f.city = $('#f-city').value.trim();
      f.bio = [$('#f-p1').value.trim(), $('#f-p2').value.trim()].filter(Boolean);
      state.data.process = pr.map((s, i) => ({ num: s.num, title: $(`#pr-t${i}`).value.trim(), desc: $(`#pr-d${i}`).value.trim() }));
      await saveSiteData();
    };
  }

  // ---------- 9. Color Palettes ----------
  function viewPalettes(root, banner) {
    const list = state.data.palettes;
    root.innerHTML = `${banner}
      <div class="panel">
        <div class="panel-head"><h3>Wedding Color Palettes (${list.length})</h3><button type="button" class="btn btn-gold btn-sm" id="add-pl">+ Add Palette</button></div>
        <div class="item-grid">
          ${list.map((pl, i) => `
            <div class="item-card">
              <img src="${esc(pl.image)}" alt="${esc(pl.name)}" />
              <div class="item-card-body">
                <div style="display:flex;gap:5px">${(pl.colors || []).map((c) => `<span style="width:18px;height:18px;border-radius:50%;background:${esc(c)};border:1px solid #fff3"></span>`).join('')}</div>
                <div class="item-title">${esc(pl.name)}</div>
                <div style="font-size:12px">${esc(pl.flowers)}</div>
                <div class="item-actions">
                  <button type="button" class="btn btn-outline btn-sm" data-ed-pl="${i}">Edit</button>
                  <button type="button" class="btn btn-danger btn-sm" data-dl-pl="${i}">Delete</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    const openPl = (idx) => {
      const pl = idx >= 0 ? list[idx] : { id: uid('pl'), name: '', colors: ['#F6F2E9', '#C9A96E', '#6F7B68', '#181C19'], flowers: '', image: '/images/flower-arch.jpg' };
      openModal('Edit Color Palette', `
        ${imgFieldHtml('pl-img', 'Palette Photo', pl.image)}
        <div class="field"><label>Theme Name</label><input id="pl-name" value="${esc(pl.name)}" /></div>
        <div class="field"><label>Hex Colors (comma separated)</label><input id="pl-cols" value="${esc((pl.colors || []).join(', '))}" /></div>
        <div class="field"><label>Flowers Used</label><input id="pl-fl" value="${esc(pl.flowers)}" /></div>
        <button type="button" class="btn btn-gold btn-full" id="pl-ok">Save Palette</button>
      `);
      wireUpload('pl-img-file', 'pl-img', 'pl-img-thumb', 'pl-img-stat');
      $('#pl-ok').onclick = async () => {
        const next = { id: pl.id, name: $('#pl-name').value.trim(), colors: $('#pl-cols').value.split(',').map((x) => x.trim()).filter(Boolean), flowers: $('#pl-fl').value.trim(), image: $('#pl-img').value.trim() };
        if (idx >= 0) list[idx] = next; else list.push(next);
        closeModal();
        await saveSiteData();
        renderView();
      };
    };
    $('#add-pl').onclick = () => openPl(-1);
    $$('[data-ed-pl]').forEach((b) => { b.onclick = () => openPl(Number(b.dataset.edPl)); });
    $$('[data-dl-pl]').forEach((b) => { b.onclick = async () => { list.splice(Number(b.dataset.dlPl), 1); await saveSiteData(); renderView(); }; });
  }

  // ---------- 10. Reviews & FAQ ----------
  function viewReviews(root, banner) {
    const d = state.data;
    root.innerHTML = `${banner}
      <div class="panel">
        <div class="panel-head"><h3>Client Reviews (${d.reviews.length})</h3><button type="button" class="btn btn-gold btn-sm" id="add-rv">+ Add Review</button></div>
        <div class="table-wrap"><table><thead><tr><th>Client</th><th>Event</th><th>Review</th><th>Actions</th></tr></thead><tbody>
          ${d.reviews.map((r, i) => `
            <tr>
              <td><strong>${esc(r.name)}</strong><br><span style="color:var(--gold-light)">${'★'.repeat(r.rating || 5)}</span></td>
              <td>${esc(r.event)}</td>
              <td style="max-width:340px;font-size:12.5px">${esc(r.quote)}</td>
              <td style="white-space:nowrap"><button type="button" class="btn btn-outline btn-sm" data-ed-rv="${i}">Edit</button> <button type="button" class="btn btn-danger btn-sm" data-dl-rv="${i}">Delete</button></td>
            </tr>
          `).join('')}
        </tbody></table></div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Google SEO FAQs (${d.faqs.length})</h3><button type="button" class="btn btn-gold btn-sm" id="add-fq">+ Add FAQ</button></div>
        <div class="table-wrap"><table><thead><tr><th>Question</th><th>Answer</th><th>Actions</th></tr></thead><tbody>
          ${d.faqs.map((fq, i) => `
            <tr>
              <td style="max-width:260px"><strong>${esc(fq.q)}</strong></td>
              <td style="max-width:400px;font-size:12.5px">${esc(fq.a)}</td>
              <td style="white-space:nowrap"><button type="button" class="btn btn-outline btn-sm" data-ed-fq="${i}">Edit</button> <button type="button" class="btn btn-danger btn-sm" data-dl-fq="${i}">Delete</button></td>
            </tr>
          `).join('')}
        </tbody></table></div>
      </div>
    `;
    const openRv = (idx) => {
      const r = idx >= 0 ? d.reviews[idx] : { id: uid('r'), name: '', event: 'Junagadh Wedding', rating: 5, quote: '' };
      openModal('Edit Client Review', `
        <div class="grid-3">
          <div class="field"><label>Client Name</label><input id="rv-n" value="${esc(r.name)}" /></div>
          <div class="field"><label>Event / Location</label><input id="rv-e" value="${esc(r.event)}" /></div>
          <div class="field"><label>Stars (1–5)</label><input id="rv-s" type="number" min="1" max="5" value="${esc(r.rating || 5)}" /></div>
        </div>
        <div class="field"><label>Review Text</label><textarea id="rv-q" rows="3">${esc(r.quote)}</textarea></div>
        <button type="button" class="btn btn-gold btn-full" id="rv-ok">Save Review</button>
      `);
      $('#rv-ok').onclick = async () => {
        const next = { id: r.id, name: $('#rv-n').value.trim(), event: $('#rv-e').value.trim(), rating: Number($('#rv-s').value) || 5, quote: $('#rv-q').value.trim() };
        if (idx >= 0) d.reviews[idx] = next; else d.reviews.push(next);
        closeModal(); await saveSiteData(); renderView();
      };
    };
    const openFq = (idx) => {
      const fq = idx >= 0 ? d.faqs[idx] : { q: '', a: '' };
      openModal('Edit FAQ', `
        <div class="field"><label>Question</label><input id="fq-q" value="${esc(fq.q)}" /></div>
        <div class="field"><label>Answer</label><textarea id="fq-a" rows="3">${esc(fq.a)}</textarea></div>
        <button type="button" class="btn btn-gold btn-full" id="fq-ok">Save FAQ</button>
      `);
      $('#fq-ok').onclick = async () => {
        const next = { q: $('#fq-q').value.trim(), a: $('#fq-a').value.trim() };
        if (idx >= 0) d.faqs[idx] = next; else d.faqs.push(next);
        closeModal(); await saveSiteData(); renderView();
      };
    };
    $('#add-rv').onclick = () => openRv(-1);
    $$('[data-ed-rv]').forEach((b) => { b.onclick = () => openRv(Number(b.dataset.edRv)); });
    $$('[data-dl-rv]').forEach((b) => { b.onclick = async () => { d.reviews.splice(Number(b.dataset.dlRv), 1); await saveSiteData(); renderView(); }; });
    $('#add-fq').onclick = () => openFq(-1);
    $$('[data-ed-fq]').forEach((b) => { b.onclick = () => openFq(Number(b.dataset.edFq)); });
    $$('[data-dl-fq]').forEach((b) => { b.onclick = async () => { d.faqs.splice(Number(b.dataset.dlFq), 1); await saveSiteData(); renderView(); }; });
  }

  // ---------- 11. Orders Inbox ----------
  function viewOrders(root, banner) {
    const waNum = (state.data.contact?.whatsapp || '918128802681').replace(/\D/g, '');
    root.innerHTML = `${banner}
      <div class="panel">
        <div class="panel-head"><h3>Customer Orders &amp; Inquiries (${state.orders.length})</h3></div>
        ${state.orders.length === 0 ? `<p style="color:var(--muted)">No stored orders yet. Connect <strong>Supabase</strong> (or run local Node.js backend) so every website order appears here automatically alongside WhatsApp.</p>` : `
          <div class="table-wrap"><table><thead><tr><th>Customer</th><th>Order Details</th><th>Status</th><th>Actions</th></tr></thead><tbody>
            ${state.orders.map((o) => `
              <tr>
                <td><strong>${esc(o.fullName)}</strong><br><span class="mono" style="color:var(--dim)">${esc(o.phone)}</span><br><span style="font-size:11.5px;color:var(--dim)">${esc(o.email)}</span></td>
                <td style="max-width:340px"><span class="pill-badge mono" style="font-size:8.5px">${esc(o.orderType)}</span> ${o.eventDate ? `<span class="mono" style="color:var(--dim)">${esc(o.eventDate)}</span>` : ''}<p style="margin:6px 0 0;font-size:12.5px">${esc(o.message)}</p></td>
                <td>
                  <select data-ord-st="${esc(o.id)}" style="padding:6px 10px;border-radius:999px;border:1px solid var(--line);background:var(--bg);font-size:12px">
                    ${['New','Contacted','Booked','Done'].map((s) => `<option ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                  </select>
                </td>
                <td>
                  <a href="https://wa.me/${(o.phone || waNum).replace(/\D/g, '') || waNum}?text=${encodeURIComponent(`Hello ${o.fullName}, thank you for contacting RB Flower Junagadh regarding ${o.orderType}!`)}" target="_blank" class="btn btn-gold btn-sm">WhatsApp</a>
                  <button type="button" class="btn btn-danger btn-sm" data-del-ord="${esc(o.id)}" style="margin-top:4px">Delete</button>
                </td>
              </tr>
            `).join('')}
          </tbody></table></div>
        `}
      </div>
    `;
    $$('[data-ord-st]').forEach((sel) => {
      sel.onchange = async () => {
        const id = sel.dataset.ordSt;
        if (state.mode === 'supabase' && state.sb) {
          await state.sb.from(getSupaCfg().tableOrders).update({ status: sel.value }).eq('id', id);
        } else if (state.mode === 'node') {
          await fetch(`/api/admin/inquiries/${id}`, { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: sel.value }) });
        }
        const row = state.orders.find((x) => String(x.id) === String(id));
        if (row) row.status = sel.value;
        updateOrderBadge();
        toast('Order status updated');
      };
    });
    $$('[data-del-ord]').forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Delete this order?')) return;
        const id = b.dataset.delOrd;
        if (state.mode === 'supabase' && state.sb) await state.sb.from(getSupaCfg().tableOrders).delete().eq('id', id);
        else if (state.mode === 'node') await fetch(`/api/admin/inquiries/${id}`, { method: 'DELETE', credentials: 'same-origin' });
        state.orders = state.orders.filter((x) => String(x.id) !== String(id));
        updateOrderBadge();
        renderView();
        toast('Order deleted');
      };
    });
  }

  // ---------- 12. Cloud Setup (Supabase) & JSON Backup ----------
  function viewCloud(root) {
    const cfg = getSupaCfg();
    const sqlText = `-- Paste & Run in Supabase -> SQL Editor
create table if not exists public.rb_flower_site (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz default now()
);
create table if not exists public.rb_flower_orders (
  id uuid primary key default gen_random_uuid(),
  full_name text not null, email text, phone text,
  event_date text, order_type text, message text not null,
  status text not null default 'New',
  created_at timestamptz default now()
);
alter table public.rb_flower_site enable row level security;
alter table public.rb_flower_orders enable row level security;
create policy "Public read site" on public.rb_flower_site for select using (true);
create policy "Admin write site" on public.rb_flower_site for all to authenticated using (true) with check (true);
create policy "Public insert orders" on public.rb_flower_orders for insert with check (true);
create policy "Admin manage orders" on public.rb_flower_orders for all to authenticated using (true) with check (true);
insert into storage.buckets (id, name, public) values ('rb-flowers', 'rb-flowers', true) on conflict (id) do nothing;
create policy "Public view flowers" on storage.objects for select using (bucket_id = 'rb-flowers');
create policy "Admin upload flowers" on storage.objects for insert to authenticated with check (bucket_id = 'rb-flowers');
create policy "Admin delete flowers" on storage.objects for delete to authenticated with check (bucket_id = 'rb-flowers');`;

    root.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h3>Connect Free Supabase (Live Phone Updates on Netlify)</h3></div>
        <p style="font-size:13.5px;margin-top:0">Paste your Supabase <strong>Project URL</strong> and public <strong>anon / publishable key</strong> (never <code>service_role</code>!). For all visitors on Netlify to see updates, also put these 2 values into <code>public/js/supabase-config.js</code> on GitHub.</p>
        <div class="grid-2">
          <div class="field"><label>Supabase Project URL</label><input id="sb-url" value="${esc(cfg.url)}" placeholder="https://xxxxxxxx.supabase.co" /></div>
          <div class="field"><label>Public Anon / Publishable Key</label><input id="sb-key" value="${esc(cfg.anonKey)}" placeholder="eyJhbGciOi..." /></div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn btn-gold" id="sb-save-cfg">Save &amp; Connect Supabase</button>
          <button type="button" class="btn btn-outline" id="sb-clear-cfg">Clear Saved Config</button>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Step 1 · SQL Schema (Copy into Supabase SQL Editor)</h3><button type="button" class="btn btn-outline btn-sm" id="copy-sql">Copy SQL</button></div>
        <pre class="sql-box" id="sql-box">${esc(sqlText)}</pre>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Backup / Import JSON</h3></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <button type="button" class="btn btn-gold btn-sm" id="imp-export">Download site-data-v2.json</button>
          <label class="btn btn-outline btn-sm" style="cursor:pointer">Import JSON<input type="file" id="imp-file" accept="application/json" hidden /></label>
          <button type="button" class="btn btn-danger btn-sm" id="imp-reset">Reset Local Draft</button>
        </div>
      </div>
    `;
    $('#sb-save-cfg').onclick = () => {
      const url = $('#sb-url').value.trim();
      const anonKey = $('#sb-key').value.trim();
      if (!url || !anonKey) return toast('Enter both URL and public anon key', true);
      localStorage.setItem(SUPA_LS_KEY, JSON.stringify({ url, anonKey }));
      toast('Connecting to Supabase...');
      setTimeout(() => location.reload(), 600);
    };
    $('#sb-clear-cfg').onclick = () => { localStorage.removeItem(SUPA_LS_KEY); location.reload(); };
    $('#copy-sql').onclick = async () => {
      await navigator.clipboard.writeText(sqlText).catch(() => {});
      toast('SQL copied!');
    };
    $('#imp-export').onclick = exportJson;
    $('#imp-file').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (!parsed.brand || !parsed.hero) throw new Error('Invalid JSON file');
        state.data = parsed;
        await saveSiteData();
        renderView();
      } catch (err) { toast(err.message, true); }
    };
    $('#imp-reset').onclick = () => {
      if (!confirm('Reset browser draft back to default site-data-v2.json?')) return;
      localStorage.removeItem(DRAFT_KEY);
      location.reload();
    };
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
