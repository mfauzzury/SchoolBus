# Putting the site on the server (with search-friendly pages)

The app draws its pages in the browser, so Google and WhatsApp link previews would see an
almost empty page. `npm run build:seo` also saves a finished HTML copy of each public page
(7 pages, in English and Malay).

## 1. One-time setup on the machine that builds

- Node.js, then `npm ci` inside `frontend/`.
- A browser to draw the pages:
  - If Google Chrome is installed, nothing else is needed.
  - If not (typical on a Linux server): `npx playwright install --with-deps chromium`,
    then build with `PRERENDER_CHANNEL=chromium`.

## 2. Build, on every release

```bash
cd frontend
VITE_API_URL=https://bassekolah.my npm run build:seo
```

- `VITE_API_URL` is the address of the backend. Use the value above if the backend is on the same
  domain, as in the nginx example. If your backend has its own address, use that instead.
  Without it, the app looks for the backend on port 8000.
- The backend does not need to be running during the build.
- The build stops with an error if any public page does not render properly. Do not upload it then.
- Plain `npm run build` still works, but it does not make the finished pages.

## 3. Upload

Upload **everything inside `frontend/dist/`**, including `home.html`, `operators.html`, `ms.html`
and the `ms/` folder. Leave `index.html` as it is: it serves every private page.

## 4. Web server

`nginx.conf.example` (same folder) is a starting point. If you already have a working config,
copy over these parts only:

```nginx
location = / { try_files /home.html /index.html; }
location /   { try_files $uri $uri.html /index.html; }
```

If you start from the example:

- Set `root` and the certificate lines.
- The `/api/`, `/sanctum/` and `/storage/` blocks pass requests to a backend on port 8000. If Laravel
  runs through PHP-FPM, replace them with your PHP-FPM setup.
- In the backend `.env`, `FRONTEND_URL` should be `https://bassekolah.my` and
  `SANCTUM_STATEFUL_DOMAINS` should include `bassekolah.my`.

Run `nginx -t` before reloading. The example has not been run on a real nginx yet.

## 5. Check it

```bash
curl -s https://bassekolah.my/    | grep -o '<title>[^<]*'
curl -s https://bassekolah.my/ms  | grep -o '<title>[^<]*'
```

The two titles should differ (one English, one Malay). Then log in once as a parent and once as
an operator.

## 6. Tell the search engines

1. [Google Search Console](https://search.google.com/search-console): add `bassekolah.my`, then
   submit `https://bassekolah.my/sitemap.xml`.
2. [Bing Webmaster Tools](https://www.bing.com/webmasters): same sitemap.

New sites usually take a few weeks to show up in search results.

## If you add a public page later

Add it in `src/lib/seo.ts`, in `scripts/prerender.mjs` (`PAGES`) and in `public/sitemap.xml`.
