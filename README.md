# servicos.pedrosatin.com

My freelance services page, with a working site audit built into it. Paste a URL and it captures the page, reads its HTML and shows the Google PageSpeed score next to what to fix.

**[Try the audit at servicos.pedrosatin.com](https://servicos.pedrosatin.com)**. The page is in Brazilian Portuguese.

<img src="docs/img/home.png" alt="Home page with the headline and, below it, the field to audit a site">

- **Real data in the audit.** A Cloudflare Worker reads the HTML, `robots.txt` and sitemaps that the browser cannot fetch from another domain, and PageSpeed Insights supplies the score.
- **HTML that arrives complete.** The build renders the React page to static HTML, so crawlers read the text without running JavaScript.
- **One third-party script.** The page loads only Cloudflare Web Analytics from outside. Fonts are self-hosted, and the Content Security Policy blocks any script that is not listed.
- **One copy of the text.** The FAQ and service descriptions feed both the screen and the structured data, so the two cannot drift apart.

## Run it locally

Requires **Node 24 or newer**.

```bash
npm install
cp .env.example .env   # set the Worker URL

npm run worker:dev     # audit backend at http://localhost:8787
npm run dev            # site at http://localhost:5173
```

Use port **5173**: the Worker rejects origins outside `ALLOWED_ORIGINS`.

<details>
<summary>All commands</summary>

| Command | What it does |
|---|---|
| `npm run dev` | development server |
| `npm run build` | typecheck, client build, server build, and prerendering |
| `npm run preview` | serves `dist/` as in production |
| `npm run lint` | oxlint |
| `npm run typecheck` | typechecks the site and the Worker |
| `npm run worker:dev` | local Worker without wrangler, on port 8787 |
| `npm run worker:deploy` | deploys the Worker |
| `npm test` | runs the test suite (vitest) |
| `scripts/share-image.sh` | regenerates the share image (ImageMagick) |
| `scripts/apple-touch-icon.sh` | regenerates the iOS home screen icon |

</details>

<details>
<summary>Folder structure and Node version</summary>

```
src/site/      the landing page
src/lib/       audit engine, FAQ and service copy, structured data
src/fontes/    Inter (self-hosted); mono chrome uses the system stack
src/entry-server.tsx   static rendering used at build time
scripts/       prerendering, share image, and iOS icon generation
worker/        reads third-party HTML, robots.txt, and sitemaps
public/        favicon, robots.txt, sitemap.xml, _headers, images
assets-src/    originals that don't ship to the published site
```

Requires **Node 24 or newer**. It's the active LTS (Krypton), the version
pinned in `.nvmrc`, and the one deployment uses. On it, the Worker's local
dev server runs TypeScript directly, with no compile step and no
experimental flag.

Node 26 is Current, not LTS, and won't hit LTS until October 2026. A page
selling stability shouldn't run on a line that's still taking behavior
changes; the switch in October is a one-line edit to `.nvmrc`.

Design decisions live in `docs/adr/`.

</details>

<details>
<summary>Why the HTML ships pre-rendered</summary>

A lead page that talks about indexing can't hand a crawler
`<div id="root"></div>`. `build` runs twice: a client compile and a server
one that renders the same component to text and injects the result into
`index.html` (`scripts/prerender.mjs`). In the browser, React just hydrates
what's already on the page.

The check is the word count the script prints at the end of the build,
currently around 3,000 words. If that drops back to single digits,
something broke.

</details>

<details>
<summary>What the page loads from third parties</summary>

The only outside script is the Cloudflare Web Analytics beacon, which the edge
injects and `script-src` allows. Inter ships
from `src/fontes/` (license in `src/fontes/LICENCA.md`); monospace chrome uses
the system stack. There's no tag manager and no external widget.
WhatsApp clicks are counted by the site's own Worker (`src/lib/analytics.ts`).
The CSP in `public/_headers` enforces this in practice.
`style-src` and `font-src` are scoped to `'self'`, and `connect-src` lists,
one by one, the data sources the audit queries. Adding another third-party script
without touching that file simply won't work, which is the intended
behavior.

</details>

<details>
<summary>How the FAQ and structured data share one source</summary>

The FAQ (`src/lib/faq.ts`) and the service descriptions
(`src/lib/services.ts`) live as plain text in a single module. The
component renders that text, and `src/lib/structuredData.ts` builds the
JSON-LD from it (`FAQPage`, `OfferCatalog`, `Person`, `WebSite`,
`WebPage`). Google requires the declared answer to match what's on screen,
and with one copy of the text there's no way for them to drift apart.

The FAQ uses `<details>`, not React state: the answer stays in the HTML
always, not only once expanded. Before this, the answers, arguably the most
searchable part of the page, didn't exist for crawlers at all.

</details>

<details>
<summary>Deployment: Worker, PageSpeed key, GitHub environment and headers</summary>

PageSpeed requests go through the Worker, which keeps `PSI_KEY` out of browser assets.

1. **Worker first.** Set `ALLOWED_ORIGINS` under `[vars]` in
   `worker/wrangler.toml` to the final origins and run `npm run worker:deploy`
   (it passes `--env=""`, the top-level production environment). Production
   origins don't include localhost; local development reads `[env.dev.vars]`.
   The Worker answers only the hostnames in `ALLOWED_HOSTS`
   (`servicos-api.pedrosatin.com` in production) and returns 404 to any
   other. `workers.dev` and preview URLs are off.
   CI also publishes the Worker before Pages, because the site calls the
   Worker's `/pagespeed` route.
2. **PageSpeed key.** `PSI_KEY` is required in production. The deploy
   workflow copies `PSI_KEY` into the Worker before publishing it; if that
   secret is empty, the Worker keeps the value it already has. By hand, run
   `cd worker && npx wrangler secret put PSI_KEY --env=""`. Without a key the
   Worker falls back to Google's anonymous quota, shared across Cloudflare
   egress IPs, which usually answers 429. Keep the key restricted to the
   PageSpeed Insights API. The old `VITE_PSI_KEY` shipped in browser bundles;
   since November 2026 Google rejects it, and the deploy no longer reads it.
3. **GitHub environment and secrets.** On pushes and manual runs on `master`,
   the `release` job runs lint, types, tests and build, then deploys, all in
   one job that targets the `production` environment. Pull requests run only
   the `quality` job, which has no environment and cannot read its secrets.
   In GitHub, open **Settings → Environments**, create `production`, restrict
   deployment branches to `master` (under **Deployment branches and tags** →
   **Selected branches and tags**), and optionally add required reviewers.
   With required reviewers, each `release` run waits for approval before it
   starts, tests included. Move `CLOUDFLARE_API_TOKEN` and
   `PSI_KEY` into the `production` environment's secrets, then delete both
   from repository secrets so unprotected workflows or branches cannot read
   them. (`CLOUDFLARE_ACCOUNT_ID` may stay as-is or move to the environment as
   well.) After this move, rolling back to a workflow without `environment:`
   needs the repository secrets recreated first, or the deploy fails to
   authenticate.
4. **Updating pinned actions.** `.github/workflows/deploy.yml` and the
   composite action in `.github/actions/quality/action.yml` pin GitHub
   Actions to full 40-character commit SHAs instead of mutable tags.
   [`.github/dependabot.yml`](.github/dependabot.yml) opens weekly PRs for
   `github-actions` updates, keeping each SHA and version comment in sync. To
   update one manually, look up the tag's commit SHA and update both the SHA
   and its inline comment:

   ```bash
   gh api repos/actions/checkout/git/ref/tags/v7.0.1
   ```
5. **Site variables.** Set `VITE_AUDIT_ENDPOINT` to the Worker's custom
   domain, `https://servicos-api.pedrosatin.com`.
6. **Build and publish.** Command `npm run build`, output directory `dist`.
7. **Headers.** `public/_headers` ships with the build and sets HSTS, CSP,
   and cache rules. `connect-src` names the Worker's own domain
   (`servicos-api.pedrosatin.com`); if the Worker moves, update it there.
8. **Rate limiting.** The Worker's per-client limit lives in each isolate's
   memory. For an edge-wide limit, add the Cloudflare WAF rate limiting rule
   described in `worker/README.md`.
9. **After deploying**, run the audit tool against
   `servicos.pedrosatin.com` itself. That's the test that matters, since the
   tool and the site hosting it get judged by the same standard.

</details>

## Contributing

Issues and suggestions are welcome; please [open an issue](https://github.com/pedrosatin/pedrosatin-servicos/issues).

Made by [@pedrosatin](https://github.com/pedrosatin). MIT, see [LICENSE](./LICENSE).
