# Landing Page – Specification

---

## 1  Purpose & Objectives

* **Primary**: Showcase the open‑source projects from GitHub, readable for visitors and for crawlers that run no script.
* **Secondary**: Point to the blog, which lives on https://gps.csutil.com/blog/.

---

## 2  Global Layout & Theming

| Topic          | Requirement                                                                                |
| -------------- | ------------------------------------------------------------------------------------------ |
| Base theme     | Dark (`#121212` body). Light greys `#e0e0e0` for body text, pure white for headings & CTA. |
| Responsiveness | Fluid mobile‑first design, 320 px → ≥1920 px; **no horizontal scroll**.                    |
| Overflow       | Vertical scroll only; horizontal overflow hidden on `body` & `html`.                       |
| Fonts          | Google Fonts **Open Sans 400 / 600**.                                                      |
| Motion safety  | All animations disabled when `prefers‑reduced‑motion: reduce`.                             |

---

## 3  High‑Level Architecture

```
GitHub repo                GitHub Action (Node 22)                Cloudflare Pages (static)
┌──────────────┐  daily,   ┌────────────────────────┐  commit    ┌─────────────────────┐
│  main branch │  push,    │ node --test            │  on change │ /index.html         │
│              │ ────────► │ scripts/render-static  │ ─────────► │ /llms.txt, /404.html│
└──────────────┘  manual   │ writes the list into   │            │ /robots.txt, ...    │
                           │ index.html + llms.txt  │            └─────────────────────┘
                           └────────────────────────┘
```

* **Static list**: `scripts/render-static.mjs` fetches the public repository list and writes one card per project between the `<!-- projects:start -->` and `<!-- projects:end -->` markers of `index.html`, the footer year between the `year` markers, and `llms.txt`. It refuses an empty list, so a failed fetch never empties the page.
* **Action**: `.github/workflows/render-static.yml` runs daily, on every push to `main` and by hand; it commits only when the files changed. Its commit message carries no skip marker, because Cloudflare Pages skips such commits and the refreshed list must deploy.
* **Hosting**: Cloudflare Pages serves the repository root as it is (no build step). It is the only host: GitHub Pages is off for this repository.
* **Tests**: `npm test` (`node --test`, no dependencies) covers the render script and the crawler files.

---

## 4  Feature Breakdown & UI Behaviours

### 4.1  Hero Section (`100vh`)

| Element             | Behaviour                                                                                                                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title `csutil.com`  | Letters appear **sequentially**: translateY(+40 px) ➜ 0 and rotateX(90°) ➜ 0° with 50 ms stagger.                                                                                                                                                                            |
| CTA “Show Projects” | • Fades & slides up after the title sequence.<br>• **Hover**: tilts toward cursor via `perspective(500px)` transform, reaching up to ~10° on each axis and maintaining a −3 px lift while hovered.<br>• **Mouseout** resets transform; **Click** smooth‑scrolls to Projects section. |

### 4.2  Animated Background

| Asset                     | Details                                                                                                                                                                                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Blurred blobs             | 5 fixed-position `<div>`s below content (`z-index:1`). Each 500–750 px circle uses solid color fills defined in CSS variables, heavy blur (`filter: blur(280px)`), and alternating translate/scale keyframes ranging 25–35 s. An extra `.animated-blob` is injected for additional motion. |
| Decorative gradient tiles | Every project card shares the same radial gradient overlay whose `background-position` shifts over 20 s for a subtle glow.                                                                                                                                                                |

### 4.3  Projects Section

| Topic       | Implementation                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Data source | `https://api.github.com/users/cs-util-com/repos?per_page=100&sort=updated` (unauthenticated). The page ships the static list from §3; the live list replaces it on load, and when the live fetch fails the static cards stay and keep their click and tilt. |
| Grid        | CSS Grid with `grid-template-columns: repeat(auto‑fit,minmax(280px,1fr))`. Consistent card height by flex column layout.             |
| Card entry  | `opacity:0; translateY(50px); rotateX(15°)` ➜ `opacity:1; translateY(0); rotateX(0)` as card enters viewport (IntersectionObserver). The start state applies only under the `.js` class that `index.html` sets, so without script the cards stay visible. |
| Hover       | `transform:scale(1.03) rotateX(var(--rx)) rotateY(var(--ry)); box‑shadow` deepens. Mouse position maps to `--rx/ry` (tilt reaches roughly ±14°). |
| Depth       | Title, description, meta have incremental `transform:translateZ()` to create parallax while tilting.                                 |
| Fields      | Name, description (if any), `created_at`, `updated_at` (format `YYYY MM DD`), GitHub link (opens new tab), optional homepage link labelled **“Open Project”.** |
| Card click  | Entire card is keyboard and pointer clickable; opens homepage when available, otherwise the GitHub repository, in a new tab (`noopener`,`noreferrer`). |
| Error       | Only when the live fetch fails and the page has no static cards: *“Projects could not be loaded. View them on GitHub.”* + link. |

### 4.4  Blog Section

* One card linking https://gps.csutil.com/blog/ in plain HTML, styled as before (1 per row, max‑width 480 px, glassmorphism, hover lift).

### 4.5  Crawler Files

* `robots.txt` allows everything and names `sitemap.xml`, which lists the home page.
* `llms.txt` lists every project with its link and description (written by the render script).
* `404.html` is served with status 404 for every unknown address (`noindex`, a link home). Without it Cloudflare Pages would answer every address with the home page.
* `_redirects` sends the addresses of the earlier site on this domain to their nearest page with 301: `/home`, `/home/*` and `/updates` to `/`, `/projects/cscore` to its GitHub repository, `/sitemap_index.xml` and `/sitemap-index.xml` to `/sitemap.xml`. Every other old address is a 404.
* `_headers` sets `X-Robots-Tag: noindex` on the `*.pages.dev` copy of the site and on the repository files the deploy also serves (`README.md`, `AGENTS.md`, `package.json`, `scripts/`, `tests/`).
* `index.html` carries a description, a canonical link to https://www.csutil.com/ and Open Graph tags.

---

## 5  GitHub Action – `render-static.yml`

* Steps: checkout, Node 22, `node --test`, `node scripts/render-static.mjs` (with the workflow's `GITHUB_TOKEN` for a higher API rate limit), then a commit of `index.html` and `llms.txt` only when they changed.
* Permissions: `contents: write`, for that commit.
* Before its push the job rebases onto `main`, so a push to `main` during the run does not reject the commit.
* GitHub turns off scheduled workflows in a public repository after 60 days without activity in it; the push trigger and the manual run still work, and re-enabling the workflow restores the schedule.

---

## 6  Front‑End Tech Stack

* **HTML / ES6 / CSS** – no heavy frameworks.
* Utility libraries allowed: **IntersectionObserver polyfill**, **simpletilt.js** for tilt math (or handcrafted).
* No bundler and no build step: the repository root is the site.

---

## 7  Animation & Interaction Guidelines

| Guideline     | Detail                                                                               |
| ------------- | ------------------------------------------------------------------------------------ |
| Easing        | Use `cubic-bezier(0.25,0.8,0.25,1)` ease‑out for most transitions.                   |
| Duration      | Entry = 600 ms; hover lifts = 150 ms.                                                |
| Performance   | Use `will-change` for transform/opacity. Avoid animating layout‑affecting props.     |
| Accessibility | Disable all transforms/opacity changes >100 ms when `prefers-reduced-motion` active. |

---

## 8  Styling Tokens (CSS Custom Properties)

```css
:root {
  --bg: #121212;
  --card-bg: #1d1d1d;
  --text: #e0e0e0;
  --heading: #ffffff;
  --accent: #64B5F6;
  --radius: 8px;
  --shadow: 0 2px 6px rgba(0,0,0,.4);
}
```

---

## 9  Future Enhancements

* Add Contact / social section.
* Light‑mode toggle.
* Render the list in a Cloudflare Pages build step instead of the scheduled commit, so the list is fresh at every deploy and the history carries no refresh commits.
