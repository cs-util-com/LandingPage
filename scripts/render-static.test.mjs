// Why these tests matter: the project list is written into index.html by a
// scheduled job, so a crawler that runs no JavaScript sees every project and
// its links. A wrong escape would let a repository description inject markup
// into the page, a marker mix-up would duplicate or drop the list, and a
// private endpoint would publish repositories that are not public. None of
// that shows up until the job runs on main, so the pure parts are held here.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  REPOS_URL,
  escapeHtml,
  formatDate,
  projectCardHtml,
  projectsHtml,
  replaceBetween,
  llmsTxt,
  renderPage,
  parseRepos,
  webUrl,
} from './render-static.mjs';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';

const repo = (over = {}) => ({
  name: 'cscore',
  description: 'A library',
  html_url: 'https://github.com/cs-util-com/cscore',
  homepage: 'https://cs-util-com.github.io/cscore/',
  created_at: '2019-01-15T10:00:00Z',
  updated_at: '2026-12-01T23:30:00Z',
  ...over,
});

test('reads the public repository list of the account, never a private one', () => {
  // The /users/<name>/repos endpoint returns public repositories only,
  // whatever token the job runs with.
  assert.equal(
    REPOS_URL,
    'https://api.github.com/users/cs-util-com/repos?per_page=100&sort=updated'
  );
});

test('escapes text so a description cannot add markup', () => {
  assert.equal(
    escapeHtml(`<script>"a" & 'b'</script>`),
    '&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;'
  );
});

test('formats dates the way the live script shows them, YYYY MM DD', () => {
  assert.equal(formatDate('2026-12-01T23:30:00Z'), '2026 12 01');
});

test('writes a card with the same parts the live script builds', () => {
  const html = projectCardHtml(repo());
  assert.match(html, /^<div class="project-card glass3d is-clickable"/);
  assert.match(html, /data-project-url="https:\/\/cs-util-com\.github\.io\/cscore\/"/);
  assert.match(html, /tabindex="0" role="link" aria-label="Open cscore project in a new tab"/);
  assert.match(html, /<h3>cscore<\/h3>/);
  assert.match(html, /<p>A library<\/p>/);
  assert.match(html, /<div class="meta">Created: 2019 01 15<br>Updated: 2026 12 01<\/div>/);
  assert.match(
    html,
    /<a href="https:\/\/github\.com\/cs-util-com\/cscore" target="_blank" rel="noopener noreferrer">View on GitHub<\/a>/
  );
  assert.match(
    html,
    /<a href="https:\/\/cs-util-com\.github\.io\/cscore\/" target="_blank" rel="noopener noreferrer">Open Project<\/a>/
  );
});

test('a project without a homepage opens its repository and has no Open Project link', () => {
  const html = projectCardHtml(repo({ homepage: '  ', description: null }));
  assert.match(html, /data-project-url="https:\/\/github\.com\/cs-util-com\/cscore"/);
  assert.doesNotMatch(html, /Open Project/);
  assert.match(html, /<p>No description available\.<\/p>/);
});

test('never writes a link that is not http(s)', () => {
  const html = projectCardHtml(repo({ homepage: 'javascript:alert(1)' }));
  assert.doesNotMatch(html, /javascript:/);
  assert.doesNotMatch(html, /Open Project/);
});

test('writes one card per repository, in the order given', () => {
  const html = projectsHtml([repo({ name: 'b' }), repo({ name: 'a' })]);
  assert.equal(html.match(/class="project-card/g)?.length, 2);
  assert.ok(html.indexOf('<h3>b</h3>') < html.indexOf('<h3>a</h3>'));
});

test('replaces only the text between one pair of markers', () => {
  const page = 'x<!-- list:start -->old<!-- list:end -->y';
  assert.equal(
    replaceBetween(page, 'list', 'new'),
    'x<!-- list:start -->new<!-- list:end -->y'
  );
  assert.throws(() => replaceBetween('no markers', 'list', 'new'), /list/);
  assert.throws(
    () => replaceBetween(`${page}<!-- list:start --><!-- list:end -->`, 'list', 'new'),
    /once/
  );
});

test('renders the list and the footer year into the page, and is stable', () => {
  const page =
    '<div><!-- projects:start --><!-- projects:end --></div>' +
    '<p>&copy; <!-- year:start -->2025<!-- year:end --> csutil.com</p>';
  const once = renderPage(page, [repo()], 2026);
  assert.match(once, /<h3>cscore<\/h3>/);
  assert.match(once, /<!-- year:start -->2026<!-- year:end -->/);
  // Rendering again with the same data changes nothing, so the job commits
  // only when the list or the year really changed.
  assert.equal(renderPage(once, [repo()], 2026), once);
});

test('writes llms.txt with every project and its link', () => {
  const text = llmsTxt([repo(), repo({ name: 'GeoTales', description: '', homepage: '' })]);
  assert.match(text, /^# csutil\.com\n/);
  assert.match(text, /\n> \S/);
  assert.match(text, /- \[cscore\]\(https:\/\/cs-util-com\.github\.io\/cscore\/\): A library\n/);
  assert.match(text, /- \[GeoTales\]\(https:\/\/github\.com\/cs-util-com\/cscore\)\n/);
  assert.match(text, /\(https:\/\/gps\.csutil\.com\/blog\/\)/);
});

test('parseRepos refuses an answer that would empty the page', () => {
  // The job overwrites index.html with whatever it gets: an empty list, an
  // object or a rate-limit message must stop it, so the last list stays.
  for (const body of ['[]', '{}', '{"message":"API rate limit exceeded"}', 'null']) {
    assert.throws(() => parseRepos(body), /no repositories/, body);
  }
  assert.throws(() => parseRepos('not json'));
  const repos = [{ name: 'a', html_url: 'https://github.com/x/a' }];
  assert.deepEqual(parseRepos(JSON.stringify(repos)), repos);
});

test('script.js picks the same card link as the static list', () => {
  // The live list replaces the static one on load: a homepage that is not
  // http(s) (a bare host, a javascript: URL) must be dropped by both, or the
  // card links change, or turn unsafe, once script runs.
  const source = readFileSync(fileURLToPath(new URL('../script.js', import.meta.url)), 'utf8');
  const context = { document: { addEventListener() {} } };
  runInNewContext(source, context);
  assert.equal(typeof context.webUrl, 'function', 'script.js defines webUrl at top level');
  const inputs = [
    'https://example.com/',
    ' http://example.com ',
    'HTTPS://EXAMPLE.COM',
    'www.example.com',
    'javascript:alert(1)',
    'ftp://example.com',
    '',
    null,
    undefined,
    42,
  ];
  for (const input of inputs) {
    assert.equal(context.webUrl(input), webUrl(input), String(input));
  }
  assert.equal(webUrl('www.example.com'), '');
  assert.equal(webUrl(' https://example.com '), 'https://example.com');
});
