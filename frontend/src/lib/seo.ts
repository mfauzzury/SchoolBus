/** The public address of the site, used for canonical links and social previews. Set VITE_SITE_URL to change it. */
export const SITE_URL = ((import.meta.env.VITE_SITE_URL as string | undefined) || 'https://bassekolah.my').replace(/\/$/, '')

/**
 * The pages search engines may index, and the key of the title and description for each
 * in the language files (`seo.<key>`). Every other page (logins, the parent, operator and
 * admin areas, each operator's own sign-up page) is kept out of search results.
 */
export const PUBLIC_PAGES: Record<string, string> = {
  '/': 'landing',
  '/operators': 'operators',
  '/about': 'about',
  '/contact': 'contact',
  '/terms': 'terms',
  '/privacy': 'privacy',
  '/signup': 'signup',
}

/** Questions on each page, as keys in the language files, for the FAQ markup. */
export const FAQ_KEYS: Record<string, { prefix: string; keys: string[] }> = {
  '/': {
    prefix: 'landing.faq',
    keys: [
      'findOperator',
      'prepare',
      'deposit',
      'billing',
      'payment',
      'changeDetails',
      'receipts',
      'security',
    ],
  },
  '/operators': {
    prefix: 'operatorsPage.faq',
    keys: ['free', 'setup', 'billing', 'payment', 'dataIsolation', 'parentsRegister', 'hiddenFees'],
  },
}
