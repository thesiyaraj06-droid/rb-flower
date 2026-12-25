(() => {
  'use strict';

  const state = {
    view: 'overview',
    data: null,
    user: null,
    galleryFilter: 'All',
    inquiryFilter: 'All'
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  function esc(str) {
    const d = document.createElement('div');
    d.textContent = str == null ? '' : String(str);
    return d.innerHTML;
  }

  function toast(msg, isError = false) {
    const bar = $('#toast-bar');
    bar.textContent = msg;
    bar.classList.toggle('error', isError);
    bar.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { bar.hidden = true; }, 3200);
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: opts.body instanceof FormData ? undefined : { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts
    });
    if (res.status === 401) {
      showAuth('login');
      throw new Error('Session expired. Please sign in again.');
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Request failed');
    return json;
  }

  // ---------- Auth Flow ----------
  function showAuth(mode) {
    $('#auth-screen').hidden = false;
    $('#admin-app').hidden = true;
    $('#auth-loading').hidden = true;
    $('#setup-form').hidden = mode !== 'setup';
    $('#login-form').hidden = mode !== 'login';

    if (mode === 'setup') {
      $('#auth-badge').textContent = 'FIRST-RUN RB FLOWER SETUP';
      $('#auth-title').textContent = 'Create Admin Account';
      $('#auth-subtitle').textContent = 'No admin account exists yet. Create your secure RB Flower admin account once — setup permanently locks after saving.';
    } else {
      $('#auth-badge').textContent = '🔒 PROTECTED ACCESS';
      $('#auth-title').textContent = 'RB Flower Admin Sign In';
      $('#auth-subtitle').textContent = 'Sign in to manage RB Flower (Patel Flower Junagadh) photos, bouquets, decor showcase, reviews, orders, and website content.';
    }
  }

  async function bootAuth() {
    $$('[data-toggle-pass]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = document.getElementById(btn.dataset.togglePass);
        inp.type = inp.type === 'password' ? 'text' : 'password';
      });
    });

    $('#setup-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#setup-error');
      err.hidden = true;
      try {
        const res = await fetch('/api/auth/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: $('#setup-name').value.trim(),
            email: $('#setup-email').value.trim(),
            password: $('#setup-password').value
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Setup failed');
        state.user = data.user;
        await enterDashboard();
      } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
      }
    });

    $('#login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('#login-error');
      err.hidden = true;
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: $('#login-email').value.trim(),
            password: $('#login-password').value
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Sign in failed');
        state.user = data.user;
        await enterDashboard();
      } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
      }
    });

    $('#logout-btn').addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      state.user = null;
      state.data = null;
      showAuth('login');
    });

    $('#mobile-nav-btn').addEventListener('click', () => {
      $('#sidebar').classList.toggle('open');
    });

    $('#modal-close').addEventListener('click', closeModal);
    $('#admin-modal').addEventListener('click', (e) => {
      if (e.target === $('#admin-modal')) closeModal();
    });

    $('#sidebar-nav').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-view]');
      if (!btn) return;
      state.view = btn.dataset.view;
      $$('.nav-item').forEach((n) => n.classList.toggle('active', n === btn));
      $('#sidebar').classList.remove('open');
      renderView();
    });

    if (window.location.hostname.endsWith('github.io')) {
      $('#auth-loading').hidden = true;
      $('#auth-badge').textContent = 'STATIC HOSTING';
      $('#auth-title').textContent = 'RB Flower Admin Panel Needs Backend';
      $('#auth-subtitle').innerHTML = 'On GitHub Pages static hosting, live browser login &amp; uploads are disabled for security. Replace flower photos directly inside <code>images/</code> or edit <code>site-data.json</code> on GitHub, OR run the included Node.js backend (<code>npm start</code>) for full password-protected RB Flower Admin.';
      return;
    }
    try {
      const res = await fetch('/api/auth/status', { cache: 'no-store' });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) {
        $('#auth-loading').hidden = true;
        $('#auth-badge').textContent = 'STATIC HOSTING';
        $('#auth-title').textContent = 'RB Flower Admin Panel Needs Backend';
        $('#auth-subtitle').innerHTML = 'On GitHub Pages / Netlify static hosting, live browser login &amp; uploads are disabled for security. Replace flower photos directly inside <code>images/</code> or edit <code>site-data.json</code> on GitHub, OR run the included Node.js backend (<code>npm start</code>) for full password-protected RB Flower Admin.';
        return;
      }
      const status = await res.json();
      if (status.setupRequired) return showAuth('setup');
      if (status.authenticated) {
        state.user = status.user;
        return enterDashboard();
      }
      showAuth('login');
    } catch {
      showAuth('login');
    }
  }

  async function refreshData() {
    state.data = await api('/api/admin/data');
    const newCount = (state.data.inquiries || []).filter((i) => i.status === 'New').length;
    const badge = $('#nav-inq-badge');
    badge.textContent = String(newCount);
    badge.hidden = newCount === 0;
  }

  async function enterDashboard() {
    $('#auth-screen').hidden = true;
    $('#admin-app').hidden = false;
    $('#admin-user-name').textContent = state.user?.name || 'Admin';
    $('#admin-user-email').textContent = state.user?.email || '';
    await refreshData();
    renderView();
  }

  // ---------- Modal Helpers ----------
  function openModal(title, html) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = html;
    $('#admin-modal').hidden = false;
  }
  function closeModal() {
    $('#admin-modal').hidden = true;
    $('#modal-body').innerHTML = '';
  }

  async function uploadImageFile(file) {
    const fd = new FormData();
    fd.append('image', file);
    const res = await api('/api/admin/upload', { method: 'POST', body: fd });
    return res.url;
  }

  // ---------- View Router ----------
  function renderView() {
    const titles = {
      overview: 'Dashboard Overview',
      gallery: 'Flowers & Uploads',
      categories: 'Manage Categories',
      showcase: 'Decor Showcase & Reels',
      testimonials: 'Client Reviews',
      inquiries: 'Orders & Inquiries',
      content: 'Website Content',
      settings: 'Contact & Security'
    };
    $('#view-title').textContent = titles[state.view] || 'Admin';
    const root = $('#view-container');
    switch (state.view) {
      case 'overview': return renderOverview(root);
      case 'gallery': return renderGallery(root);
      case 'categories': return renderCategories(root);
      case 'showcase': return renderShowcase(root);
      case 'testimonials': return renderTestimonials(root);
      case 'inquiries': return renderInquiries(root);
      case 'content': return renderContent(root);
      case 'settings': return renderSettings(root);
    }
  }

  // ---------- 1. Overview ----------
  function renderOverview(root) {
    const d = state.data;
    const newInq = d.inquiries.filter((i) => i.status === 'New').length;
    const films = d.showcase.filter((s) => s.type === 'film').length;
    root.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><span class="mono-meta">Flower Photos</span><div class="kpi-val">${d.photos.length}</div></div>
        <div class="kpi-card"><span class="mono-meta">Categories</span><div class="kpi-val">${d.categories.length}</div></div>
        <div class="kpi-card"><span class="mono-meta">Decor Reels</span><div class="kpi-val">${films}</div></div>
        <div class="kpi-card"><span class="mono-meta">Client Reviews</span><div class="kpi-val">${d.testimonials.length}</div></div>
        <div class="kpi-card"><span class="mono-meta">Total Inquiries</span><div class="kpi-val">${d.inquiries.length}</div></div>
        <div class="kpi-card"><span class="mono-meta">New Inquiries</span><div class="kpi-val" style="color:var(--safelight)">${newInq}</div></div>
      </div>

      <div class="panel-card">
        <div class="panel-head">
          <h3>Quick Actions</h3>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          <button type="button" class="btn-dark" id="qa-add-photo">+ Upload Flower Photo</button>
          <button type="button" class="btn-outline" id="qa-add-film">+ Add Decor / Reel</button>
          <button type="button" class="btn-outline" id="qa-inquiries">View Inquiries</button>
          <a href="/" target="_blank" class="btn-outline">Preview Live Website ↗</a>
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-head">
          <h3>Recent Orders & Inquiries</h3>
          <button type="button" class="btn-outline btn-sm" id="qa-all-inq">Manage All</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Order Type</th><th>Event Date</th><th>Status</th><th>Received</th></tr></thead>
            <tbody>
              ${d.inquiries.slice(0, 5).map((i) => `
                <tr>
                  <td><strong>${esc(i.fullName)}</strong><br><span class="mono-meta">${esc(i.email)}</span></td>
                  <td>${esc(i.commissionType)}</td>
                  <td>${esc(i.eventDate || '—')}</td>
                  <td><span class="status-pill ${esc(i.status)}">${esc(i.status)}</span></td>
                  <td class="mono-meta">${new Date(i.createdAt).toLocaleDateString()}</td>
                </tr>
              `).join('') || '<tr><td colspan="5">No inquiries yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
    $('#qa-add-photo').onclick = () => openPhotoModal(null);
    $('#qa-add-film').onclick = () => openShowcaseModal(null);
    $('#qa-inquiries').onclick = $('#qa-all-inq').onclick = () => {
      state.view = 'inquiries';
      $$('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.view === 'inquiries'));
      renderView();
    };
  }

  // ---------- 2. Gallery ----------
  function renderGallery(root) {
    const photos = state.data.photos;
    const cats = ['All', ...state.data.categories.map((c) => c.name)];
    const filtered = state.galleryFilter === 'All'
      ? photos
      : photos.filter((p) => (p.categories || []).includes(state.galleryFilter));

    root.innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h3>Gallery (${filtered.length} shown)</h3>
            <span class="mono-meta">Upload flower photos or edit titles, categories, featured index &amp; mood board placements</span>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
            <select id="gal-filter" style="padding:8px 12px;border-radius:999px;border:1px solid var(--hairline);background:var(--canvas);">
              ${cats.map((c) => `<option value="${esc(c)}" ${c === state.galleryFilter ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
            <button type="button" class="btn-dark" id="btn-new-photo">+ Add Flower Photo</button>
          </div>
        </div>
        <div class="media-grid">
          ${filtered.map((p) => `
            <div class="media-card">
              <img src="${esc(p.image)}" alt="${esc(p.title)}" loading="lazy" />
              <div class="media-card-body">
                <div class="media-title">${esc(p.title)}</div>
                <span class="mono-meta">${esc(p.frameCode)} · ${esc(p.location)}</span>
                <div class="media-tags">
                  ${(p.categories || []).map((c) => `<span class="tag-chip">${esc(c)}</span>`).join('')}
                  ${p.inRangefinder ? '<span class="tag-chip">Featured Index</span>' : ''}
                  ${p.inPrintTable ? '<span class="tag-chip">Mood Board</span>' : ''}
                </div>
                <div class="card-actions">
                  <button type="button" class="btn-outline btn-sm" data-edit-photo="${esc(p.id)}">Edit</button>
                  <button type="button" class="btn-outline btn-sm btn-danger" data-del-photo="${esc(p.id)}">Delete</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    $('#gal-filter').onchange = (e) => { state.galleryFilter = e.target.value; renderGallery(root); };
    $('#btn-new-photo').onclick = () => openPhotoModal(null);
    $$('[data-edit-photo]', root).forEach((b) => {
      b.onclick = () => openPhotoModal(photos.find((p) => p.id === b.dataset.editPhoto));
    });
    $$('[data-del-photo]', root).forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Delete this flower photo permanently?')) return;
        try {
          await api(`/api/admin/photos/${b.dataset.delPhoto}`, { method: 'DELETE' });
          await refreshData();
          renderGallery(root);
          toast('Flower photo deleted');
        } catch (ex) { toast(ex.message, true); }
      };
    });
  }

  function openPhotoModal(photo) {
    const isEdit = Boolean(photo);
    const cats = state.data.categories;
    openModal(isEdit ? 'Edit Flower Photo' : 'Add New Flower Photo', `
      <form id="photo-form">
        <div class="field">
          <label>Upload Image File (JPG/PNG/WebP/AVIF, max 10MB)</label>
          <div class="upload-box">
            <input type="file" id="ph-file" accept="image/jpeg,image/png,image/webp,image/avif" />
            <span id="ph-upload-status" class="mono-meta"></span>
          </div>
          <label>Or Image URL</label>
          <input id="ph-image" type="text" required value="${esc(photo?.image || '')}" placeholder="./images/... or https://..." />
        </div>
        <div class="grid-2">
          <div class="field"><label>Title</label><input id="ph-title" required value="${esc(photo?.title || '')}" placeholder="GOLDEN HOUR VOWS" /></div>
          <div class="field"><label>Location</label><input id="ph-loc" value="${esc(photo?.location || '')}" placeholder="Udaipur, Rajasthan" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Flower Details / Tags</label><input id="ph-exif" value="${esc(photo?.exif || 'GARDEN ROSES · MOGRA · FRESH')}" /></div>
          <div class="field"><label>Frame Code / Year / Aspect</label>
            <div style="display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:8px;">
              <input id="ph-frame" value="${esc(photo?.frameCode || '')}" placeholder="36A" />
              <input id="ph-year" value="${esc(photo?.year || '2026')}" placeholder="2026" />
              <select id="ph-aspect">
                <option value="landscape" ${photo?.aspect === 'landscape' ? 'selected' : ''}>Landscape</option>
                <option value="portrait" ${photo?.aspect === 'portrait' ? 'selected' : ''}>Portrait</option>
                <option value="square" ${photo?.aspect === 'square' ? 'selected' : ''}>Square</option>
              </select>
            </div>
          </div>
        </div>
        <div class="field"><label>Caption</label><textarea id="ph-caption" rows="2">${esc(photo?.caption || '')}</textarea></div>
        <div class="field">
          <label>Categories</label>
          <div class="checkbox-group">
            ${cats.map((c) => `
              <label class="checkbox-pill">
                <input type="checkbox" name="ph-cat" value="${esc(c.name)}" ${(photo?.categories || []).includes(c.name) ? 'checked' : ''} />
                ${esc(c.name)}
              </label>
            `).join('')}
          </div>
        </div>
        <div class="field">
          <label>Section Placements</label>
          <div class="checkbox-group">
            <label class="checkbox-pill"><input type="checkbox" id="ph-rf" ${photo?.inRangefinder ? 'checked' : ''} /> Floral Index</label>
            <label class="checkbox-pill"><input type="checkbox" id="ph-reel" ${photo?.inFilmstrip !== false ? 'checked' : ''} /> Floral Reel</label>
            <label class="checkbox-pill"><input type="checkbox" id="ph-table" ${photo?.inPrintTable ? 'checked' : ''} /> Mood Board</label>
          </div>
        </div>
        <button type="submit" class="btn-dark btn-full">${isEdit ? 'Save Changes' : 'Add Flower Photo'}</button>
      </form>
    `);

    $('#ph-file').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      $('#ph-upload-status').textContent = 'Uploading...';
      try {
        const url = await uploadImageFile(f);
        $('#ph-image').value = url;
        $('#ph-upload-status').textContent = 'Uploaded ✓';
      } catch (ex) {
        $('#ph-upload-status').textContent = ex.message;
      }
    };

    $('#photo-form').onsubmit = async (e) => {
      e.preventDefault();
      const payload = {
        image: $('#ph-image').value.trim(),
        title: $('#ph-title').value.trim(),
        location: $('#ph-loc').value.trim(),
        exif: $('#ph-exif').value.trim(),
        frameCode: $('#ph-frame').value.trim(),
        year: $('#ph-year').value.trim(),
        aspect: $('#ph-aspect').value,
        caption: $('#ph-caption').value.trim(),
        categories: $$('input[name="ph-cat"]:checked').map((el) => el.value),
        inRangefinder: $('#ph-rf').checked,
        inFilmstrip: $('#ph-reel').checked,
        inPrintTable: $('#ph-table').checked
      };
      try {
        if (isEdit) {
          await api(`/api/admin/photos/${photo.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        } else {
          await api('/api/admin/photos', { method: 'POST', body: JSON.stringify(payload) });
        }
        closeModal();
        await refreshData();
        renderView();
        toast(isEdit ? 'Flower photo updated' : 'Flower photo added');
      } catch (ex) { toast(ex.message, true); }
    };
  }

  // ---------- 3. Categories ----------
  function renderCategories(root) {
    const cats = state.data.categories;
    const photos = state.data.photos;
    root.innerHTML = `
      <div class="panel-card">
        <div class="panel-head"><h3>Add Category</h3></div>
        <form id="cat-add-form" style="display:flex;gap:10px;flex-wrap:wrap;">
          <input id="cat-new-name" type="text" placeholder="e.g. Destination Weddings" required style="flex:1;min-width:220px;padding:10px 14px;border-radius:999px;border:1px solid var(--hairline);background:var(--canvas);" />
          <button type="submit" class="btn-dark">+ Create Category</button>
        </form>
      </div>
      <div class="panel-card">
        <div class="panel-head"><h3>Existing Categories (${cats.length})</h3></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Slug</th><th>Photos</th><th>Actions</th></tr></thead>
            <tbody>
              ${cats.map((c) => {
                const count = photos.filter((p) => (p.categories || []).includes(c.name)).length;
                return `
                  <tr>
                    <td><strong>${esc(c.name)}</strong></td>
                    <td class="mono-meta">${esc(c.slug)}</td>
                    <td>${count}</td>
                    <td style="display:flex;gap:8px;">
                      <button type="button" class="btn-outline btn-sm" data-ren-cat="${esc(c.id)}" data-name="${esc(c.name)}">Rename</button>
                      <button type="button" class="btn-outline btn-sm btn-danger" data-del-cat="${esc(c.id)}">Delete</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    $('#cat-add-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api('/api/admin/categories', { method: 'POST', body: JSON.stringify({ name: $('#cat-new-name').value.trim() }) });
        await refreshData();
        renderCategories(root);
        toast('Category created');
      } catch (ex) { toast(ex.message, true); }
    };
    $$('[data-ren-cat]', root).forEach((b) => {
      b.onclick = async () => {
        const next = prompt('Rename category:', b.dataset.name);
        if (!next || next.trim() === b.dataset.name) return;
        try {
          await api(`/api/admin/categories/${b.dataset.renCat}`, { method: 'PUT', body: JSON.stringify({ name: next.trim() }) });
          await refreshData();
          renderCategories(root);
          toast('Category renamed');
        } catch (ex) { toast(ex.message, true); }
      };
    });
    $$('[data-del-cat]', root).forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Delete this category? Photos will keep their other categories.')) return;
        try {
          await api(`/api/admin/categories/${b.dataset.delCat}`, { method: 'DELETE' });
          await refreshData();
          renderCategories(root);
          toast('Category deleted');
        } catch (ex) { toast(ex.message, true); }
      };
    });
  }

  // ---------- 4. Showcase & Films ----------
  function renderShowcase(root) {
    const items = state.data.showcase;
    root.innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <div>
            <h3>Decor Showcase &amp; Reels (${items.length})</h3>
            <span class="mono-meta">Manage floral decor collections and attach MP4, YouTube, or Vimeo reel URLs</span>
          </div>
          <button type="button" class="btn-dark" id="btn-new-sc">+ Add Decor / Reel</button>
        </div>
        <div class="media-grid">
          ${items.map((s) => `
            <div class="media-card">
              <img src="${esc(s.thumbnail)}" alt="${esc(s.title)}" loading="lazy" />
              <div class="media-card-body">
                <span class="mono-meta">${esc(s.type)}${s.featured ? ' · Featured' : ''} · ${esc(s.duration || s.frames || '')}</span>
                <div class="media-title">${esc(s.title)}</div>
                <span class="mono-meta">${esc(s.location)} · ${esc(s.year)}</span>
                <div class="card-actions">
                  <button type="button" class="btn-outline btn-sm" data-edit-sc="${esc(s.id)}">Edit</button>
                  <button type="button" class="btn-outline btn-sm btn-danger" data-del-sc="${esc(s.id)}">Delete</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    $('#btn-new-sc').onclick = () => openShowcaseModal(null);
    $$('[data-edit-sc]', root).forEach((b) => {
      b.onclick = () => openShowcaseModal(items.find((s) => s.id === b.dataset.editSc));
    });
    $$('[data-del-sc]', root).forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Delete this showcase project?')) return;
        try {
          await api(`/api/admin/showcase/${b.dataset.delSc}`, { method: 'DELETE' });
          await refreshData();
          renderShowcase(root);
          toast('Project deleted');
        } catch (ex) { toast(ex.message, true); }
      };
    });
  }

  function openShowcaseModal(item) {
    const isEdit = Boolean(item);
    openModal(isEdit ? 'Edit Showcase Item' : 'Add Floral Decor / Reel', `
      <form id="sc-form">
        <div class="grid-2">
          <div class="field"><label>Type</label>
            <select id="sc-type">
              <option value="film" ${item?.type === 'film' ? 'selected' : ''}>Decor Reel</option>
              <option value="photography" ${item?.type === 'photography' ? 'selected' : ''}>Floral Collection</option>
            </select>
          </div>
          <div class="field"><label>Year</label><input id="sc-year" value="${esc(item?.year || '2026')}" /></div>
        </div>
        <div class="field"><label>Title</label><input id="sc-title" required value="${esc(item?.title || '')}" /></div>
        <div class="grid-2">
          <div class="field"><label>Location</label><input id="sc-loc" value="${esc(item?.location || '')}" /></div>
          <div class="field"><label>Duration (for Reels) / Tag</label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <input id="sc-duration" placeholder="04:28" value="${esc(item?.duration || '')}" />
              <input id="sc-frames" placeholder="24 frames" value="${esc(item?.frames || '')}" />
            </div>
          </div>
        </div>
        <div class="field">
          <label>Upload Thumbnail or Paste URL</label>
          <div class="upload-box"><input type="file" id="sc-file" accept="image/*" /><span id="sc-up-stat" class="mono-meta"></span></div>
          <input id="sc-thumb" required value="${esc(item?.thumbnail || '')}" placeholder="./images/..." />
        </div>
        <div class="field"><label>Video URL (optional MP4, YouTube, or Vimeo)</label><input id="sc-video" value="${esc(item?.videoUrl || '')}" placeholder="https://vimeo.com/... or https://.../film.mp4" /></div>
        <div class="field"><label>Description</label><textarea id="sc-desc" rows="3">${esc(item?.description || '')}</textarea></div>
        <div class="field"><label class="checkbox-pill"><input type="checkbox" id="sc-featured" ${item?.featured ? 'checked' : ''} /> Set as Featured Banner</label></div>
        <button type="submit" class="btn-dark btn-full">${isEdit ? 'Save Project' : 'Create Project'}</button>
      </form>
    `);
    $('#sc-file').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      $('#sc-up-stat').textContent = 'Uploading...';
      try { $('#sc-thumb').value = await uploadImageFile(f); $('#sc-up-stat').textContent = 'Uploaded ✓'; }
      catch (ex) { $('#sc-up-stat').textContent = ex.message; }
    };
    $('#sc-form').onsubmit = async (e) => {
      e.preventDefault();
      const payload = {
        type: $('#sc-type').value,
        year: $('#sc-year').value.trim(),
        title: $('#sc-title').value.trim(),
        location: $('#sc-loc').value.trim(),
        duration: $('#sc-duration').value.trim(),
        frames: $('#sc-frames').value.trim(),
        thumbnail: $('#sc-thumb').value.trim(),
        videoUrl: $('#sc-video').value.trim(),
        description: $('#sc-desc').value.trim(),
        featured: $('#sc-featured').checked
      };
      try {
        await api(isEdit ? `/api/admin/showcase/${item.id}` : '/api/admin/showcase', {
          method: isEdit ? 'PUT' : 'POST', body: JSON.stringify(payload)
        });
        closeModal();
        await refreshData();
        renderView();
        toast(isEdit ? 'Showcase updated' : 'Showcase added');
      } catch (ex) { toast(ex.message, true); }
    };
  }

  // ---------- 5. Client Reviews ----------
  function renderTestimonials(root) {
    const list = state.data.testimonials;
    root.innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <h3>Client Reflections (${list.length})</h3>
          <button type="button" class="btn-dark" id="btn-new-testi">+ Add Testimonial</button>
        </div>
        <div class="media-grid">
          ${list.map((t) => `
            <div class="media-card">
              <img src="${esc(t.image)}" alt="${esc(t.name)}" loading="lazy" />
              <div class="media-card-body">
                <div class="media-title">${esc(t.name)}</div>
                <span class="mono-meta">${esc(t.category)} · ${esc(t.location)}</span>
                ${t.isPlaceholder ? '<span class="tag-chip" style="align-self:flex-start;">Placeholder / Sample</span>' : ''}
                <p style="margin:6px 0;font-size:12px;">"${esc(t.quote.slice(0, 120))}${t.quote.length > 120 ? '...' : ''}"</p>
                <div class="card-actions">
                  <button type="button" class="btn-outline btn-sm" data-edit-t="${esc(t.id)}">Edit</button>
                  <button type="button" class="btn-outline btn-sm btn-danger" data-del-t="${esc(t.id)}">Delete</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    $('#btn-new-testi').onclick = () => openTestiModal(null);
    $$('[data-edit-t]', root).forEach((b) => b.onclick = () => openTestiModal(list.find((t) => t.id === b.dataset.editT)));
    $$('[data-del-t]', root).forEach((b) => b.onclick = async () => {
      if (!confirm('Delete this testimonial?')) return;
      await api(`/api/admin/testimonials/${b.dataset.delT}`, { method: 'DELETE' });
      await refreshData(); renderTestimonials(root); toast('Testimonial deleted');
    });
  }

  function openTestiModal(t) {
    const isEdit = Boolean(t);
    openModal(isEdit ? 'Edit Testimonial' : 'Add Testimonial', `
      <form id="t-form">
        <div class="grid-2">
          <div class="field"><label>Client Name</label><input id="t-name" required value="${esc(t?.name || '')}" /></div>
          <div class="field"><label>Location</label><input id="t-loc" value="${esc(t?.location || '')}" /></div>
        </div>
        <div class="field"><label>Category</label><input id="t-cat" value="${esc(t?.category || 'Wedding Florals')}" /></div>
        <div class="field"><label>Client Photo URL</label><input id="t-img" value="${esc(t?.image || './images/flower-bouquet.jpg')}" /></div>
        <div class="field"><label>Review Text</label><textarea id="t-quote" rows="4" required>${esc(t?.quote || '')}</textarea></div>
        <div class="field"><label class="checkbox-pill"><input type="checkbox" id="t-ph" ${t?.isPlaceholder ? 'checked' : ''} /> Mark as Sample / Placeholder</label></div>
        <button type="submit" class="btn-dark btn-full">${isEdit ? 'Save Review' : 'Add Review'}</button>
      </form>
    `);
    $('#t-form').onsubmit = async (e) => {
      e.preventDefault();
      const payload = {
        name: $('#t-name').value.trim(),
        location: $('#t-loc').value.trim(),
        category: $('#t-cat').value.trim(),
        image: $('#t-img').value.trim(),
        quote: $('#t-quote').value.trim(),
        isPlaceholder: $('#t-ph').checked
      };
      try {
        await api(isEdit ? `/api/admin/testimonials/${t.id}` : '/api/admin/testimonials', {
          method: isEdit ? 'PUT' : 'POST', body: JSON.stringify(payload)
        });
        closeModal(); await refreshData(); renderView(); toast('Testimonial saved');
      } catch (ex) { toast(ex.message, true); }
    };
  }

  // ---------- 6. Inquiries CRM ----------
  function renderInquiries(root) {
    const all = state.data.inquiries;
    const filtered = state.inquiryFilter === 'All' ? all : all.filter((i) => i.status === state.inquiryFilter);
    const waNum = (state.data.contact.whatsappNumber || '918128802681').replace(/\D/g, '');
    root.innerHTML = `
      <div class="panel-card">
        <div class="panel-head">
          <h3>Orders & Inquiries (${filtered.length})</h3>
          <select id="inq-filter" style="padding:8px 12px;border-radius:999px;border:1px solid var(--hairline);background:var(--canvas);">
            ${['All', 'New', 'Contacted', 'Booked', 'Archived'].map((s) => `<option ${s === state.inquiryFilter ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Client</th><th>Story &amp; Event</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${filtered.map((i) => `
                <tr>
                  <td>
                    <strong>${esc(i.fullName)}</strong><br/>
                    <span class="mono-meta">${esc(i.email)}</span><br/>
                    <span class="mono-meta">${esc(i.phone || 'No phone')}</span>
                  </td>
                  <td style="max-width:360px;">
                    <span class="tag-chip">${esc(i.commissionType)}</span>
                    ${i.eventDate ? `<span class="tag-chip">${esc(i.eventDate)}</span>` : ''}
                    <p style="margin:6px 0 0;font-size:12.5px;">${esc(i.message)}</p>
                  </td>
                  <td>
                    <select data-inq-status="${esc(i.id)}" style="padding:6px 10px;border-radius:999px;border:1px solid var(--hairline);background:var(--canvas);font-size:12px;">
                      ${['New', 'Contacted', 'Booked', 'Archived'].map((s) => `<option value="${s}" ${i.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                    </select>
                  </td>
                  <td>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <a href="https://wa.me/${(i.phone || waNum).replace(/\D/g, '') || waNum}?text=${encodeURIComponent(`Hello ${i.fullName}, thank you for contacting RB Flower regarding your ${i.commissionType}.`)}" target="_blank" class="btn-outline btn-sm">WhatsApp</a>
                      <a href="mailto:${esc(i.email)}" class="btn-outline btn-sm">Email</a>
                      <button type="button" class="btn-outline btn-sm btn-danger" data-del-inq="${esc(i.id)}">Delete</button>
                    </div>
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="4">No inquiries match this filter.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
    $('#inq-filter').onchange = (e) => { state.inquiryFilter = e.target.value; renderInquiries(root); };
    $$('[data-inq-status]', root).forEach((sel) => {
      sel.onchange = async () => {
        try {
          await api(`/api/admin/inquiries/${sel.dataset.inqStatus}`, {
            method: 'PUT', body: JSON.stringify({ status: sel.value })
          });
          await refreshData();
          renderInquiries(root);
          toast('Status updated');
        } catch (ex) { toast(ex.message, true); }
      };
    });
    $$('[data-del-inq]', root).forEach((b) => {
      b.onclick = async () => {
        if (!confirm('Delete this inquiry?')) return;
        await api(`/api/admin/inquiries/${b.dataset.delInq}`, { method: 'DELETE' });
        await refreshData(); renderInquiries(root); toast('Inquiry deleted');
      };
    });
  }

  // ---------- 7. Website Content ----------
  function renderContent(root) {
    const d = state.data;
    root.innerHTML = `
      <form id="content-form">
        <div class="panel-card">
          <div class="panel-head"><h3>Hero Section</h3></div>
          <div class="grid-2">
            <div class="field"><label>Booking Badge</label><input id="c-hero-badge" value="${esc(d.hero.badge)}" /></div>
            <div class="field"><label>Main Headline</label><input id="c-hero-head" value="${esc(d.hero.heading)}" /></div>
          </div>
          <div class="field"><label>Hero Description</label><textarea id="c-hero-desc" rows="2">${esc(d.hero.description)}</textarea></div>
        </div>
        <div class="panel-card">
          <div class="panel-head"><h3>About RB Flower</h3></div>
          <div class="field"><label>Heading</label><input id="c-studio-head" value="${esc(d.studio.heading)}" /></div>
          <div class="field"><label>Paragraph 1</label><textarea id="c-studio-p1" rows="3">${esc(d.studio.paragraphs[0] || '')}</textarea></div>
          <div class="field"><label>Paragraph 2</label><textarea id="c-studio-p2" rows="3">${esc(d.studio.paragraphs[1] || '')}</textarea></div>
        </div>
        <div class="panel-card">
          <div class="panel-head"><h3>Founder Bio</h3></div>
          <div class="grid-2">
            <div class="field"><label>Name</label><input id="c-f-name" value="${esc(d.founder.name)}" /></div>
            <div class="field"><label>Role</label><input id="c-f-role" value="${esc(d.founder.role)}" /></div>
          </div>
          <div class="field"><label>Bio Paragraph 1</label><textarea id="c-f-p1" rows="3">${esc(d.founder.bio[0] || '')}</textarea></div>
          <div class="field"><label>Bio Paragraph 2</label><textarea id="c-f-p2" rows="3">${esc(d.founder.bio[1] || '')}</textarea></div>
        </div>
        <div class="panel-card">
          <div class="panel-head"><h3>The MB Experience</h3></div>
          <div class="field"><label>Heading</label><input id="c-exp-head" value="${esc(d.experience.heading)}" /></div>
          <div class="field"><label>Description</label><textarea id="c-exp-desc" rows="2">${esc(d.experience.description)}</textarea></div>
          <button type="submit" class="btn-dark">Save Website Content</button>
        </div>
      </form>
    `;
    $('#content-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api('/api/admin/content', {
          method: 'PUT',
          body: JSON.stringify({
            hero: { badge: $('#c-hero-badge').value, heading: $('#c-hero-head').value, description: $('#c-hero-desc').value },
            studio: { heading: $('#c-studio-head').value, paragraphs: [$('#c-studio-p1').value, $('#c-studio-p2').value].filter(Boolean) },
            founder: { name: $('#c-f-name').value, role: $('#c-f-role').value, bio: [$('#c-f-p1').value, $('#c-f-p2').value].filter(Boolean) },
            experience: { heading: $('#c-exp-head').value, description: $('#c-exp-desc').value }
          })
        });
        await refreshData();
        toast('Website content saved');
      } catch (ex) { toast(ex.message, true); }
    };
  }

  // ---------- 8. Contact & Security ----------
  function renderSettings(root) {
    const c = state.data.contact;
    const b = state.data.brand;
    root.innerHTML = `
      <form id="contact-form" class="panel-card">
        <div class="panel-head"><h3>Brand &amp; Contact Details</h3></div>
        <div class="grid-2">
          <div class="field"><label>Shop / Brand Name</label><input id="s-bname" value="${esc(b.fullName)}" /></div>
          <div class="field"><label>Booking Label</label><input id="s-booking" value="${esc(b.bookingLabel)}" /></div>
          <div class="field"><label>Phone Display</label><input id="s-phone" value="${esc(c.phone)}" /></div>
          <div class="field"><label>WhatsApp Digits (no +)</label><input id="s-wa" value="${esc(c.whatsappNumber)}" /></div>
          <div class="field"><label>Email</label><input id="s-email" type="email" value="${esc(c.email)}" /></div>
          <div class="field"><label>Instagram Handle</label><input id="s-igh" value="${esc(c.instagramHandle)}" /></div>
          <div class="field"><label>Instagram URL</label><input id="s-igu" value="${esc(c.instagramUrl)}" /></div>
          <div class="field"><label>Coordinates</label><input id="s-coords" value="${esc(c.coordinates)}" /></div>
        </div>
        <div class="field"><label>Shop Location Label</label><input id="s-loc" value="${esc(c.location)}" /></div>
        <div class="field"><label>Google Maps URL</label><input id="s-maps" value="${esc(c.mapsUrl)}" /></div>
        <button type="submit" class="btn-dark">Save Contact Details</button>
      </form>

      <form id="password-form" class="panel-card">
        <div class="panel-head"><h3>Admin Security — Change Password</h3></div>
        <div class="grid-2">
          <div class="field"><label>Current Password</label><input id="pw-cur" type="password" required /></div>
          <div class="field"><label>New Password (min 8 chars)</label><input id="pw-new" type="password" minlength="8" required /></div>
        </div>
        <button type="submit" class="btn-outline">Update Password</button>
      </form>
    `;

    $('#contact-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api('/api/admin/contact', {
          method: 'PUT',
          body: JSON.stringify({
            brand: { fullName: $('#s-bname').value, bookingLabel: $('#s-booking').value },
            contact: {
              phone: $('#s-phone').value, whatsappNumber: $('#s-wa').value,
              email: $('#s-email').value, instagramHandle: $('#s-igh').value,
              instagramUrl: $('#s-igu').value, coordinates: $('#s-coords').value,
              location: $('#s-loc').value, mapsUrl: $('#s-maps').value
            }
          })
        });
        await refreshData();
        toast('Contact details saved');
      } catch (ex) { toast(ex.message, true); }
    };

    $('#password-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api('/api/auth/password', {
          method: 'POST',
          body: JSON.stringify({ currentPassword: $('#pw-cur').value, newPassword: $('#pw-new').value })
        });
        $('#password-form').reset();
        toast('Password updated successfully');
      } catch (ex) { toast(ex.message, true); }
    };
  }

  document.addEventListener('DOMContentLoaded', bootAuth);
})();
