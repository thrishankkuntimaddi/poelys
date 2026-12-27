// Write a page per known route, each with its own title, description and canonical
// address, so deep links answer 200 from Caddy's file server and search engines and
// link previews see the right page. 404.html loads the app for every other address.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
// Node (22.18+) runs these TypeScript files directly.
import { metaFor, PAGES } from '../src/data/meta.ts';
import { products } from '../src/data/products.ts';
import { posts } from '../src/data/site.ts';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function render(m, robots) {
  let out = html;
  const put = (re, value) => {
    if (!re.test(out)) throw new Error(`index.html has no match for ${re}`);
    out = out.replace(re, (_, before, after) => before + esc(value) + after);
  };
  put(/(<title>)[^<]*(<\/title>)/, m.title);
  put(/(<meta name="description" content=")[^"]*(")/, m.description);
  put(/(<link rel="canonical" href=")[^"]*(")/, m.canonical);
  for (const k of ['property="og:title"', 'name="twitter:title"']) put(new RegExp(`(<meta ${k} content=")[^"]*(")`), m.title);
  for (const k of ['property="og:description"', 'name="twitter:description"']) put(new RegExp(`(<meta ${k} content=")[^"]*(")`), m.description);
  put(/(<meta property="og:url" content=")[^"]*(")/, m.canonical);
  return robots ? out.replace('</title>', `</title>\n    <meta name="robots" content="${robots}" />`) : out;
}

const write = (path, body) => {
  const file = path === '/' ? join(dist, 'index.html') : join(dist, path, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
};

const paths = [...Object.keys(PAGES), ...products.map((p) => `/products/${p.id}`), ...posts.map((p) => `/journal/${p.slug}`)];
const metas = paths.map((path) => [path, metaFor(path, products, posts)]);
for (const [path, m] of metas) write(path, render(m));

const missing = metaFor('/404', [], []);
write('/studio', render({ ...missing, title: 'Poelys Console', description: 'Private.' }, 'noindex'));
writeFileSync(join(dist, '404.html'), render(missing, 'noindex'));

const today = new Date().toISOString().slice(0, 10);
const urls = [...new Set(metas.map(([, m]) => m.canonical))].map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod></url>`);
writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
console.log(`routes: wrote ${paths.length + 1} pages + 404.html (${products.length} products, ${posts.length} posts)`);
