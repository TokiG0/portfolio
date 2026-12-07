# Tushar Nadavadekar · Portfolio

A one-page portfolio set inside a living sky after Van Gogh's *The Starry Night* (1889, public domain).
The painting is generated in the browser: thousands of brush strokes flow through swirls, around the stars and the moon, and bend around your cursor.

- **Click the sky** to paint a new star.
- **Hover a star** to see a section, and click it to jump there.
- Plain HTML, CSS and JS: no build step and no dependencies (fonts come from Google Fonts).

## Files
- `index.html`: all content (sections I–VII)
- `css/style.css`: layout and styling
- `js/sky.js`: the painting (flow field, halos, moon, cypress, village)
- `js/main.js`: scroll veil, reveal animations, counters, active nav link

## Run locally
```powershell
python -m http.server 5500
```
Then open http://localhost:5500

## Deploy on GitHub Pages (free)
1. Create a repo, e.g. `portfolio`, and push this folder to it.
2. Repo → **Settings → Pages** → Source: *Deploy from a branch* → `main` / root → Save.
3. The site goes live at `https://<your-username>.github.io/portfolio/` within a minute or two.

Netlify (drag the folder onto app.netlify.com/drop) or Vercel (import the repo, framework "Other") work too.
