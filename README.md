# Isometric tile map editor

![Isometric tile map editor](preview.png)

A standalone, single-file browser editor for building isometric tile maps.

- 15 × 13 grid of 1 m floor tiles
- thin walls on tile edges, not full wall tiles
- floor types: Empty, Floor, Wood, Tile
- edge tools: Wall, Window, Door, No edge
- **Walls around tile** and **Clear edges**
- wall thickness 0.08–0.30 m
- rotate the isometric view 90°
- undo, clear, fill empty with floor, demo layout
- save SVG, PNG, JSON and load JSON

Open `index.html` directly in a browser — no server, build step or internet connection is required. The demo button loads a small example room.

## Live page

https://kubakuzma.com/isometric-tile-editor/

## Files

- `index.html` — the complete editor (HTML + CSS + JavaScript, no external dependencies).
- `preview.png` — screenshot of the editor.
- `.nojekyll` — keeps GitHub Pages from running Jekyll.


## Example import: initial M6 plan

Download [`examples/m6-plan.json`](examples/m6-plan.json), open the editor and use **Load JSON**.

This is a 1 m tile approximation of the initial M6 inventory plan: room floors, edge walls, mapped doors and windows. It is a starting point — edit the walls/doors/windows in the editor as needed.

![M6 plan imported into the tile editor](examples/m6-plan-preview.png)
