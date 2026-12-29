<div align="center">

# X Stats

**A free, good-looking dashboard for any public X (Twitter) account.**<br>
Type a handle. No login, no API key, no database.

[**Live demo**](https://xstats.licorne.uk) · [Run your own](#run-your-own) · [How it works](#how-it-works) · [Report a bug](https://github.com/licorne26/x-stats/issues)

[![License: MIT](https://img.shields.io/badge/license-MIT-f8d24c)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-no%20framework-2a2a2a)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-2a2a2a)

<a href="https://xstats.licorne.uk/la_licorne9"><img src="docs/dashboard.png" alt="X Stats dashboard for @la_licorne9, with average views, best time to post, mutual rate and top circle" width="880"></a>

<sub>Real numbers from <a href="https://x.com/la_licorne9">@la_licorne9</a>. Everyone else is shown with a placeholder name and avatar.</sub>

</div>

## Features

- **Interaction circle**: who replies to the account, who it replies to and who reposts it
- **Mutual rate**: who goes both ways, who you chase, who chases you
- **Best time to post**, plus average views by weekday
- **Recent posts** in a weekly calendar, and the top performers
- **Follower sample**: new accounts, default avatars, follow-back bios, size buckets
- **Share images**: three looks, 12 to 100 people, as a PNG or an animated clip
- English and Chinese interface, for phone and desktop

| Circle | Dashboard card | Receipt |
|:---:|:---:|:---:|
| <img src="docs/share-circle.png" alt="Share image: interaction circle" width="260"> | <img src="docs/share-card.png" alt="Share image: dashboard card" width="260"> | <img src="docs/share-receipt.png" alt="Share image: receipt" width="260"> |

## Run your own

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/licorne26/x-stats.git
cd x-stats
npm install
npm run dev
```

To deploy to Cloudflare Workers (the free plan is enough to start):

```bash
npx wrangler login
npm run deploy
```

The site goes live on your `workers.dev` address.

### Configuration

| Setting | Where | What it does |
|---|---|---|
| `VITE_AUTHOR_NAME`, `VITE_AUTHOR_URL` | `.env` | Footer credit. An empty URL hides it. |
| `VITE_REPO_URL` | `.env` | GitHub links in the header and footer. Empty hides them. |
| `routes` | `wrangler.jsonc` | Your own domain |
| `CANONICAL_HOST` | `wrangler.jsonc` | Redirects every other host, such as `www`, to one address |
| `FX` | `worker/index.ts` | The FxEmbed API to read from |

Page titles, link previews, the sitemap and the address on share images follow your domain automatically.

## How it works

The browser asks a small Cloudflare Worker for data. The Worker reads the public [FxEmbed](https://github.com/FxEmbed/FxEmbed) API (fxtwitter), retries failed calls and caches the results at the edge. All the numbers are worked out in the browser.

| Path | What it does |
|---|---|
| `worker/index.ts` | API proxy, retries, cache, page metadata |
| `src/analyze.ts` | Turns posts and replies into numbers, no DOM |
| `src/main.ts` | Pages, search, cards and the share dialog |
| `src/render.ts` | Draws the share images on a canvas |
| `src/locales/` | Interface text, one file per language |

**Scoring:** a reply is 3 points and a repost 1.2. Two-way interaction counts x1.25.

## Limits

- **The data source is not always available.** Since mid-December 2026 the public fxtwitter instance has often refused requests, sometimes for hours. If an account was looked up in the last 3 days, the page usually shows that copy and its time instead. For steady use, run your own FxEmbed and point `FX` at it.
- Only recent posts are covered, and protected accounts show no posts.
- A first lookup can take up to a minute. Later ones are cached.
- Name suggestions depend on the upstream search, which is often off. Typing the full handle still works.

## Privacy

X Stats reads public data only, with no login, tracking or database.

- API responses are cached for up to 6 hours. The last good answer is kept for up to 3 days as a fallback, and images for up to 7 days.
- Recently viewed handles stay in your own browser.
- Fonts load from Google Fonts, and pictures from X's image servers.

## Contributing

Issues and pull requests are welcome. Run `npm run build` before opening a pull request; it type-checks and builds everything. To add a language, copy `src/locales/en.ts`, translate it and register it in `src/locales/index.ts`.

## License

[MIT](LICENSE). This is an independent project, not affiliated with or endorsed by X Corp.

Thanks to [FxEmbed](https://github.com/FxEmbed/FxEmbed) for the public API and [unavatar](https://unavatar.io) for the avatar fallback.
