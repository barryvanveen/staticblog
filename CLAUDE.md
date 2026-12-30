# barryvanveen.nl

Personal blog. Hugo static site, styled with Tailwind CSS 4, hosted on Cloudflare Pages.

## Commands

- `nvm use && npm ci`: install dependencies. Hugo needs them to build the CSS (PostCSS/Tailwind).
- `hugo server`: local preview with live reload.
- `hugo -d <temp dir>`: check that the production build works. There are no tests or linters.
- `node scripts/weekly-update.js`: refresh `assets/music-data.json` and `assets/album-covers` from the public ListenBrainz API. Has no dependencies. Needs `LISTENBRAINZ_USERNAME`, loaded from `.env` locally and from GitHub secrets in CI. Hugo itself needs no environment variables.

## Content

- Articles are page bundles: `content/articles/<id>-<slug>/index.md`, with images in the same folder. Show images with the `figure` shortcode, declared under `resources` in the front matter.
- `content/books.md` is a manually maintained list, newest first per year. Update `lastmod` when editing it.
- The movies on `/about/cage` come from `assets/nicolas-cage-movies.json`, also maintained manually.
- The albums and artists on `/about/music` come from `assets/music-data.json` and `assets/album-covers`. These are generated, don't edit them by hand. `layouts/_default/music.html` depends on its structure.
- When a URL changes, add a redirect to `static/_redirects`.

## Deployment

- Work on a branch and open a PR. Merging to `main` deploys to production.
- Cloudflare Pages builds with `build.sh`, for both production and branch previews.
- `.github/workflows/weekly_deploy.yml` runs the music script every Friday and opens an auto-merging PR. It reads its Node version from `.nvmrc`.

## Upgrading Hugo

- Use the same Hugo version locally and on Cloudflare Pages. Read the release notes and upgrade on a separate branch.
- Build with the new version and fix all deprecation warnings.
- Update the version in `readme.md` and in the `HUGO_VERSION` variable on Cloudflare: first for Preview, then for Production just before merging.
