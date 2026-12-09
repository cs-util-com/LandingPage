// Writes the project list and the footer year into index.html, and the
// project list into llms.txt, so a crawler that runs no JavaScript sees
// every project with its links. script.js still fetches the list in the
// browser and replaces these cards with the live ones.
//
// Run by .github/workflows/render-static.yml (daily, on push to main and on
// demand), which commits only when the output changed. Node 22, no
// dependencies: `node scripts/render-static.mjs`. GITHUB_TOKEN, when set,
// only raises the API rate limit; the endpoint lists public repositories.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

/** The account's public repositories, newest update first (as script.js). */
export const REPOS_URL =
  'https://api.github.com/users/cs-util-com/repos?per_page=100&sort=updated';

const BLOG_URL = 'https://gps.csutil.com/blog/';

/** @param {unknown} text */
export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * `YYYY MM DD` of an ISO timestamp, in UTC (the live script shows the
 * visitor's local date, which differs by at most a day).
 * @param {string} iso
 */
export function formatDate(iso) {
  return new Date(iso).toISOString().slice(0, 10).replace(/-/g, ' ');
}

/**
 * An http(s) URL, trimmed, or '' for anything else. script.js has the same
 * check, so the live cards link where the static ones do.
 * @param {unknown} url
 */
export function webUrl(url) {
  const text = typeof url === 'string' ? url.trim() : '';
  return /^https?:\/\//i.test(text) ? text : '';
}

/**
 * @typedef {{ name: string, description?: string | null, html_url: string,
 *   homepage?: string | null, created_at: string, updated_at: string }} Repo
 */

/**
 * One project card, the same parts and classes script.js builds; the card
 * opens the homepage when there is one, else the repository.
 * @param {Repo} repo
 */
export function projectCardHtml(repo) {
  const homepage = webUrl(repo.homepage);
  const github = webUrl(repo.html_url);
  const target = homepage || github;
  const name = escapeHtml(repo.name);
  const link = (href, label) =>
    `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  const parts = [
    `<h3>${name}</h3>`,
    `<p>${escapeHtml(repo.description || 'No description available.')}</p>`,
    `<div class="meta">Created: ${formatDate(repo.created_at)}<br>Updated: ${formatDate(repo.updated_at)}</div>`,
    github ? link(github, 'View on GitHub') : '',
    homepage ? link(homepage, 'Open Project') : '',
  ].join('');
  const attrs = target
    ? ` class="project-card glass3d is-clickable" data-project-url="${escapeHtml(target)}" tabindex="0" role="link" aria-label="Open ${name} project in a new tab"`
    : ' class="project-card glass3d"';
  return `<div${attrs}>${parts}</div>`;
}

/** @param {Repo[]} repos */
export function projectsHtml(repos) {
  return repos.map((repo) => `\n                    ${projectCardHtml(repo)}`).join('') + '\n                    ';
}

/**
 * The page with the text between `<!-- name:start -->` and
 * `<!-- name:end -->` replaced.
 * @param {string} page
 * @param {string} name
 * @param {string} inner
 * @throws Error when the pair is missing or appears more than once.
 */
export function replaceBetween(page, name, inner) {
  const start = `<!-- ${name}:start -->`;
  const end = `<!-- ${name}:end -->`;
  if (page.split(start).length !== 2 || page.split(end).length !== 2) {
    throw new Error(`the page must hold the ${name} markers exactly once`);
  }
  const from = page.indexOf(start) + start.length;
  const to = page.indexOf(end);
  if (to < from) throw new Error(`the ${name} end marker comes before its start`);
  return page.slice(0, from) + inner + page.slice(to);
}

/**
 * @param {string} page index.html
 * @param {Repo[]} repos
 * @param {number} year the footer's year
 */
export function renderPage(page, repos, year) {
  return replaceBetween(replaceBetween(page, 'projects', projectsHtml(repos)), 'year', String(year));
}

/**
 * llms.txt: the site in one paragraph, then every project with its link
 * (homepage, else repository) and its description.
 * @param {Repo[]} repos
 */
export function llmsTxt(repos) {
  const lines = repos.map((repo) => {
    const url = webUrl(repo.homepage) || webUrl(repo.html_url);
    const description = (repo.description || '').trim();
    return `- [${repo.name}](${url})${description ? `: ${description}` : ''}`;
  });
  return [
    '# csutil.com',
    '',
    '> The open-source projects of cs-util-com on GitHub: libraries, web apps and demos, most of them running in the browser.',
    '',
    '## Projects',
    '',
    ...lines,
    '',
    '## More',
    '',
    `- [Blog](${BLOG_URL}): articles about the location-based WebXR project.`,
    '- [GitHub](https://github.com/cs-util-com): every repository.',
    '',
  ].join('\n');
}

/**
 * The repositories of a GitHub API answer.
 * @param {string} body the response text
 * @returns {Repo[]}
 * @throws Error when the body is not JSON, or not a non-empty list (an
 *   error object such as a rate-limit message): writing it would wipe the
 *   list from the page, so the job stops and the last list stays.
 */
export function parseRepos(body) {
  const repos = JSON.parse(body);
  if (!Array.isArray(repos) || repos.length === 0) {
    throw new Error('GitHub returned no repositories; the page is left as it is');
  }
  return repos;
}

async function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'csutil-landing-render' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await fetch(REPOS_URL, { headers });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${REPOS_URL}`);
  const repos = parseRepos(await response.text());
  const indexPath = join(root, 'index.html');
  const page = readFileSync(indexPath, 'utf8');
  writeFileSync(indexPath, renderPage(page, repos, new Date().getUTCFullYear()));
  writeFileSync(join(root, 'llms.txt'), llmsTxt(repos));
  console.log(`rendered ${repos.length} projects`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
