// Why these tests matter: Cloudflare Pages serves this repository as it is,
// and each of these files changes what a crawler gets without changing how
// the page looks: without 404.html every unknown address answers with the
// home page and status 200, a lost marker leaves the scheduled job nothing
// to fill, and a missing robots.txt, sitemap or canonical link hides the
// site from search. No other check would notice any of them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// Line endings normalised: a Windows checkout turns them into CRLF.
const read = (rel) => readFileSync(join(root, rel), 'utf8').split('\r\n').join('\n');

test('a top-level 404.html exists, so unknown addresses get a real 404', () => {
  // Pages treats a project without one as a single-page app.
  const page = read('404.html');
  assert.match(page, /<title>[^<]+<\/title>/);
  assert.match(page, /href="\/"/);
  assert.match(page, /<meta name="robots" content="noindex"/);
});

test('the home page carries the search and link-preview tags', () => {
  const page = read('index.html');
  assert.match(page, /<meta name="description" content="[^"]{50,200}">/);
  assert.match(page, /<link rel="canonical" href="https:\/\/www\.csutil\.com\/">/);
  for (const tag of ['og:title', 'og:description', 'og:type']) {
    assert.match(page, new RegExp(`<meta property="${tag}" content="[^"]+">`), tag);
  }
  assert.match(page, /<meta property="og:url" content="https:\/\/www\.csutil\.com\/">/);
});

test('the home page holds the markers the scheduled job fills, once each', () => {
  const page = read('index.html');
  for (const name of ['projects', 'year']) {
    assert.equal(page.split(`<!-- ${name}:start -->`).length, 2, name);
    assert.equal(page.split(`<!-- ${name}:end -->`).length, 2, name);
  }
});

test('the blog section links the blog on gps.csutil.com in plain HTML', () => {
  assert.match(read('index.html'), /<a href="https:\/\/gps\.csutil\.com\/blog\/"/);
});

test('robots.txt allows everything and names the sitemap', () => {
  const robots = read('robots.txt');
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.doesNotMatch(robots, /^\s*Disallow/im);
  assert.match(robots, /^Sitemap: https:\/\/www\.csutil\.com\/sitemap\.xml$/m);
});

test('sitemap.xml lists the home page', () => {
  const sitemap = read('sitemap.xml');
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(sitemap, /<loc>https:\/\/www\.csutil\.com\/<\/loc>/);
});

test('llms.txt exists and links the projects', () => {
  const llms = read('llms.txt');
  assert.match(llms, /^# csutil\.com\n/);
  assert.match(llms, /\]\(https:\/\/github\.com\/cs-util-com\//);
});

test('_redirects sends the old site addresses to their nearest page, permanently', () => {
  const rules = read('_redirects')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.split(/\s+/));
  const target = Object.fromEntries(rules.map(([from, to, status]) => [from, { to, status }]));
  for (const rule of rules) assert.equal(rule[2], '301', rule.join(' '));
  assert.equal(target['/home']?.to, '/');
  assert.equal(target['/home/*']?.to, '/');
  assert.equal(target['/updates']?.to, '/');
  assert.equal(target['/projects/cscore']?.to, 'https://github.com/cs-util-com/cscore');
  // The same addresses with a trailing slash (or below) were links too.
  assert.equal(target['/updates/*']?.to, '/');
  assert.equal(target['/projects/cscore/*']?.to, 'https://github.com/cs-util-com/cscore');
  assert.equal(target['/sitemap_index.xml']?.to, '/sitemap.xml');
  assert.equal(target['/sitemap-index.xml']?.to, '/sitemap.xml');
  // The old privacy address has no page here to send it to: it stays a 404.
  assert.equal(target['/legal/privacy'], undefined);
  assert.equal(target['/legal/*'], undefined);
});

test('_headers keeps the preview host and the repository files out of search', () => {
  const headers = read('_headers');
  assert.match(headers, /^https:\/\/:project\.pages\.dev\/\*\n\s+X-Robots-Tag: noindex$/m);
  for (const path of [
    '/README.md',
    '/AGENTS.md',
    '/package.json',
    '/scripts/*',
    '/tests/*',
    '/.github/*',
    '/LICENSE',
    '/gitignore.txt',
  ]) {
    assert.ok(headers.includes(`${path}\n  X-Robots-Tag: noindex`), path);
  }
});

test('the broken manifest path is gone for good', () => {
  assert.equal(existsSync(join(root, '.github/workflows/manifest.yml')), false);
  assert.equal(existsSync(join(root, 'scripts/build-manifest.js')), false);
  assert.doesNotMatch(read('script.js'), /repo-manifest/);
});
