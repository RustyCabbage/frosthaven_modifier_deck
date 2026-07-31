# Frosthaven Modifier Deck

A static, client-side probability simulator for Frosthaven's attack
modifier deck — draw odds under Normal, Advantage, and Disadvantage,
with an editable deck (add/remove copies of any card) and a live bar
chart. No build step, no server, no backend to run — it's plain
HTML/CSS/JS. The only network request the page makes is loading two
public CDN scripts (Google Fonts and html2canvas, see below); nothing
is sent anywhere.

This is a web port of a Python/Matplotlib desktop version of the same
tool — same deck data, same combinatorial draw math, same undo/redo
semantics.

## Running it locally

No build step needed. Either:

- Double-click `index.html` to open it directly in a browser, or
- Serve the folder with any static server, e.g.:
  ```
  python3 -m http.server 8000
  ```
  then open `http://localhost:8000`.

## Deploying to GitHub Pages

1. Push this folder's contents to a GitHub repo (files at the repo root,
   or in a `/docs` folder — either works).
2. In the repo, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to "Deploy from a
   branch," pick the branch (and `/docs` folder if you used one), and
   save.
4. GitHub will publish the page at
   `https://<username>.github.io/<repo-name>/` within a minute or two.

No further configuration is needed — there's nothing to install or
build.

## Files

| File         | Contents                                                                 |
|--------------|---------------------------------------------------------------------------|
| `index.html` | Page structure                                                            |
| `style.css`  | All styling, layout, and responsive behavior                             |
| `logic.js`   | Deck data and probability math (pure functions, no DOM dependency)       |
| `chart.js`   | Canvas bar-chart renderer (pure function of a 2D context + data)         |
| `app.js`     | State, DOM rendering, event wiring, keyboard shortcuts, undo/redo, export|

`logic.js` and `chart.js` have no dependency on the DOM, which is what
made it possible to unit-test the probability math and visually
spot-check the chart rendering independently while building this.

`index.html` also loads [html2canvas](https://html2canvas.hertzen.com/)
from a CDN (`cdn.jsdelivr.net`) to power the "Export PNG" button — see
below. If you'd rather not depend on that CDN, download
`dist/html2canvas.min.js` from the project and reference it locally
instead; the export code checks for `window.html2canvas` and degrades
gracefully (falls back to exporting just the chart) if it isn't there.

## Keyboard shortcuts (desktop)

| Key(s)          | Action                          |
|------------------|----------------------------------|
| `Z` / `X` / `C`  | Normal / Advantage / Disadvantage draw mode |
| `1`–`9`, `↑`/`↓` | Select a modifier deck row      |
| `←` / `→`        | Decrease / increase the selected row's count |
| `R`              | Reset the selected row          |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo                  |
| `Ctrl+R`         | Reset the whole deck            |
| `Ctrl+P`         | Export the page as a PNG        |

(`Cmd` works as well as `Ctrl` on macOS.)

## Notes

- Miss and Double can't drop below 1 copy; every other card can't drop
  below 0. This mirrors the physical deck — a Frosthaven attack
  modifier deck always ships with exactly one Miss and one Double card.
- "Export PNG" screenshots the whole page (via html2canvas) at 2x
  resolution or your display's pixel ratio, whichever is higher — not
  just the chart. If html2canvas fails to load or the capture errors
  out, it automatically falls back to exporting just the chart at a
  fixed high resolution, and the status line says so.
- This is an unofficial fan-made tool. It isn't affiliated with or
  endorsed by Cephalofair Games.
