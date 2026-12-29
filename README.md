# kamilavil.com

Portfolio web of Kamila Vil – glass artist and designer. Static pages generated from `content.json`:

- `/` home, `/prace/` work (tabs Art design · Fine art · Exhibitions), `/prace/<id>/` one page per work or exhibition, `/o-mne/` about + CV, `/press/` press kit link
- `admin/` edits `content.json` in the browser and publishes all pages through the GitHub API; `admin/cms.js` renders them
- after editing `content.json` or `admin/cms.js` by hand run `node tools/build.mjs` to regenerate the pages
- `assets/site.css`, `assets/site.js` – shared styles and behaviour

- `img/` – photos in 480 / 960 / 1440 px webp
- `fonts/BethEllenCZ.woff2` – Beth Ellen (SIL OFL, see `fonts/OFL.txt`) with Czech glyphs added
- Hosted on GitHub Pages from `main` (root), custom domain `kamilavil.com` (`CNAME`)
