# Flying Sparrow — Western Wear & Long Dress Atelier (Full-Stack)

A complete, zero-dependency full-stack e-commerce platform for **Flying Sparrow** (Bangladesh), including the editorial storefront, REST API backend (`server.js`), persistent JSON database (`db.json`), and Admin Console (`/admin`).

## Included Files

- `server.js` — Zero-dependency Node.js HTTP server & REST API (`/api/store`, `/api/orders`, `/api/admin/*`)
- `db.json` — Auto-generated persistent database (seeded on first run)
- `package.json` — `npm start` entry point (Node 18+)
- `index.html`, `styles.css`, `data.js`, `app.js` — Responsive storefront
- `admin.html`, `admin.css`, `admin.js` — Admin Console UI (`/admin`)
- `assets/images/` — Editorial hero and studio lookbook photography

## Running Locally

```bash
npm start
```

- **Storefront:** `http://localhost:4173/`
- **Admin Console:** `http://localhost:4173/admin`
- **Default Admin Credentials:** `admin@flyingsparrow.com` / `SparrowAdmin2026!` (override with `ADMIN_EMAIL` and `ADMIN_PASSWORD` environment variables)
