<div align="center">

<img src="public/favicon.svg" width="88" alt="Bootleg logo" />

# Bootleg

### The YouTube Music Wrapped that YouTube forgot to make

Turn your YouTube Music history into shareable, Spotify Wrapped–style story cards: top artists, minutes, obsessions, your listening archetype and more. Free, no sign-up, and your data never leaves your browser.

[**Try it → bootleg.kolbusz.xyz**](https://bootleg.kolbusz.xyz)

[![Live](https://img.shields.io/badge/live-bootleg.kolbusz.xyz-ff1e42?style=flat-square)](https://bootleg.kolbusz.xyz)
![Runs in your browser](https://img.shields.io/badge/runs%20in-your%20browser-111116?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-111116?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-111116?style=flat-square&logo=typescript)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-111116?style=flat-square&logo=cloudflare)
[![License: PolyForm Strict](https://img.shields.io/badge/license-PolyForm%20Strict-111116?style=flat-square)](LICENSE.md)

<img src="docs/readme/cards.jpg" alt="Five Bootleg cards: year overview, minutes listened, top artist, top 5 artists and listening archetype" />

</div>

## Why Bootleg exists

Spotify users get Wrapped every December: a story full of stats, jokes and things worth sharing. In 2026, YouTube Music listeners got a handful of numbers. Bootleg is the unofficial recap, the bootleg recording that came out better than the official release.

It reads the listening history you can export from Google Takeout and builds the recap YouTube Music never shipped.

## What you get

| | |
|---|---|
| **Story cards** (1080×1920, ready for Instagram) | Your year, minutes listened, microgenres, sound map, eras, top artist with a quiz, top 5 artists, top 5 tracks, obsessions, listening archetype with red and green flags, discoveries vs. old favourites, and a summary card. More cards appear when your history has enough to show: the artist you have stayed loyal to the longest, the loop of the year, comebacks, a rising and a fading artist, your first track of the year, your most frequent featured guest, the song that lasted all year, long DJ sets and mixes, and what you searched for before pressing play |
| **Two tones** | *Roast* teases your habits; *Classic* celebrates them |
| **Full stats** | Plays by month, hour and weekday, searchable rankings of artists, tracks and genres |
| **Compare with a friend** | Send a link, your friend adds their history, you both get a taste-match card |
| **Polish and English** | Every card and screen in both languages |
| **Works for anyone** | Tested against synthetic listeners from 60 plays a year to 50,000, from one looped song to 2,500 artists |

<table>
  <tr>
    <td><img src="docs/readme/player.jpg" alt="Card player with share, compare, stats and customize actions" /></td>
    <td><img src="docs/readme/stats.jpg" alt="Full-screen stats: plays by month, hour and weekday" /></td>
  </tr>
</table>

## How to get your YouTube Music Wrapped

1. Open [Google Takeout](https://takeout.google.com/) and select only **YouTube and YouTube Music → history**.
2. Create the export and wait for Google's email (usually a few minutes).
3. Open [bootleg.kolbusz.xyz](https://bootleg.kolbusz.xyz) and drop in the ZIP (or just the `watch-history` file).
4. Swipe through your year, then share, compare or dig into the stats.

The app walks you through every step with mock-ups of the Google screens.

## Your data stays yours

Uploading an export of your Google account to a random website *should* feel suspicious. Here is exactly what happens:

- **The file is processed on your device.** A Web Worker reads the ZIP with a streaming unzip that opens only the history file, so even a 1 GB export is parsed in about a second. Nothing is uploaded: there is no server to upload it to.
- **No account, no cookies, no analytics, no ads.** Fonts are self-hosted.
- **Album covers are optional.** If you leave them on, your top tracks and artists are looked up in Apple's iTunes Search API, and the app tells you exactly what is sent.
- **Check it yourself:** turn off your internet before uploading. Everything still works.
- **Delete anytime.** Your result is stored only in this browser, and one button removes it.
- **Friend comparisons** travel in the URL fragment (`#…`), which browsers never send to a server.

## Under the hood

- **Parser** (`src/lib/takeout/`): a streaming ZIP reader (fflate, central directory + `File.slice`), detection of the history file by its content rather than its name (so localized exports work), HTML and JSON history formats, Polish and English date formats, music vs. regular-YouTube classification, sessions, loops, skips and streaks.
- **Cards** (`src/cards/`): React components rendered at 1080×1920 and exported as images. Copy adapts to the data: light and heavy listeners, a first year of history, a handful of artists or thousands.
- **App** (`src/setup/`, `src/player/`): a guided setup wizard, the card player, full-screen stats, the compare flow and a privacy page. One motion system, with reduced-motion support.
- **Stack:** Vite, React 19, TypeScript (strict), Tailwind CSS 4, Motion, Phosphor icons, Vitest. Deployed as static assets on Cloudflare Workers.

## Development

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # parser, copy and card logic tests
pnpm build        # production build in dist/
```

- **Card gallery:** `/#gallery` (dev only) shows every card for synthetic listener profiles, so copy and layout can be checked against data that isn't the author's. Profiles live in `src/lib/__fixtures__/galleryProfiles.ts`; rebuild them with `pnpm exec tsx scripts/gallery/build-datasets.ts`.
- **Real export check:** `pnpm check:real <takeout.zip>` runs the parser on a real export and prints a summary.
- **Deploy:** `pnpm run deploy` builds with the production URL and deploys to Cloudflare.

## License

Source-available under the [PolyForm Strict License 1.0.0](LICENSE.md). You may read the code and run it for personal, noncommercial purposes. You may not redistribute it, build on it or use it commercially. For anything else, get in touch: **sebastian@kolbusz.xyz**.

---

<div align="center">

Made by [Sebastian Kolbusz](https://kolbusz.xyz)

<sub>Bootleg is an independent project. It is not affiliated with, endorsed by or sponsored by Google, YouTube, Apple or Spotify. YouTube, YouTube Music, Google Takeout, iTunes, Apple and Spotify are trademarks of their respective owners.</sub>

</div>
