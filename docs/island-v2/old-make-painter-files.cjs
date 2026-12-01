const fs = require('fs');
const html = fs.readFileSync('pond-map.html', 'utf8');
const tsrc = html.slice(html.indexOf('const TERRAIN = ['), html.indexOf('];', html.indexOf('const TERRAIN = [')) + 2);
const TERRAIN = eval(tsrc.replace('const TERRAIN =', '(').replace(/\];$/, '])'));
const BY_CH = Object.fromEntries(TERRAIN.map((t, i) => [t.ch, i]));
eval(fs.readFileSync('draft.js', 'utf8') + '; global.draftWorld = draftWorld;');
const w = draftWorld(BY_CH); const W = 512, H = 512;
const rows = (layer, f) => Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => f(layer[y * W + x])).join(''));
const terrain = rows(w.terrain, (v) => TERRAIN[v].ch), heights = rows(w.height, (v) => '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'[v]);
const per = Math.floor(100000 / W), n = Math.ceil(H / per);
fs.mkdirSync('out', { recursive: true });
for (let k = 0; k < n; k++) fs.writeFileSync(`out/part-${k}.json`, JSON.stringify({ from: k * per, terrain: terrain.slice(k * per, (k + 1) * per), heights: heights.slice(k * per, (k + 1) * per) }));
fs.writeFileSync('out/main.json', JSON.stringify({ version: 3, width: W, height: H, unitsPerSquare: 200,
  legend: Object.fromEntries(TERRAIN.map((t) => [t.ch, t.name])),
  pins: w.pins.map((p) => ({ type: p.type, x: p.x, y: p.y, ...(p.type === 'ramp' ? { dx: p.dx, dy: p.dy } : {}), text: p.text || '' })),
  updatedAt: new Date().toISOString(), parts: n, rowsPerPart: per }));
console.log(n, fs.readdirSync('out').map((f) => f + ' ' + fs.statSync('out/' + f).size));
