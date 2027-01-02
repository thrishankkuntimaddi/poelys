import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseList } from '../src/console/text';
import { metaFor, PAGES } from '../src/data/meta';
import { branches, products } from '../src/data/products';
import { posts } from '../src/data/site';
import { match } from '../src/lib/route';
import { buildSite, hostOf, mergeProducts, safeUrl, safeYouTube } from '../src/lib/site';

const parla = (over: object, draft = false) => mergeProducts({ products: { parla: over } }, draft).find((p) => p.id === 'parla')!;

describe('links', () => {
  it('keeps https, mailto and site paths; drops the rest', () => {
    for (const u of ['https://a.com/x', 'mailto:a@b.co', '/pricing']) expect(safeUrl(` ${u} `)).toBe(u);
    for (const u of ['https://', 'http://a.com', 'javascript:alert(1)', '//evil.com', '/\\evil.com', 'h', '', undefined]) expect(safeUrl(u)).toBe('');
  });
  it('names a host without throwing', () => {
    expect(hostOf('https://a.com/x')).toBe('a.com');
    expect(hostOf('/pricing')).toBe('poelys.com');
    expect(hostOf('https://')).toBe('');
    expect(hostOf(undefined)).toBe('');
  });
  it('reads YouTube ids', () => {
    expect(safeYouTube('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(safeYouTube('nope')).toBe('');
  });
});

describe('Console drafts', () => {
  const half = { links: { open: 'h' }, embed: 'ht', youtube: 'y', extraLinks: [{ label: '', url: '' }] };
  it('keeps half-typed values while editing', () => {
    expect(parla(half, true)).toMatchObject(half);
  });
  it('never puts them on the site', () => {
    expect(parla(half)).toMatchObject({ links: {}, embed: '', youtube: '', extraLinks: [] });
  });
  it('keeps a product with an empty name editable, and off the site', () => {
    const cfg = { products: { foo: { name: '', branch: 'work' } } };
    expect(mergeProducts(cfg, true).some((p) => p.id === 'foo')).toBe(true);
    expect(mergeProducts(cfg).some((p) => p.id === 'foo')).toBe(false);
    expect(parla({ name: ' ' }).name).toBe('Parla');
  });
  it('splits edited text into tidy lists', () => {
    expect(parseList('a \n\n b', /\n/)).toEqual(['a', 'b']);
    expect(parseList('a,b,c', /,/, 2)).toEqual(['a', 'b']);
  });
});

describe('routes', () => {
  it('matches, and survives malformed addresses', () => {
    expect(match('/products/:id', '/products/parla')).toEqual({ id: 'parla' });
    expect(match('/products/:id', '/products/%zz')).toBeNull();
  });
  it('gives every page its own address and title', () => {
    expect(metaFor('/products/parla', products, posts)).toMatchObject({ found: true, canonical: 'https://poelys.com/products/parla' });
    expect(metaFor('/privacy', products, posts).canonical).toBe('https://poelys.com/legal/privacy');
    for (const path of ['/nope', '/products/nope', '/constructor']) expect(metaFor(path, products, posts).found).toBe(false);
    for (const p of Object.values(PAGES)) if (p.canonical) expect(PAGES[p.canonical]).toBeDefined();
  });
});

describe('catalogue', () => {
  it('has unique ids, known branches, valid links and real icon files', () => {
    expect(new Set(products.map((p) => p.id)).size).toBe(products.length);
    for (const p of products) {
      expect(branches.some((b) => b.id === p.branch), p.id).toBe(true);
      for (const u of [...Object.values(p.links), ...(p.embed ? [p.embed] : [])]) expect(safeUrl(u), `${p.id} ${u}`).toBe(u);
      if (p.icon) expect(existsSync(`public${p.icon}`), p.icon).toBe(true);
    }
  });
  it('has unique journal addresses and valid post links', () => {
    expect(new Set(posts.map((p) => p.slug)).size).toBe(posts.length);
    for (const p of posts) if (p.link) expect(safeUrl(p.link.url), p.slug).toBe(p.link.url);
  });
  it('builds from an empty config', () => {
    expect(buildSite({}, true).visible).toHaveLength(products.length);
  });
});
