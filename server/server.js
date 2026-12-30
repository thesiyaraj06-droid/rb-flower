const path = require('path');
const fs = require('fs');
const express = require('express');
const {
  newId,
  getSiteData,
  saveSiteData,
  getInquiries,
  saveInquiries
} = require('./store');
const {
  getAdmin,
  setAdmin,
  verifyPassword,
  createSession,
  getSessionFromReq,
  destroySession,
  destroyAllSessionsExcept,
  setSessionCookie,
  clearSessionCookie,
  checkRateLimit,
  recordFailedLogin,
  clearFailedLogins,
  requireAuth
} = require('./auth');
const { upload, UPLOAD_DIR } = require('./upload');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false }));

// Static assets & uploaded media
app.get('/favicon.ico', (_req, res) => {
  res.type('image/svg+xml').sendFile(path.join(PUBLIC_DIR, 'favicon.svg'));
});
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
app.use(express.static(PUBLIC_DIR, { index: false }));

function cleanStr(val, max = 500) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

function cleanUrl(val, allowEmpty = true) {
  const s = cleanStr(val, 1000);
  if (!s) return allowEmpty ? '' : '';
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

function slugify(text) {
  return cleanStr(text, 80)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'category';
}

function publicPayload(data) {
  const sortedCategories = [...(data.categories || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  const sortedPhotos = [...(data.photos || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  const sortedShowcase = [...(data.showcase || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  const sortedTestimonials = [...(data.testimonials || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  return {
    brand: data.brand,
    contact: data.contact,
    hero: data.hero,
    studio: data.studio,
    categories: sortedCategories,
    photos: sortedPhotos,
    showcase: sortedShowcase,
    founder: data.founder,
    process: data.process,
    experience: data.experience,
    testimonials: sortedTestimonials
  };
}

// ---------- Public API ----------
const V2_SITE_FILE = path.join(PUBLIC_DIR, 'site-data-v2.json');

app.get('/api/public/site', (_req, res) => {
  res.json(publicPayload(getSiteData()));
});

app.get('/api/v2/site', (_req, res) => {
  try {
    const raw = fs.readFileSync(V2_SITE_FILE, 'utf8');
    res.type('application/json').send(raw);
  } catch {
    res.status(404).json({ error: 'site-data-v2.json not found' });
  }
});

app.put('/api/admin/v2/site', requireAuth, (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object' || !payload.brand || !payload.hero) {
    return res.status(400).json({ error: 'Invalid RB Flower v2 data structure.' });
  }
  const tmp = `${V2_SITE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmp, V2_SITE_FILE);
  res.json({ ok: true, updatedAt: new Date().toISOString() });
});

app.post('/api/inquiries', (req, res) => {
  const fullName = cleanStr(req.body.fullName, 120);
  const email = cleanStr(req.body.email, 160).toLowerCase();
  const phone = cleanStr(req.body.phone, 40);
  const eventDate = cleanStr(req.body.eventDate, 40);
  const commissionType = cleanStr(req.body.commissionType, 80) || 'Wedding Florals';
  const message = cleanStr(req.body.message, 2500);

  if (!fullName || fullName.length < 2) {
    return res.status(400).json({ error: 'Please enter your full name.' });
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  if (!message || message.length < 10) {
    return res.status(400).json({ error: 'Please tell us a little more about your story (at least 10 characters).' });
  }

  const inquiry = {
    id: newId('inq'),
    fullName,
    email,
    phone,
    eventDate,
    commissionType,
    message,
    status: 'New',
    notes: '',
    createdAt: new Date().toISOString()
  };

  const inquiries = getInquiries();
  inquiries.unshift(inquiry);
  saveInquiries(inquiries);

  const site = getSiteData();
  const waNum = (site.contact && site.contact.whatsappNumber) || '918128802681';
  const waText = [
    `Hello ${site.brand?.fullName || 'RB Flower'},`,
    `My name is ${fullName}.`,
    `Commission: ${commissionType}`,
    eventDate ? `Event Date: ${eventDate}` : null,
    phone ? `Phone: ${phone}` : null,
    `Email: ${email}`,
    '',
    `Story: ${message}`
  ].filter(Boolean).join('\n');

  const whatsappUrl = `https://wa.me/${waNum.replace(/\D/g, '')}?text=${encodeURIComponent(waText)}`;
  return res.status(201).json({ ok: true, id: inquiry.id, whatsappUrl });
});

// ---------- Auth API ----------
app.get('/api/auth/status', (req, res) => {
  const admin = getAdmin();
  const session = getSessionFromReq(req);
  res.json({
    setupRequired: !admin,
    authenticated: Boolean(session),
    user: session ? { email: session.email, name: session.name } : null
  });
});

app.post('/api/auth/setup', (req, res) => {
  if (getAdmin()) {
    return res.status(403).json({ error: 'Admin account is already initialized.' });
  }
  const email = cleanStr(req.body.email, 160).toLowerCase();
  const name = cleanStr(req.body.name, 80) || 'Raj Thesiya';
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid admin email address.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }

  const created = setAdmin({ email, name, password });
  const token = createSession(created);
  setSessionCookie(req, res, token);
  return res.status(201).json({ ok: true, user: created });
});

app.post('/api/auth/login', (req, res) => {
  const ip = req.ip || req.socket?.remoteAddress || 'local';
  const rl = checkRateLimit(ip);
  if (!rl.allowed) {
    return res.status(429).json({ error: `Too many failed attempts. Please retry in ${rl.retrySec}s.` });
  }

  const admin = getAdmin();
  if (!admin) {
    return res.status(409).json({ error: 'Initial admin setup required.', setupRequired: true });
  }

  const email = cleanStr(req.body.email, 160).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  const emailMatch = email === admin.email;
  const passMatch = verifyPassword(password, admin.salt, admin.hash);
  if (!emailMatch || !passMatch) {
    recordFailedLogin(ip);
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  clearFailedLogins(ip);
  const token = createSession({ email: admin.email, name: admin.name });
  setSessionCookie(req, res, token);
  return res.json({ ok: true, user: { email: admin.email, name: admin.name } });
});

app.post('/api/auth/logout', (req, res) => {
  destroySession(req);
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/password', requireAuth, (req, res) => {
  const admin = getAdmin();
  const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
  if (!admin || !verifyPassword(currentPassword, admin.salt, admin.hash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }
  const updated = setAdmin({ email: admin.email, name: admin.name, password: newPassword });
  destroyAllSessionsExcept(req.adminSession.token);
  res.json({ ok: true, user: updated });
});

// ---------- Protected Admin API ----------
app.get('/api/admin/overview', requireAuth, (_req, res) => {
  const data = getSiteData();
  const inquiries = getInquiries();
  const newInquiries = inquiries.filter((i) => i.status === 'New').length;
  res.json({
    counts: {
      photos: data.photos.length,
      categories: data.categories.length,
      films: data.showcase.filter((s) => s.type === 'film').length,
      showcase: data.showcase.length,
      testimonials: data.testimonials.length,
      inquiries: inquiries.length,
      newInquiries
    },
    recentInquiries: inquiries.slice(0, 5)
  });
});

app.get('/api/admin/data', requireAuth, (_req, res) => {
  res.json({
    ...publicPayload(getSiteData()),
    inquiries: getInquiries()
  });
});

app.post('/api/admin/upload', requireAuth, (req, res) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Upload failed.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please select an image file.' });
    }
    return res.status(201).json({
      url: `/uploads/${req.file.filename}`,
      filename: req.file.filename,
      size: req.file.size,
      mimetype: req.file.mimetype
    });
  });
});

// Photos CRUD
app.post('/api/admin/photos', requireAuth, (req, res) => {
  const data = getSiteData();
  const image = cleanUrl(req.body.image, false);
  const title = cleanStr(req.body.title, 120);
  if (!title || !image) {
    return res.status(400).json({ error: 'Title and valid image URL are required.' });
  }
  const photo = {
    id: newId('ph'),
    title: title.toUpperCase(),
    caption: cleanStr(req.body.caption, 400),
    location: cleanStr(req.body.location, 100),
    year: cleanStr(req.body.year, 12) || String(new Date().getFullYear()),
    exif: cleanStr(req.body.exif, 100) || 'ISO 400 · F/2.8 · 1/500',
    frameCode: cleanStr(req.body.frameCode, 10) || `${20 + data.photos.length}A`,
    aspect: ['portrait', 'landscape', 'square'].includes(req.body.aspect) ? req.body.aspect : 'landscape',
    image,
    categories: Array.isArray(req.body.categories) ? req.body.categories.map((c) => cleanStr(c, 60)).filter(Boolean) : [],
    inRangefinder: Boolean(req.body.inRangefinder),
    inFilmstrip: req.body.inFilmstrip !== false,
    inPrintTable: Boolean(req.body.inPrintTable),
    order: Number(req.body.order) || data.photos.length + 1
  };
  data.photos.push(photo);
  saveSiteData(data);
  res.status(201).json(photo);
});

app.put('/api/admin/photos/:id', requireAuth, (req, res) => {
  const data = getSiteData();
  const idx = data.photos.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Photo not found.' });
  const existing = data.photos[idx];
  const nextImage = req.body.image !== undefined ? cleanUrl(req.body.image, false) : existing.image;
  if (!nextImage) return res.status(400).json({ error: 'Valid image URL is required.' });

  const updated = {
    ...existing,
    title: req.body.title !== undefined ? cleanStr(req.body.title, 120).toUpperCase() : existing.title,
    caption: req.body.caption !== undefined ? cleanStr(req.body.caption, 400) : existing.caption,
    location: req.body.location !== undefined ? cleanStr(req.body.location, 100) : existing.location,
    year: req.body.year !== undefined ? cleanStr(req.body.year, 12) : existing.year,
    exif: req.body.exif !== undefined ? cleanStr(req.body.exif, 100) : existing.exif,
    frameCode: req.body.frameCode !== undefined ? cleanStr(req.body.frameCode, 10) : existing.frameCode,
    aspect: ['portrait', 'landscape', 'square'].includes(req.body.aspect) ? req.body.aspect : existing.aspect,
    image: nextImage,
    categories: Array.isArray(req.body.categories) ? req.body.categories.map((c) => cleanStr(c, 60)).filter(Boolean) : existing.categories,
    inRangefinder: req.body.inRangefinder !== undefined ? Boolean(req.body.inRangefinder) : existing.inRangefinder,
    inFilmstrip: req.body.inFilmstrip !== undefined ? Boolean(req.body.inFilmstrip) : existing.inFilmstrip,
    inPrintTable: req.body.inPrintTable !== undefined ? Boolean(req.body.inPrintTable) : existing.inPrintTable,
    order: req.body.order !== undefined ? Number(req.body.order) || 1 : existing.order
  };
  data.photos[idx] = updated;
  saveSiteData(data);
  res.json(updated);
});

app.delete('/api/admin/photos/:id', requireAuth, (req, res) => {
  const data = getSiteData();
  const idx = data.photos.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Photo not found.' });
  const [removed] = data.photos.splice(idx, 1);
  saveSiteData(data);
  // Delete orphaned file if stored under /uploads/
  if (removed.image && removed.image.startsWith('/uploads/')) {
    const filePath = path.join(UPLOAD_DIR, path.basename(removed.image));
    const stillUsed = data.photos.some((p) => p.image === removed.image) ||
      data.showcase.some((s) => s.thumbnail === removed.image) ||
      data.testimonials.some((t) => t.image === removed.image);
    if (!stillUsed && fs.existsSync(filePath)) {
      fs.unlink(filePath, () => {});
    }
  }
  res.json({ ok: true, id: req.params.id });
});

// Categories CRUD
app.post('/api/admin/categories', requireAuth, (req, res) => {
  const data = getSiteData();
  const name = cleanStr(req.body.name, 60);
  if (!name) return res.status(400).json({ error: 'Category name is required.' });
  if (data.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    return res.status(409).json({ error: 'Category already exists.' });
  }
  const cat = {
    id: newId('cat'),
    name,
    slug: slugify(name),
    order: data.categories.length + 1
  };
  data.categories.push(cat);
  saveSiteData(data);
  res.status(201).json(cat);
});

app.put('/api/admin/categories/:id', requireAuth, (req, res) => {
  const data = getSiteData();
  const idx = data.categories.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Category not found.' });
  const oldName = data.categories[idx].name;
  const newName = cleanStr(req.body.name, 60) || oldName;
  data.categories[idx] = {
    ...data.categories[idx],
    name: newName,
    slug: slugify(newName)
  };
  // Cascade rename across photos
  if (newName !== oldName) {
    data.photos = data.photos.map((p) => ({
      ...p,
      categories: (p.categories || []).map((c) => (c === oldName ? newName : c))
    }));
  }
  saveSiteData(data);
  res.json(data.categories[idx]);
});

app.delete('/api/admin/categories/:id', requireAuth, (req, res) => {
  const data = getSiteData();
  const idx = data.categories.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Category not found.' });
  const [removed] = data.categories.splice(idx, 1);
  data.photos = data.photos.map((p) => ({
    ...p,
    categories: (p.categories || []).filter((c) => c !== removed.name)
  }));
  saveSiteData(data);
  res.json({ ok: true, id: req.params.id });
});

// Showcase / Films CRUD
app.post('/api/admin/showcase', requireAuth, (req, res) => {
  const data = getSiteData();
  const title = cleanStr(req.body.title, 140);
  const thumbnail = cleanUrl(req.body.thumbnail, false);
  if (!title || !thumbnail) {
    return res.status(400).json({ error: 'Title and valid thumbnail image are required.' });
  }
  const item = {
    id: newId('sc'),
    type: req.body.type === 'photography' ? 'photography' : 'film',
    featured: Boolean(req.body.featured),
    title,
    location: cleanStr(req.body.location, 80),
    year: cleanStr(req.body.year, 10) || String(new Date().getFullYear()),
    duration: cleanStr(req.body.duration, 20),
    frames: cleanStr(req.body.frames, 30),
    description: cleanStr(req.body.description, 500),
    thumbnail,
    videoUrl: cleanUrl(req.body.videoUrl, true),
    order: Number(req.body.order) || data.showcase.length + 1
  };
  if (item.featured) {
    data.showcase.forEach((s) => { s.featured = false; });
  }
  data.showcase.push(item);
  saveSiteData(data);
  res.status(201).json(item);
});

app.put('/api/admin/showcase/:id', requireAuth, (req, res) => {
  const data = getSiteData();
  const idx = data.showcase.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Showcase item not found.' });
  const existing = data.showcase[idx];
  const thumb = req.body.thumbnail !== undefined ? cleanUrl(req.body.thumbnail, false) : existing.thumbnail;
  if (!thumb) return res.status(400).json({ error: 'Valid thumbnail image is required.' });
  const updated = {
    ...existing,
    type: req.body.type !== undefined ? (req.body.type === 'photography' ? 'photography' : 'film') : existing.type,
    featured: req.body.featured !== undefined ? Boolean(req.body.featured) : existing.featured,
    title: req.body.title !== undefined ? cleanStr(req.body.title, 140) : existing.title,
    location: req.body.location !== undefined ? cleanStr(req.body.location, 80) : existing.location,
    year: req.body.year !== undefined ? cleanStr(req.body.year, 10) : existing.year,
    duration: req.body.duration !== undefined ? cleanStr(req.body.duration, 20) : existing.duration,
    frames: req.body.frames !== undefined ? cleanStr(req.body.frames, 30) : existing.frames,
    description: req.body.description !== undefined ? cleanStr(req.body.description, 500) : existing.description,
    thumbnail: thumb,
    videoUrl: req.body.videoUrl !== undefined ? cleanUrl(req.body.videoUrl, true) : existing.videoUrl,
    order: req.body.order !== undefined ? Number(req.body.order) || 1 : existing.order
  };
  if (updated.featured) {
    data.showcase.forEach((s) => { s.featured = false; });
  }
  data.showcase[idx] = updated;
  saveSiteData(data);
  res.json(updated);
});

app.delete('/api/admin/showcase/:id', requireAuth, (req, res) => {
  const data = getSiteData();
  const idx = data.showcase.findIndex((s) => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Showcase item not found.' });
  data.showcase.splice(idx, 1);
  saveSiteData(data);
  res.json({ ok: true, id: req.params.id });
});

// Testimonials CRUD
app.post('/api/admin/testimonials', requireAuth, (req, res) => {
  const data = getSiteData();
  const name = cleanStr(req.body.name, 100);
  const quote = cleanStr(req.body.quote, 900);
  if (!name || !quote) return res.status(400).json({ error: 'Client name and review text are required.' });
  const item = {
    id: newId('t'),
    name,
    location: cleanStr(req.body.location, 80),
    category: cleanStr(req.body.category, 60) || 'Wedding Florals',
    quote,
    image: cleanUrl(req.body.image, true) || '/images/flower-bouquet.jpg',
    isPlaceholder: Boolean(req.body.isPlaceholder),
    order: data.testimonials.length + 1
  };
  data.testimonials.push(item);
  saveSiteData(data);
  res.status(201).json(item);
});

app.put('/api/admin/testimonials/:id', requireAuth, (req, res) => {
  const data = getSiteData();
  const idx = data.testimonials.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Testimonial not found.' });
  const existing = data.testimonials[idx];
  data.testimonials[idx] = {
    ...existing,
    name: req.body.name !== undefined ? cleanStr(req.body.name, 100) : existing.name,
    location: req.body.location !== undefined ? cleanStr(req.body.location, 80) : existing.location,
    category: req.body.category !== undefined ? cleanStr(req.body.category, 60) : existing.category,
    quote: req.body.quote !== undefined ? cleanStr(req.body.quote, 900) : existing.quote,
    image: req.body.image !== undefined ? (cleanUrl(req.body.image, true) || existing.image) : existing.image,
    isPlaceholder: req.body.isPlaceholder !== undefined ? Boolean(req.body.isPlaceholder) : existing.isPlaceholder
  };
  saveSiteData(data);
  res.json(data.testimonials[idx]);
});

app.delete('/api/admin/testimonials/:id', requireAuth, (req, res) => {
  const data = getSiteData();
  const idx = data.testimonials.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Testimonial not found.' });
  data.testimonials.splice(idx, 1);
  saveSiteData(data);
  res.json({ ok: true, id: req.params.id });
});

// Inquiries CRM
app.get('/api/admin/inquiries', requireAuth, (_req, res) => {
  res.json(getInquiries());
});

app.put('/api/admin/inquiries/:id', requireAuth, (req, res) => {
  const list = getInquiries();
  const idx = list.findIndex((i) => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Inquiry not found.' });
  const validStatuses = ['New', 'Contacted', 'Booked', 'Archived'];
  if (req.body.status && validStatuses.includes(req.body.status)) {
    list[idx].status = req.body.status;
  }
  if (req.body.notes !== undefined) {
    list[idx].notes = cleanStr(req.body.notes, 1000);
  }
  list[idx].updatedAt = new Date().toISOString();
  saveInquiries(list);
  res.json(list[idx]);
});

app.delete('/api/admin/inquiries/:id', requireAuth, (req, res) => {
  const list = getInquiries();
  const idx = list.findIndex((i) => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Inquiry not found.' });
  list.splice(idx, 1);
  saveInquiries(list);
  res.json({ ok: true, id: req.params.id });
});

// Website Content
app.put('/api/admin/content', requireAuth, (req, res) => {
  const data = getSiteData();
  if (req.body.hero) {
    data.hero = {
      ...data.hero,
      badge: cleanStr(req.body.hero.badge, 60) || data.hero.badge,
      heading: cleanStr(req.body.hero.heading, 120) || data.hero.heading,
      description: cleanStr(req.body.hero.description, 400) || data.hero.description,
      primaryCta: cleanStr(req.body.hero.primaryCta, 40) || data.hero.primaryCta,
      secondaryCta: cleanStr(req.body.hero.secondaryCta, 40) || data.hero.secondaryCta
    };
  }
  if (req.body.studio) {
    data.studio = {
      ...data.studio,
      heading: cleanStr(req.body.studio.heading, 120) || data.studio.heading,
      paragraphs: Array.isArray(req.body.studio.paragraphs)
        ? req.body.studio.paragraphs.map((p) => cleanStr(p, 900)).filter(Boolean)
        : data.studio.paragraphs,
      stats: Array.isArray(req.body.studio.stats)
        ? req.body.studio.stats.slice(0, 4).map((s) => ({
            value: cleanStr(s.value, 20),
            label: cleanStr(s.label, 50),
            sub: cleanStr(s.sub, 50)
          }))
        : data.studio.stats
    };
  }
  if (req.body.founder) {
    data.founder = {
      ...data.founder,
      name: cleanStr(req.body.founder.name, 80) || data.founder.name,
      heading: cleanStr(req.body.founder.heading, 80) || data.founder.heading,
      role: cleanStr(req.body.founder.role, 80) || data.founder.role,
      city: cleanStr(req.body.founder.city, 80) || data.founder.city,
      bio: Array.isArray(req.body.founder.bio)
        ? req.body.founder.bio.map((p) => cleanStr(p, 900)).filter(Boolean)
        : data.founder.bio
    };
  }
  if (req.body.experience) {
    data.experience = {
      ...data.experience,
      heading: cleanStr(req.body.experience.heading, 120) || data.experience.heading,
      description: cleanStr(req.body.experience.description, 400) || data.experience.description,
      cta: cleanStr(req.body.experience.cta, 40) || data.experience.cta,
      background: cleanUrl(req.body.experience.background, true) || data.experience.background
    };
  }
  saveSiteData(data);
  res.json({ ok: true, data: publicPayload(data) });
});

// Contact & Brand Details
app.put('/api/admin/contact', requireAuth, (req, res) => {
  const data = getSiteData();
  if (req.body.brand) {
    data.brand = {
      ...data.brand,
      name: cleanStr(req.body.brand.name, 40) || data.brand.name,
      fullName: cleanStr(req.body.brand.fullName, 80) || data.brand.fullName,
      bookingLabel: cleanStr(req.body.brand.bookingLabel, 60) || data.brand.bookingLabel,
      footerNote: cleanStr(req.body.brand.footerNote, 300) || data.brand.footerNote
    };
    data.hero.badge = data.brand.bookingLabel.toUpperCase();
  }
  if (req.body.contact) {
    const c = req.body.contact;
    data.contact = {
      ...data.contact,
      phone: cleanStr(c.phone, 40) || data.contact.phone,
      whatsappNumber: cleanStr(c.whatsappNumber, 25).replace(/\D/g, '') || data.contact.whatsappNumber,
      whatsappPrefill: cleanStr(c.whatsappPrefill, 240) || data.contact.whatsappPrefill,
      email: cleanStr(c.email, 160) || data.contact.email,
      instagramHandle: cleanStr(c.instagramHandle, 80) || data.contact.instagramHandle,
      instagramUrl: cleanUrl(c.instagramUrl, true) || data.contact.instagramUrl,
      location: cleanStr(c.location, 140) || data.contact.location,
      shortLocation: cleanStr(c.shortLocation, 80) || data.contact.shortLocation,
      coordinates: cleanStr(c.coordinates, 60) || data.contact.coordinates,
      mapsUrl: cleanUrl(c.mapsUrl, true) || data.contact.mapsUrl,
      mapsEmbedUrl: cleanUrl(c.mapsEmbedUrl, true) || data.contact.mapsEmbedUrl
    };
  }
  saveSiteData(data);
  res.json({ ok: true, brand: data.brand, contact: data.contact });
});

// Page routes
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});
app.get('/admin/*', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});
app.get('/', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.use((err, _req, res, _next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  const admin = getAdmin();
  console.log(`\n  RB FLOWER running at http://localhost:${PORT}`);
  console.log(`  Admin Panel: http://localhost:${PORT}/admin (${admin ? 'Protected' : 'First-run setup open'})\n`);
});
