// Saves finished HTML for the public pages, so search engines and link previews (WhatsApp,
// Facebook) see the real content instead of an empty page.
//
//   node scripts/prerender.mjs [built-folder]      (default: dist)
//
// It serves the built folder itself, opens each public page in a headless browser with the
// backend stubbed out, waits for the page to finish rendering, and writes the result next to
// the built files (home.html, operators.html, ms.html, ms/operators.html, ...).
// dist/index.html is never touched: it stays the plain app shell for every other address.
//
// Browser: Google Chrome by default. PRERENDER_CHANNEL=chromium uses Playwright's own
// Chromium (npx playwright install chromium); any other value is passed as a Playwright channel.

import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))
const dist = path.resolve(process.argv[2] ?? 'dist')
const SITE = 'https://bassekolah.my'

// Public address -> key of its text in the language files (seo.<key>.title).
const PAGES = { '/': 'landing', '/operators': 'operators', '/about': 'about', '/contact': 'contact', '/terms': 'terms', '/privacy': 'privacy', '/signup': 'signup' }
const URLS = Object.keys(PAGES).flatMap((p) => [{ url: p, lang: 'en', base: p }, { url: p === '/' ? '/ms' : `/ms${p}`, lang: 'ms', base: p }])

const BRAND = { name: 'BasSekolah.my', icon_url: null, icon_svg_url: null, logo_url: null, logo_svg_url: null, version: null }

const locales = Object.fromEntries(
  ['en', 'ms'].map((l) => [l, JSON.parse(fs.readFileSync(path.join(here, `../src/i18n/locales/${l}.json`), 'utf8'))]),
)
const expectedTitle = (lang, base) => locales[lang].seo[PAGES[base]].title.replaceAll('{{brand}}', BRAND.name)

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml',
}

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error(`No build found in ${dist}. Run "npm run build" (or "npm run build:seo") first.`)
  process.exit(1)
}

// A tiny static server: real files as they are, everything else (including every address we are
// about to snapshot, even on a second run) gets the plain app shell.
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let file = path.join(dist, pathname)
  const isFile = file.startsWith(dist) && fs.existsSync(file) && fs.statSync(file).isFile()
  const isSnapshot = isFile && file.endsWith('.html') && path.basename(file) !== 'index.html'
  if (!isFile || isSnapshot || pathname === '/index.html') file = path.join(dist, 'index.html')
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${server.address().port}`

async function launch() {
  const channel = process.env.PRERENDER_CHANNEL ?? 'chrome'
  const useChannel = channel !== 'chromium'
  try {
    return await chromium.launch(useChannel ? { channel } : {})
  } catch (error) {
    if (!useChannel) throw error
    console.warn(`Could not start "${channel}" (${error.message.split('\n')[0]}); trying Playwright's Chromium.`)
    return await chromium.launch()
  }
}

const browser = await launch()
const rows = []
const problems = []

try {
  for (const { url, lang, base } of URLS) {
    // A fresh browser every time, so nothing (saved language, theme) leaks from one page to the next.
    const context = await browser.newContext({ locale: 'en-US', colorScheme: 'light', serviceWorkers: 'block' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))

    // No backend while building: the visitor is logged out and the brand is the built-in one.
    await page.route(/\/(api|sanctum)\//, (route) => {
      const target = new URL(route.request().url()).pathname
      const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
      if (target === '/api/brand') return json(200, BRAND)
      return json(401, {}) // /api/me and anything else: not logged in
    })

    const expected = expectedTitle(lang, base)
    const fail = (why) => problems.push(`${url}: ${why}`)
    try {
      await page.goto(origin + url, { waitUntil: 'domcontentloaded' })
      await page.waitForFunction(
        (title) => document.title === title && document.querySelector('link[rel="canonical"]') && document.getElementById('root')?.innerText?.length > 200,
        expected,
        { timeout: 20000 },
      )
      await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
      await page.waitForTimeout(400)
    } catch {
      fail(`did not finish rendering with the title "${expected}" (title is "${await page.title()}")`)
    }

    const state = await page.evaluate(() => ({
      title: document.title,
      lang: document.documentElement.lang,
      h1: document.querySelector('h1')?.textContent?.trim() ?? '',
      canonical: document.querySelector('link[rel="canonical"]')?.href ?? '',
      alternates: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => l.getAttribute('hreflang')),
      jsonLd: document.getElementById('route-jsonld') !== null,
      robots: document.querySelector('meta[name="robots"]')?.content ?? '',
      rootText: document.getElementById('root')?.innerText?.length ?? 0,
    }))

    const canonical = SITE + (lang === 'ms' ? (base === '/' ? '/ms' : `/ms${base}`) : base)
    if (state.title !== expected) fail(`title is "${state.title}", expected "${expected}"`)
    if (state.lang !== lang) fail(`html lang is "${state.lang}", expected "${lang}"`)
    if (!state.h1) fail('no h1')
    if (state.canonical !== canonical) fail(`canonical is "${state.canonical}", expected "${canonical}"`)
    if (!['en', 'ms', 'x-default'].every((h) => state.alternates.includes(h))) fail(`hreflang links missing (${state.alternates.join(',') || 'none'})`)
    if (!state.robots.startsWith('index')) fail(`robots is "${state.robots}"`)
    if (state.rootText < 200) fail('the page body is nearly empty')
    if (errors.length) fail(`page errors: ${errors.join(' | ')}`)

    // Only what the app would have written itself stays; the rest is a mid-render accident.
    await page.evaluate(() => {
      document.body.removeAttribute('style')
      document.documentElement.removeAttribute('style')
      document.body.removeAttribute('data-scroll-locked')
      // The "turn on JavaScript" notice is for the empty app shell; here the page is already there.
      document.querySelectorAll('noscript').forEach((node) => node.remove())
    })
    const html = '<!doctype html>\n' + (await page.evaluate(() => document.documentElement.outerHTML))
    const file = (url === '/' ? 'home' : url.slice(1)) + '.html'
    fs.mkdirSync(path.dirname(path.join(dist, file)), { recursive: true })
    fs.writeFileSync(path.join(dist, file), html)
    rows.push({ url, file, bytes: Buffer.byteLength(html), title: state.title })
    await context.close()
  }
} finally {
  await browser.close()
  server.close()
}

console.table(rows)
if (problems.length) {
  console.error('\nPrerender failed:\n - ' + problems.join('\n - '))
  process.exit(1)
}
console.log(`\nSaved ${rows.length} pages into ${dist}. Leave dist/index.html as it is.`)
