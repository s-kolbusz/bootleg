# Bootleg

**The year-in-music recap YouTube Music should have shipped.** Upload your Google Takeout history and get 12 story-sized cards about your year, full stats and a taste match with a friend.

Live: **[bootleg.kolbusz.xyz](https://bootleg.kolbusz.xyz)**

![Bootleg](public/og-image.png)

## Why

In 2026 YouTube Music's official recap was a handful of numbers next to Spotify Wrapped. Bootleg is the unofficial take: it speaks Wrapped's language (top 5, minutes, listening personality, eras, sound map, a quiz, red and green flags) and comes in two tones, a roast and a gentler one, in Polish and English.

## Privacy by design

Nothing you upload leaves your browser.

- The Takeout ZIP is read in a Web Worker with a streaming unzip that opens only the central directory and the history file (`File.slice`), so a 1 GB export is parsed in about a second. The history file is found by its content, not its name, so localized exports work.
- There is no backend, no account, no cookies and no analytics. The result is kept in IndexedDB and can be deleted with one click.
- The only outside requests are optional cover lookups to the iTunes Search API, and the app says exactly what they contain. You can switch them off, or switch off your internet before uploading: the whole thing still works.
- A friend comparison travels in the URL fragment, which browsers never send to a server.

Full details are on the in-app privacy page (`#privacy`).

## Built with

Vite, React 19, TypeScript (strict), Tailwind CSS 4, Motion, fflate, Vitest. Deployed as static assets on Cloudflare Workers.

## Development

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # parser, copy and card logic tests
pnpm build        # production build in dist/
```

- `/#gallery` (dev only) renders all 12 cards for synthetic listener profiles, from 60 plays to 50 000, so copy and layout can be checked against data that isn't the author's. Profiles live in `src/lib/__fixtures__/galleryProfiles.ts`; rebuild them with `pnpm exec tsx scripts/gallery/build-datasets.ts`.
- `pnpm check:real <takeout.zip>` runs the parser on a real export and prints a summary.
- `pnpm run deploy` builds with the production URL and deploys to Cloudflare.

## License

Source-available under the [PolyForm Strict License 1.0.0](LICENSE.md). You may read the code and run it for personal, noncommercial purposes. You may not redistribute it, build on it or use it commercially. For anything else, get in touch: sebastian@kolbusz.xyz.

Bootleg is an independent project. It is not affiliated with, endorsed by or sponsored by Google, YouTube, Apple or Spotify. YouTube, YouTube Music, Google Takeout, iTunes, Apple and Spotify are trademarks of their respective owners.
