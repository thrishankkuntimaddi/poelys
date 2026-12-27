import type { Meta } from '../data/meta';

const set = (selector: string, attr: string, value: string) => document.head.querySelector(selector)?.setAttribute(attr, value);

/** Put a page's title, description and canonical address in the document head. */
export function applyMeta(m: Meta, loaded: boolean) {
  // Until the live config arrives, a missing page may just be a product added from the Console.
  if (!m.found && !loaded) return;
  document.title = m.title;
  set('meta[name="description"]', 'content', m.description);
  set('link[rel="canonical"]', 'href', m.canonical);
  set('meta[property="og:title"]', 'content', m.title);
  set('meta[property="og:description"]', 'content', m.description);
  set('meta[property="og:url"]', 'content', m.canonical);
  let robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (m.found) robots?.remove();
  else {
    if (!robots) { robots = document.createElement('meta'); robots.name = 'robots'; document.head.append(robots); }
    robots.content = 'noindex';
  }
}
