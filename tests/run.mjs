import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from './serve.mjs';

const server = await startServer();
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined });
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(15000);
const pageErrors = [];
page.on('pageerror', e => pageErrors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });
page.on('dialog', d => d.accept());

const examplePath = path.resolve('examples/m6-plan.json');
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const assert = (cond, msg) => { if (!cond) throw new Error(msg || 'Assertion failed'); };
const eq = (a, b, msg) => { if (a !== b) throw new Error((msg || 'Assertion failed') + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); };
const count = (rows, value) => rows.reduce((n, row) => n + row.filter(v => v === value).length, 0);

async function openEditor() {
  pageErrors.length = 0;
  await page.goto(server.url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__tileEditor && window.__tileEditor.ready);
}
async function getData() { return await page.evaluate(() => window.__tileEditor.getData()); }
async function setTool(id) { await page.locator(`#palette .tile-btn[data-tool="${id}"]`).click(); }
async function clickCell(col, row, fx = 0.5, fy = 0.5) {
  const box = await page.locator('#grid2d').boundingBox();
  const x = box.x + (20 + (col + fx) * 44) / 700 * box.width;
  const y = box.y + (20 + (row + fy) * 44) / 612 * box.height;
  await page.mouse.click(x, y);
  await page.waitForTimeout(35);
}
async function loadExample() {
  await page.locator('#load-json').setInputFiles(examplePath);
  await page.waitForFunction(() => {
    const d = window.__tileEditor.getData();
    return d.cells[2][3] === 'tile' && d.hEdges[2][3] === 2;
  });
}
async function download(buttonId) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator(buttonId).click()]);
  const file = await dl.path();
  return { name: dl.suggestedFilename(), path: file, bytes: fs.readFileSync(file) };
}
const svgCount = (selector) => page.locator(selector).count();

test('Editor boots with all tools', async () => {
  eq(await page.locator('#style-picker option').count(), 8, 'style preset count');
  eq(await page.locator('#palette .tile-btn').count(), 11, 'palette tool count');
  eq(await page.locator('#grid2d rect').count(), 196, '2D grid cells');
  assert(await page.locator('#iso path').count() > 0, 'isometric preview rendered');
  const d = await getData();
  eq(d.cells.length, 13, 'cell rows'); eq(d.cells[0].length, 15, 'cell columns');
  eq(d.hEdges.length, 14, 'horizontal edge rows'); eq(d.vEdges.length, 13, 'vertical edge rows');
});

test('Pointer painting fills a floor tile', async () => {
  await clickCell(5, 5);
  eq((await getData()).cells[5][5], 'floor', 'cell 5,5 floor');
});

test('Edge tools paint walls, windows and doors', async () => {
  await setTool('wall'); await clickCell(5, 5, 0.5, 0.05);
  eq((await getData()).hEdges[5][5], 1, 'north wall edge');
  await page.locator('#undo').click();
  eq((await getData()).hEdges[5][5], 0, 'wall edge undone');
  await setTool('window'); await clickCell(5, 5, 0.95, 0.5);
  eq((await getData()).vEdges[5][6], 2, 'east window edge');
  await setTool('door'); await clickCell(5, 5, 0.5, 0.95);
  eq((await getData()).hEdges[6][5], 3, 'south door edge');
});

test('Walls around tile and clear edges', async () => {
  await setTool('wallaround'); await clickCell(7, 7);
  let d = await getData();
  eq(d.hEdges[7][7], 1, 'north wall'); eq(d.hEdges[8][7], 1, 'south wall');
  eq(d.vEdges[7][7], 1, 'west wall'); eq(d.vEdges[7][8], 1, 'east wall');
  await setTool('cleararound'); await clickCell(7, 7);
  d = await getData();
  eq(d.hEdges[7][7], 0, 'north cleared'); eq(d.hEdges[8][7], 0, 'south cleared');
  eq(d.vEdges[7][7], 0, 'west cleared'); eq(d.vEdges[7][8], 0, 'east cleared');
});

test('Double window tool creates a merged window run', async () => {
  await setTool('doublewindow'); await clickCell(5, 5, 0.5, 0.05);
  const d = await getData();
  eq(d.hEdges[5][5], 2, 'first window edge'); eq(d.hEdges[5][6], 2, 'second window edge');
  eq(await svgCount('#iso path[fill="#7cc4d6"]'), 1, 'one glass run');
  assert(await svgCount('#iso line[stroke="#e6f3f8"]') >= 1, 'central mullion');
});

test('2D grid shows window edges', async () => {
  await setTool('doublewindow'); await clickCell(5, 5, 0.5, 0.05);
  eq(await svgCount('#grid2d line[stroke="#7cc4d6"]'), 2, 'two 2D window edges');
});

test('Wall tops are one merged footprint', async () => {
  await setTool('wallaround'); await clickCell(7, 7);
  eq(await page.locator('#iso .wall-top').count(), 1, 'single merged wall top');
  await loadExample();
  eq(await page.locator('#iso .wall-top').count(), 1, 'single merged example wall top');
});

test('Door leaves render behind wall occlusion', async () => {
  await loadExample();
  const order = await page.evaluate(() => {
    const paths = [...document.querySelectorAll('#iso path')];
    const top = paths.find(el => el.classList.contains('wall-top'));
    const doors = paths.filter(el => el.classList.contains('door-leaf'));
    return { topIndex: paths.indexOf(top), doorIndex: doors.length ? paths.indexOf(doors[0]) : -1, doors: doors.length };
  });
  assert(order.doors === 7, 'seven door leaves');
  assert(order.doorIndex >= 0 && order.topIndex > order.doorIndex, 'door leaves drawn before wall tops');
});

test('Door frames and handles stay visible over walls', async () => {
  await loadExample();
  const order = await page.evaluate(() => {
    const paths = [...document.querySelectorAll('#iso path')];
    const top = paths.find(el => el.classList.contains('wall-top'));
    const frames = [...document.querySelectorAll('#iso .door-frame')];
    const handles = [...document.querySelectorAll('#iso .door-handle')];
    return { topIndex: paths.indexOf(top), frameIndex: frames.length ? paths.indexOf(frames[0]) : -1, frames: frames.length, handles: handles.length };
  });
  eq(order.frames, 7, 'seven door frames');
  eq(order.handles, 7, 'seven door handles');
  assert(order.frameIndex > order.topIndex, 'door frames drawn after wall tops');
});

test('Window frames and glass overlays stay visible over walls', async () => {
  await loadExample();
  const order = await page.evaluate(() => {
    const paths = [...document.querySelectorAll('#iso path')];
    const top = paths.find(el => el.classList.contains('wall-top'));
    const frames = [...document.querySelectorAll('#iso .window-frame')];
    const overlays = [...document.querySelectorAll('#iso .window-glass-overlay')];
    return { topIndex: paths.indexOf(top), frameIndex: frames.length ? paths.indexOf(frames[0]) : -1, frames: frames.length, overlays: overlays.length, mullions: document.querySelectorAll('#iso .window-mullion-overlay').length };
  });
  eq(order.frames, 5, 'five window frames');
  eq(order.overlays, 5, 'five window glass overlays');
  eq(order.mullions, 3, 'three double-window mullions');
  assert(order.frameIndex > order.topIndex, 'window frames drawn after wall tops');
});

test('Style picker switches presets and round-trips through JSON', async () => {
  await loadExample();
  eq((await getData()).style, 'city', 'default style');
  await page.locator('#style-picker').selectOption('fallout');
  await page.waitForTimeout(100);
  eq((await getData()).style, 'fallout', 'fallout selected');
  eq(await page.locator('#iso .wall-top').getAttribute('fill'), '#b8a06a', 'fallout wall top');
  const dl = await download('#save-json');
  const saved = JSON.parse(dl.bytes.toString('utf8'));
  eq(saved.style, 'fallout', 'style saved in JSON');
  await page.locator('#style-picker').selectOption('modern');
  await page.waitForTimeout(100);
  eq(await page.locator('#iso .wall-top').getAttribute('fill'), '#d6dee6', 'modern wall top');
  await page.locator('#load-json').setInputFiles(dl.path);
  await page.waitForFunction(() => window.__tileEditor.getStyle() === 'fallout');
  eq(await page.locator('#iso .wall-top').getAttribute('fill'), '#b8a06a', 'fallout restored from JSON');
  await page.locator('#style-picker').selectOption('sims');
  await page.waitForTimeout(100);
  eq(await page.locator('#iso .wall-top').getAttribute('fill'), '#6bbfa5', 'sims wall top');
  const accent = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--accent').trim());
  eq(accent, '#58b895', 'sims UI accent');
});

test('Additional style presets render', async () => {
  await loadExample();
  const expected = { medieval: '#7a4a2b', cyberpunk: '#00d9ff', blueprint: '#e8f7ff', winter: '#5f9ec9' };
  for (const [key, fill] of Object.entries(expected)) {
    await page.locator('#style-picker').selectOption(key);
    await page.waitForTimeout(80);
    eq((await getData()).style, key, key + ' selected');
    eq(await page.locator('#iso .wall-top').getAttribute('fill'), fill, key + ' wall top');
  }
  await page.locator('#style-picker').selectOption('winter');
  await page.waitForTimeout(80);
  const accent = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--accent').trim());
  eq(accent, '#3d9bc5', 'winter UI accent');
});

test('View rotation and wall thickness', async () => {
  await page.locator('#rotate-view').click();
  eq(await page.evaluate(() => window.__tileEditor.getViewRot()), 1, 'view rotated');
  assert((await page.locator('#view-label').textContent()).includes('90'), 'view label 90');
  const wt = page.locator('#wall-thickness');
  await wt.fill('0.1');
  await wt.evaluate(el => el.dispatchEvent(new Event('change', { bubbles: true })));
  eq((await getData()).edgeThickness, 0.1, 'wall thickness');
});

test('Demo layout loads with double window', async () => {
  await page.locator('#load-demo').click();
  const d = await getData();
  eq(d.cells[5][5], 'wood', 'demo floor');
  eq(d.hEdges[5][6], 2, 'demo double window first'); eq(d.hEdges[5][7], 2, 'demo double window second');
  eq(d.hEdges[9][7], 3, 'demo door'); eq(d.vEdges[7][5], 3, 'demo side door');
  eq(await svgCount('#iso path[fill="#7cc4d6"]'), 2, 'demo glass runs');
  eq(await svgCount('#grid2d line[stroke="#7cc4d6"]'), 3, 'demo 2D windows');
});

test('Imports the corrected M6 JSON through the file input', async () => {
  await loadExample();
  const d = await getData();
  eq(count(d.cells, 'tile'), 19, 'tile cells'); eq(count(d.cells, 'wood'), 72, 'wood cells');
  eq(d.cells[2][3], 'tile', 'cell 2,3 tile'); eq(d.cells[2][10], 'wood', 'cell 2,10 wood');
  eq(d.cells[3][9], 'empty', 'cell 3,9 empty');
  eq(d.hEdges[2][3], 2, 'north double A'); eq(d.hEdges[2][4], 2, 'north double B');
  eq(d.hEdges[2][7], 2, 'north single window'); eq(d.hEdges[2][11], 2, 'north window');
  eq(d.hEdges[12][5], 2, 'south double A'); eq(d.hEdges[12][6], 2, 'south double B');
  eq(d.hEdges[12][9], 2, 'south double C'); eq(d.hEdges[12][10], 2, 'south double D');
  eq(d.vEdges[2][9], 3, 'corridor door'); eq(d.vEdges[6][4], 3, 'hall door');
  eq(d.hEdges[5][3], 3, 'service door'); eq(d.hEdges[5][4], 3, 'bath door');
  eq(d.hEdges[7][6], 3, 'south room door'); eq(d.hEdges[7][8], 3, 'south room door 2');
  eq(await svgCount('#grid2d line[stroke="#7cc4d6"]'), 8, '2D window edges');
  eq(await svgCount('#iso path[fill="#7cc4d6"]'), 5, 'merged glass runs');
});

test('Imports the attic unit 7 JSON', async () => {
  await page.locator('#load-json').setInputFiles(path.resolve('examples/attic-unit7.json'));
  await page.waitForFunction(() => window.__tileEditor.getData().cells[8][1] === 'floor');
  const d = await getData();
  eq(d.cells.length, 13, 'attic rows'); eq(d.cells[0].length, 15, 'attic cols');
  eq(d.cells[8][1], 'floor', 'stair cell'); eq(d.cells[3][4], 'wood', 'main room'); eq(d.cells[4][1], 'tile', 'small room');
  eq(d.hEdges[3][6], 2, 'main north window'); eq(d.vEdges[4][4], 3, 'door to main');
  eq(await page.locator('#iso .wall-top').count(), 1, 'merged attic wall top');
});

test('Importer accepts a transposed grid', async () => {
  const example = JSON.parse(fs.readFileSync(examplePath, 'utf8'));
  const tr = m => m[0].map((_, c) => m.map(row => row[c]));
  const transposed = { ...example, cells: tr(example.cells), hEdges: tr(example.vEdges), vEdges: tr(example.hEdges) };
  await page.evaluate(data => window.__tileEditor.loadData(data), transposed);
  await page.waitForFunction(() => window.__tileEditor.getData().cells[2][3] === 'tile');
  const d = await getData();
  eq(d.cells.length, 13, 'transposed rows'); eq(d.cells[0].length, 15, 'transposed cols');
  eq(d.hEdges[2][3], 2, 'transposed horizontal edge'); eq(d.vEdges[2][9], 3, 'transposed vertical edge');
  eq(await page.locator('#iso .wall-top').count(), 1, 'merged wall top');
});

test('Saves JSON download', async () => {
  await loadExample();
  const dl = await download('#save-json');
  eq(dl.name, 'tile-map.json', 'json filename');
  const d = JSON.parse(dl.bytes.toString('utf8'));
  eq(d.version, 2, 'json version'); eq(d.cells[2][3], 'tile', 'json cell'); eq(d.hEdges[2][3], 2, 'json edge');
});

test('Saves SVG download', async () => {
  await loadExample();
  const dl = await download('#save-svg');
  eq(dl.name, 'tile-map.svg', 'svg filename');
  const text = dl.bytes.toString('utf8');
  assert(text.includes('<svg'), 'svg markup'); assert(text.includes('id="iso"'), 'svg root id');
  assert(text.includes('7cc4d6'), 'svg window colour');
});

test('Saves PNG download', async () => {
  await loadExample();
  const dl = await download('#save-png');
  eq(dl.name, 'tile-map.png', 'png filename');
  assert(dl.bytes.length > 1000, 'png size');
  assert(dl.bytes[0] === 0x89 && dl.bytes[1] === 0x50 && dl.bytes[2] === 0x4e && dl.bytes[3] === 0x47, 'png signature');
});

test('Palette buttons select the tool', async () => {
  await page.locator('#palette .tile-btn[data-tool="window"]').click();
  eq(await page.evaluate(() => window.__tileEditor.getTool()), 'window', 'tool selected via palette');
  assert(await page.locator('#palette .tile-btn[data-tool="window"]').evaluate(el => el.classList.contains('active')), 'active class');
});

test('Clear and fill floor', async () => {
  await page.locator('#clear').click();
  let d = await getData();
  assert(d.cells.every(r => r.every(v => v === 'empty')), 'cleared cells');
  assert(d.hEdges.every(r => r.every(v => v === 0)), 'cleared horizontal edges');
  assert(d.vEdges.every(r => r.every(v => v === 0)), 'cleared vertical edges');
  await page.locator('#fill-floor').click();
  d = await getData();
  assert(d.cells.every(r => r.every(v => v === 'floor')), 'all cells floor');
});

let failed = 0;
const results = [];
console.log('Tile editor test suite');
for (const t of tests) {
  const t0 = Date.now();
  let error = null;
  try {
    await openEditor();
    await t.fn();
    if (pageErrors.length) throw new Error('Browser error: ' + pageErrors.join('; '));
  } catch (err) { error = err; }
  const ms = Date.now() - t0;
  results.push({ name: t.name, passed: !error, duration: ms, error: error ? String(error.message || error) : null });
  if (error) failed++;
  console.log(`${error ? '✗' : '✓'} ${t.name} (${ms} ms)`);
  if (error) console.log('   ' + (error.message || error));
}
console.log(`\n${results.length - failed}/${results.length} passed, ${failed} failed`);
await browser.close();
await server.close();
if (failed) process.exit(1);
