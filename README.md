# Isometric tile map editor

A multi-style isometric tile editor with City Builder, Sims, Fallout, Modern, Medieval, Cyberpunk, Blueprint and Winter presets.

![Isometric tile map editor](preview.png)

A standalone, single-file browser editor for building isometric tile maps.

- 15 × 13 grid of 1 m floor tiles
- thin walls on tile edges, not full wall tiles
- wall edges are unioned into one footprint, so corners render as merged walls rather than overlapping boxes
- door leaves are correctly occluded by walls, while bright door frames and handles are drawn as an overlay so every door stays visible
- window panes are correctly occluded, while bright window frames and glass overlays are drawn after walls so every window stays visible
- floor types: Empty, Floor, Wood, Tile
- edge tools: Wall, Window, Double window, Door, No edge
- double windows: two adjacent window edges merge into one wide window with a central mullion
- **Walls around tile** and **Clear edges**
- wall thickness 0.08–0.30 m
- rotate the isometric view 90°
- undo, clear, fill empty with floor, demo layout
- save SVG, PNG, JSON and load JSON

Open `index.html` directly in a browser — no server, build step or internet connection is required. The demo button loads a small example room.

## Live page

https://kubakuzma.com/isometric-tile-editor/

## Files

- `index.html` — the complete editor (HTML + CSS + JavaScript, no external runtime requests; the wall union uses an embedded copy of polygon-clipping, MIT).
- `preview.png` — screenshot of the editor.
- `.nojekyll` — keeps GitHub Pages from running Jekyll.


## Example import: initial M6 plan

Download [`examples/m6-plan.json`](examples/m6-plan.json), open the editor and use **Load JSON**.

This is the corrected 1 m tile layout of the initial M6 plan: room floors, edge walls, mapped doors and windows. Edit the walls/doors/windows in the editor as needed.

![M6 plan imported into the tile editor](examples/m6-plan-preview.png)


## Attic unit 7 example

Download [`examples/attic-unit7.json`](examples/attic-unit7.json), open the editor and use **Load JSON**.

This is the easy first-pass attic map on the same 15 × 13 grid:

- main room 7-0.03: **wood** floor
- small rooms 7-0.01 and 7-0.02: **tile** floor
- stair footprint from the plan: **floor** tiles
- 3 doors and 7 windows (5 window runs including two double windows)

The sloped roof, roof windows, columns and insulation are not modelled yet. This is a floor-plan approximation; edit it in the editor as needed.

![Attic unit 7 tile map](examples/attic-unit7-preview.png)

The importer also accepts a transposed grid (15 rows × 13 columns) and will transpose it automatically. If a JSON still fails, the error now reports the actual grid dimensions.



## Tests

The repo has a Node/Playwright test script — no browser test page or server-side test runner.

```bash
npm install
npx playwright install chromium
npm test
```

`npm test` starts a temporary local static server, opens the editor in headless Chromium, runs the suite and exits non-zero on failure. It covers editor boot, pointer painting, walls/windows/doors, thin wall edges, double windows, 2D window visibility, view rotation, wall thickness, the demo layout, corrected M6 JSON import, JSON/SVG/PNG downloads, palette selection, clear and fill.

To use the editor locally, run:

```bash
npm run serve
# http://127.0.0.1:4173/
```

GitHub Actions runs the same suite on every push and pull request (`.github/workflows/tests.yml`).

Wall geometry is unioned with an embedded copy of polygon-clipping (MIT) — see `vendor/polygon-clipping.LICENSE.md`.

The editor exposes a small `window.__tileEditor` hook used by the tests and integrations: `getData()`, `loadData()`, `setTool()`, `paint()`, `undo()`, `clear()`, `loadDemo()`, `rotateView()`, `setViewRot()`, `setWallThickness()` and `serializeSvg()`.


## Style presets

Use the **Style** picker in the header before exporting. Each preset changes the map palette, sky/background, walls, windows, doors and the editor UI:

- **City Builder** — bright grass, cream walls, terracotta tops, sky with sun and clouds
- **Sims** — soft pastel sky, cream walls, mint tops, white frames
- **Fallout** — dark olive/rust, muted floors, warm amber accents
- **Modern** — dark slate, teal glass, light grey wall tops
- **Medieval** — mossy ground, stone walls, timber tops, parchment sky
- **Cyberpunk** — dark violet, neon cyan and magenta, glowing accents
- **Blueprint** — deep blueprint blue, cyan and white linework
- **Winter** — snow base, ice-blue roofs, pale sky, white walls

![Eight tile-editor styles](styles.png)

The selected style is stored in JSON as `style` and is used by the SVG and PNG exports. Loading a JSON that contains a style restores it; JSON without a `style` keeps the current selection.
