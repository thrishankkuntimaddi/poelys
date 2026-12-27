import type { Product } from './products';
import type { Post } from './site';

/* Title, description and canonical address of every page. Used twice: by the
   app as visitors move around, and by scripts/routes.mjs, which writes them
   into the HTML so search engines and link previews see them without scripts. */

export interface Meta { title: string; description: string; canonical: string; found: boolean }

export const ORIGIN = 'https://poelys.com';

export const PAGES: Record<string, { title: string; description: string; canonical?: string }> = {
  '/': { title: 'Poelys: a product studio', description: 'Poelys is a product studio. Software today, hardware tomorrow: Oruinwan, YorMenu, Expense Tracker, LearnViaNotes, SentinelFlight, Trackpad and more, growing on one tree.' },
  '/products': { title: 'Products · Poelys', description: 'Every Poelys product and its status: what is live, what is in beta, and what is still in the workshop.' },
  '/ecosystem': { title: 'The tree · Poelys', description: 'Poelys as one tree: every branch, every product, and what grows next.' },
  '/about': { title: 'About · Poelys', description: 'Poelys is an independent product studio building everyday software, research tools and hardware you can hold.' },
  '/careers': { title: 'Careers · Poelys', description: 'Work with Poelys, project by project and remotely. Show us what you made.' },
  '/partners': { title: 'Partners · Poelys', description: 'Partner with Poelys on products, hardware, research or distribution.' },
  '/journal': { title: 'Journal · Poelys', description: 'Notes from the studio: what we are building, why, and what we got wrong on the way.' },
  '/open-source': { title: 'Open source · Poelys', description: 'Poelys projects whose code you can read, and where to find it.' },
  '/developers': { title: 'Poelys API', description: 'One API for the services behind Poelys products. Coming soon: join the waitlist.' },
  '/pricing': { title: 'Pricing · Poelys', description: 'Most Poelys products are free to use. See the price and status of each one.' },
  '/status': { title: 'Status · Poelys', description: 'The current status of poelys.com and every Poelys product.' },
  '/contact': { title: 'Contact · Poelys', description: 'Write to the Poelys studio. A person reads every message.' },
  '/security': { title: 'Security · Poelys', description: 'How poelys.com is protected, and how to report a vulnerability.' },
  '/legal/privacy': { title: 'Privacy Policy · Poelys', description: 'What poelys.com records, what it never records, and how to turn it off.' },
  '/legal/terms': { title: 'Terms of Service · Poelys', description: 'The terms for using poelys.com.' },
  '/legal/cookies': { title: 'Cookie Notice · Poelys', description: 'No tracking cookies. What poelys.com keeps in your browser, and why.' },
  // Addresses from the previous site: same pages, so search engines are sent to the current address.
  '/privacy': { title: 'Privacy Policy · Poelys', description: 'What poelys.com records, what it never records, and how to turn it off.', canonical: '/legal/privacy' },
  '/terms': { title: 'Terms of Service · Poelys', description: 'The terms for using poelys.com.', canonical: '/legal/terms' },
};

export function metaFor(path: string, products: Product[], posts: Post[]): Meta {
  const page = Object.hasOwn(PAGES, path) ? PAGES[path] : undefined;
  if (page) return { title: page.title, description: page.description, canonical: ORIGIN + (page.canonical ?? path), found: true };
  const [, section, id, more] = path.split('/');
  if (!more && section === 'products') {
    const p = products.find((x) => x.id === id);
    if (p) return { title: `${p.name}: ${p.tagline} · Poelys`, description: p.summary || p.tagline, canonical: ORIGIN + path, found: true };
  }
  if (!more && section === 'journal') {
    const p = posts.find((x) => x.slug === id);
    if (p) return { title: `${p.title} · Poelys`, description: p.excerpt, canonical: ORIGIN + path, found: true };
  }
  return { title: 'Not found · Poelys', description: 'There is no page at this address.', canonical: ORIGIN + '/', found: false };
}
