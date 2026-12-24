# Joko Production

Site for Artem Koshevarov — wedding films and film photography, Los Angeles.

Static HTML/CSS/JS. No dependencies, no build step. Hosted on Cloudflare Pages.

```
index.html            all markup and copy
assets/css/site.css   styles (one font: Host Grotesk, self-hosted in assets/fonts)
assets/js/site.js     hero, filters, masonry fallback, viewer
assets/media/         hero cuts, photos (w/), films (films/), portrait, og image
_headers              Cloudflare Pages security and cache headers
```

## Run locally

Use a server that supports HTTP Range requests, otherwise video can't seek and the hero
chapters look broken:

```bash
npx wrangler pages dev .
```

(`python3 -m http.server` serves the page but can't seek video.)

## Content

All media comes from the @joko.production Instagram. Raw downloads and source footage live in
`assets/media/_raw/` (git-ignored; `ig/index.json` lists captions and dates).

- **Hero** — `hero-wide.mp4` (16:9, desktop) and `hero-tall.mp4` (9:16, phones) are the same
  montage cut from the films; `site.js` picks one by screen shape. Chapter buttons carry `data-t`
  (second in the montage) and `data-film` (index in the Films list, for "Watch the film").
  Chapters: Lake wedding 0s, Tent wedding 10s, Court 14.4s. On phones the chapters show as
  story bars and tapping the left/right edge skips.
- **Work** — every `<li class="frame">` is one photo in `assets/media/w/` (`slug.webp` up to
  1600px, `slug-s.webp` 640px). `data-cat`: any of `weddings portraits brands film`.
  Video tiles (`frame--video`) play a muted 6-second loop (`w/<film>-loop.mp4`, `.webp` poster)
  while on screen and open the full film with sound.
  Instagram caps resolution; swap in originals when available.
- **Films** — web encodes in `assets/media/films/` (4 films, ~43 MB). Only horizontal films with
  sound are listed. To keep the repo light, move films to Cloudflare R2 or Stream and change
  `data-video`.
- **Rates, About, Contact** — plain HTML in `index.html`.

After editing CSS/JS, bump the `?v=` number on their links in `index.html` (they are cached
for an hour by `_headers`).

## Deploy (Cloudflare Pages)

Pages → Create → connect this repo. Framework preset: **None**. Build command: empty.
Output directory: `/`. Every file must stay under Pages' 25 MB limit.
