interface Poster {
  company: string
  title: string
  scan: string
  orVisit: string
  link: string
  idLabel: string
  code: string
  qrDataUrl: string
}

const STYLE = `
  @page { size: A4; margin: 18mm; }
  body { font-family: system-ui, sans-serif; text-align: center; color: #111; margin: 0; padding: 24px; }
  .company { font-size: 24px; font-weight: 600; margin: 0 0 8px; }
  h1 { font-size: 40px; line-height: 1.2; margin: 0 0 32px; text-wrap: balance; }
  img { width: 110mm; height: 110mm; }
  p { font-size: 20px; margin: 16px 0 0; }
  .link { font-weight: 600; margin-top: 4px; overflow-wrap: anywhere; }
  .code { font-size: 56px; font-weight: 700; letter-spacing: 0.25em; margin-top: 4px; }
`

/** Opens a one-page sign-up poster in a new tab and brings up the print dialog. */
export function printPoster(poster: Poster) {
  const win = window.open('', '_blank')
  if (!win) return
  const doc = win.document
  doc.title = `${poster.company} - ${poster.code}`

  const style = doc.createElement('style')
  style.textContent = STYLE
  doc.head.appendChild(style)

  // Text is set with textContent, so a company name can never be read as markup.
  const add = (tag: string, text: string, className = '') => {
    const el = doc.createElement(tag)
    el.textContent = text
    el.className = className
    doc.body.appendChild(el)
  }

  add('p', poster.company, 'company')
  add('h1', poster.title)

  const qr = doc.createElement('img')
  qr.alt = ''
  qr.onload = () => {
    win.focus()
    win.print()
  }
  qr.src = poster.qrDataUrl
  doc.body.appendChild(qr)

  add('p', poster.scan)
  add('p', poster.orVisit)
  add('p', poster.link, 'link')
  add('p', poster.idLabel)
  add('p', poster.code, 'code')
}
