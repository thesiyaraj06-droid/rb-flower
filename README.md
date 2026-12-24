# THE MB STUDIO — Luxury Wedding Photography & Cinematic Films

A complete, responsive wedding photography portfolio and secure CMS Admin Panel for **The MB Studio** (Junagadh, Gujarat), built with the warm ivory, stone, and safelight-bronze editorial aesthetic inspired by the reference site.

## Structure

- `server/server.js` — Express server serving `/`, `/admin`, public API, protected Admin CRUD API, and image uploads.
- `server/auth.js` — Server-side authentication (`crypto.scryptSync`, `crypto.timingSafeEqual`, HTTP-only `SameSite=Lax` sessions, rate limiting, and first-run setup lock).
- `server/store.js` — Atomic JSON persistence (`data/site-data.json`, `data/inquiries.json`) with rich initial seed data.
- `server/upload.js` — Multer 2.x validated image upload handler (`uploads/`, max 10 MB, JPG/PNG/WebP/AVIF).
- `public/index.html`, `public/css/styles.css`, `public/js/app.js` — Complete 12-section portfolio experience.
- `public/admin.html`, `public/css/admin.css`, `public/js/admin.js` — Protected Studio Admin Panel (`/admin`).
- `public/images/` — 12 bespoke editorial Indian wedding photographs.

## Running Locally

```bash
npm install
npm start
```

- Portfolio: `http://localhost:3000/`
- Admin Panel: `http://localhost:3000/admin`

## Admin Authentication & Deployment

No admin credentials are hardcoded anywhere in the codebase.

- **First-run setup**: When no admin account exists yet, opening `/admin` displays a one-time **Create Admin Account** screen. Once created, setup is permanently locked on the server (`data/admin.json`).
- **Environment variables (optional for deployment)**:
  - `PORT` — HTTP port (default `3000`).
  - `ADMIN_EMAIL`, `ADMIN_PASSWORD` (min 8 chars), `ADMIN_NAME` — Pre-initialize the admin account on first boot instead of using the setup UI.

## Before Going Live

1. Create your admin account on `/admin`.
2. Replace the sample client testimonials (`isPlaceholder: true`) with genuine couple reviews.
3. Attach MP4, YouTube, or Vimeo URLs to wedding films in **Films & Showcase**.
4. Verify your contact details, Google Maps link, and delete the `[Sample]` inquiry inside `/admin`.
