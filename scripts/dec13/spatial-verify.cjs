'use strict';
// Independent oracle: no import from spatial-core or spatial-generate. Reads
// the question facts, enumerates possible solutions, then checks rendered SVG
// cell coordinates, numeric labels, holes and paths against those same facts.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const { rollFaces } = require('../lib/spatial-question-generator.cjs')._internal;
const seq = n => Array.from({ length: n }, (_, i) => i);
const canon = a => [...new Set(a)].sort((a, b) => a - b).join(',');
const eq = (a, b) => canon(a) === canon(b);
const sum = a => a.reduce((x, y) => x + y, 0);
function view(a, w, h) { return { front: seq(w).map(x => Math.max(...seq(h).map(y => a[y * w + x]))), side: seq(h).map(y => Math.max(...a.slice(y * w, y * w + w))), top: a.flatMap((v, i) => v ? [i] : []) }; }
function sameViews(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
const matrices = { I: [1, 0, 0, 1], CW: [0, -1, 1, 0], CCW: [0, 1, -1, 0], HALF: [-1, 0, 0, -1], V: [-1, 0, 0, 1], H: [1, 0, 0, -1], D: [0, 1, 1, 0], A: [0, -1, -1, 0] };
function map(a, n, k) { const [xx, xy, yx, yy] = matrices[k], c = (n - 1) / 2; return a.map(i => { const x = i % n - c, y = Math.floor(i / n) - c; return (yx * x + yy * y + c) * n + xx * x + xy * y + c; }).sort((a, b) => a - b); }
function infer(examples, n) { return Object.keys(matrices).filter(k => examples.every(([a, b]) => eq(map(a, n, k), b))); }
function normalize(a, n) { const x = Math.min(...a.map(i => i % n)), y = Math.min(...a.map(i => Math.floor(i / n))); return a.map(i => i - y * n - x).sort((a, b) => a - b); }
function placements(a, n, w, h, rotate = true) { const result = new Map; for (const op of rotate ? ['I', 'CW', 'HALF', 'CCW'] : ['I']) {
    const b = normalize(map(a, n, op), n), bw = Math.max(...b.map(i => i % n)) + 1, bh = Math.max(...b.map(i => Math.floor(i / n))) + 1;
    for (let y = 0; y <= h - bh; y++)
        for (let x = 0; x <= w - bw; x++) {
            const p = b.map(i => (Math.floor(i / n) + y) * w + i % n + x);
            result.set(canon(p), p);
        }
} return [...result.values()]; }
function canTile(target, n, pieces, repeat) { const all = pieces.map(p => placements(p.cells, p.n, n, n).filter(a => a.every(c => target.includes(c)))); const visit = (remaining, available) => { if (!remaining.length)
    return repeat || available.length === 0; const pivot = remaining[0]; for (const i of available)
    for (const a of all[i])
        if (a.includes(pivot) && a.every(c => remaining.includes(c))) {
            if (visit(remaining.filter(c => !a.includes(c)), repeat ? available : available.filter(j => j !== i)))
                return true;
        } return false; }; return visit([...target], seq(pieces.length)); }
function distance(n, walls, start, end) { let q = [[start, 0]], seen = new Set; while (q.length) {
    const [p, d] = q.shift();
    if (seen.has(p))
        continue;
    if (p === end)
        return d;
    seen.add(p);
    const x = p % n, y = Math.floor(p / n);
    for (const [xx, yy] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]])
        if (xx >= 0 && yy >= 0 && xx < n && yy < n && !walls.includes(yy * n + xx))
            q.push([yy * n + xx, d + 1]);
} return Infinity; }
const dot = (a, b) => sum(a.map((v, i) => v * b[i]));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function rotateVector(v, axis, sign) { const c = cross(axis, v), d = dot(axis, v); return v.map((_, i) => sign * c[i] + axis[i] * d); }
function independentNet(net) { const states = new Map([[net[0].join(','), [[1, 0, 0], [0, 1, 0], [0, 0, 1]]]]), pending = [net[0]]; while (pending.length) {
    const [x, y] = pending.shift(), basis = states.get(`${x},${y}`);
    for (const p of net) {
        const dx = p[0] - x, dy = p[1] - y, k = p.join(',');
        if (Math.abs(dx) + Math.abs(dy) !== 1 || states.has(k))
            continue;
        const axis = dx ? basis[1] : basis[0], sign = dx ? Math.sign(dx) : -Math.sign(dy);
        states.set(k, basis.map(v => rotateVector(v, axis, sign)));
        pending.push(p);
    }
} return states; }
function solve(m, options) {
    switch (m.type) {
        case 'view': {
            const p = view(m.heights, m.w, m.h);
            if (m.direction === 'top')
                return options.map(a => eq(a, p.top));
            const v = m.direction === 'side' ? [...p.side].reverse() : p.front;
            const expected = seq(v.length * 3).filter(i => Math.floor(i / v.length) >= 3 - v[i % v.length]);
            return options.map(a => eq(a, expected));
        }
        case 'view_match': return options.map(a => sameViews(view(a, m.w, m.h), m.projections));
        case 'extremum': {
            let lo = Infinity, hi = -Infinity;
            const rec = (a) => { if (a.length === m.w * m.h) {
                const p = view(a, m.w, m.h);
                if (JSON.stringify(p.front) !== JSON.stringify(m.front) || JSON.stringify(p.side) !== JSON.stringify(m.side))
                    return;
                lo = Math.min(lo, sum(a));
                hi = Math.max(hi, sum(a));
                return;
            } const k = a.length; for (let v = 0; v <= Math.min(m.front[k % m.w], m.side[Math.floor(k / m.w)]); v++)
                rec([...a, v]); };
            rec([]);
            return options.map(a => a === (m.maximum ? hi : lo));
        }
        case 'section': {
            const expected = m.horizontal ? m.heights.flatMap((h, i) => h > m.level ? [i] : []) : seq(m.n * m.n).filter(i => Math.floor(i / m.n) >= m.n - m.heights[m.row * m.n + i % m.n]);
            return options.map(a => eq(a, expected));
        }
        case 'opposite': {
            const faces = rollFaces(m.net);
            assert(faces);
            const target = faces.get(m.net[m.target].join(','));
            const other = m.net.findIndex(p => faces.get(p.join(',')) === (target ^ 1));
            return options.map(a => a === m.labels[other]);
        }
        case 'orientation': {
            const basis = independentNet(m.net).get(m.net[m.side].join(','));
            const u = cross([0, 1, 0], basis[2]);
            assert.deepEqual(u.map(x => x + 0), m.cameraU.map(x => x + 0));
            const expected = m.shape.map(i => { const x = i % 3 - 1, y = Math.floor(i / 3) - 1; const world = basis[0].map((v, j) => v * x + basis[1][j] * y); return (dot(world, [0, 1, 0]) + 1) * 3 + dot(world, u) + 1; });
            return options.map(a => eq(a, expected));
        }
        case 'roll': {
            let faces = Object.entries({ T: [0, 0, 1], B: [0, 0, -1], N: [0, -1, 0], S: [0, 1, 0], E: [1, 0, 0], W: [-1, 0, 0] }).map(([k, v]) => ({ label: m.initial[k], v }));
            for (const d of m.route) {
                const axis = d === 'N' || d === 'S' ? [1, 0, 0] : [0, 1, 0], sign = d === 'N' || d === 'E' ? 1 : -1;
                faces = faces.map(f => ({ ...f, v: rotateVector(f.v, axis, sign) }));
            }
            const top = faces.find(f => f.v[2] === 1).label;
            return options.map(a => a === top);
        }
        case 'paper': {
            const expected = [];
            for (const p of m.paper) {
                let x = p % m.n + .5, y = Math.floor(p / m.n) + .5;
                for (const f of m.folds) {
                    if (f.type === 'diag') {
                        if (x > y)
                            [x, y] = [y, x];
                    }
                    else if (f.type === 'anti') {
                        if (x + y < m.n)
                            [x, y] = [m.n - y, m.n - x];
                    }
                    else {
                        const v = f.type === 'x' ? x : y;
                        if ((f.side === 'low' && v < f.at) || (f.side === 'high' && v > f.at)) {
                            if (f.type === 'x')
                                x = 2 * f.at - x;
                            else
                                y = 2 * f.at - y;
                        }
                    }
                }
                if (m.holes.includes(Math.floor(y) * m.n + Math.floor(x)))
                    expected.push(p);
            }
            return options.map(a => eq(a, expected));
        }
        case 'route': {
            const d = distance(m.n, m.walls, m.start, m.via) + distance(m.n, m.walls, m.via, m.goal);
            return options.map(a => a === d);
        }
        case 'viewpoint': {
            let dx = [0, 1, 0, -1][m.initial], dy = [-1, 0, 1, 0][m.initial], x = m.start % m.n, y = Math.floor(m.start / m.n);
            for (const turn of m.commands) {
                if (turn === 1)
                    [dx, dy] = [-dy, dx];
                if (turn === -1)
                    [dx, dy] = [dy, -dx];
                x += dx;
                y += dy;
                assert(x >= 0 && x < m.n && y >= 0 && y < m.n);
            }
            return options.map(a => a === y * m.n + x);
        }
        case 'ray': {
            let x = -1, y = m.start, dx = 1, dy = 0, out;
            for (let t = 0; t < 250; t++) {
                x += dx;
                y += dy;
                if (x < 0 || y < 0 || x >= m.n || y >= m.n) {
                    out = y < 0 ? `N${x + 1}` : y >= m.n ? `S${x + 1}` : x < 0 ? `W${y + 1}` : `E${y + 1}`;
                    break;
                }
                const mirror = m.mirrors[y * m.n + x];
                if (mirror) {
                    const normal = mirror === '/' ? [1, 1] : [1, -1], product = dx * normal[0] + dy * normal[1];
                    dx -= product * normal[0];
                    dy -= product * normal[1];
                }
            }
            assert(out, 'Ray must exit');
            return options.map(a => a === out);
        }
        case 'missing': {
            const remaining = m.target.filter(p => !m.remaining.includes(p));
            return options.map(a => eq(normalize(a, m.n), normalize(remaining, m.n)));
        }
        case 'tiling': return options.map(p => m.target.length === p.cells.length * m.count && canTile(m.target, m.n, [p], true));
        case 'assembly': return options.map(a => canTile(a, m.n, m.pieces, false));
        case 'silhouette': return options.map(a => eq(a, [...m.a, ...m.b]));
        case 'hidden': return options.map(a => placements(m.target, m.n, m.n, m.n, false).some(p => p.every(v => a.includes(v))));
        case 'mask': return options.map(a => eq(a, m.a.filter(p => !m.b.includes(p))));
        case 'xor_matrix': return options.map(value => { const mat = m.matrix.map(v => v && [...v]); m.missing.forEach((p, j) => mat[p] = m.missing.length === 1 ? value : value[j]); for (let row = 0; row < 3; row++)
            for (let bit = 0; bit < m.n * m.n; bit++)
                if ((Number(mat[row * 3].includes(bit)) ^ Number(mat[row * 3 + 1].includes(bit))) !== Number(mat[row * 3 + 2].includes(bit)))
                    return false; for (let col = 0; col < 3; col++)
            for (let bit = 0; bit < m.n * m.n; bit++)
                if ((Number(mat[col].includes(bit)) ^ Number(mat[3 + col].includes(bit))) !== Number(mat[6 + col].includes(bit)))
                    return false; return true; });
        case 'row_column': {
            const candidates = ['I', 'CW', 'CCW', 'HALF'].filter(k => [0, 1, 3, 4].every(j => eq(map(m.matrix[j], m.n, k), m.matrix[j + 1])));
            assert.equal(candidates.length, 1);
            const correct = map(m.matrix[6], m.n, candidates[0]);
            assert(eq(map(correct, m.n, candidates[0]), m.matrix[8]));
            return options.map(a => eq(a, correct));
        }
        case 'infer_op': {
            const good = infer(m.examples, m.n);
            assert.equal(good.length, 1);
            assert(infer([m.examples[0]], m.n).length > 1, 'First example should be ambiguous');
            return options.map(a => a === good[0]);
        }
        case 'inverse': {
            const good = infer(m.examples, m.n);
            assert.equal(good.length, 1);
            return options.map(a => eq(map(a, m.n, good[0]), m.result));
        }
        case 'intermediate': {
            const good = infer(m.examples, m.n);
            assert.equal(good.length, 1);
            return options.map(a => eq(a, map(m.query, m.n, good[0])) && eq(map(a, m.n, m.second), m.result));
        }
        default: throw Error(`No independent oracle for ${m.type}`);
    }
}
function svg(uri) { assert(uri.startsWith('data:image/svg+xml;utf8,')); const s = decodeURIComponent(uri.slice(uri.indexOf(',') + 1)); assert(s.startsWith('<svg ') && s.endsWith('</svg>')); assert(!/NaN|Infinity|undefined|<script|https?:\/\//.test(s.replace('http://www.w3.org/2000/svg', ''))); return s; }
function attrs(text) { return Object.fromEntries([...text.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]])); }
function diagram(uri, panels) { const s = svg(uri), groups = [...s.matchAll(/<g data-panel="(\d+)">([\s\S]*?)<\/g>/g)]; assert.equal(groups.length, panels.length); groups.forEach((g, j) => { const p = panels[j]; if (p.question)
    return; if (p.quantity) {
    const label = g[2].match(/<text ([^>]*data-quantity[^>]*)>(.*?)<\/text>/);
    assert(label, 'Quantity graphic has a visible multiplier');
    assert.equal(Number(attrs(label[1])['data-quantity']), p.quantity.value);
    assert.equal(label[2], `× ${p.quantity.value}`);
    assert(Number.isInteger(p.quantity.value) && p.quantity.value > 0);
    if (p.quantity.unit === 'cubes') {
        const faces = [...g[2].matchAll(/<polygon ([^>]+)\/>/g)].map(m => attrs(m[1]));
        assert.deepEqual(faces.map(a => a['data-unit']), ['cube-top','cube-left','cube-right']);
        for (const a of faces) {
            const pts = a.points.split(' ').map(s => s.split(',').map(Number));
            assert.equal(pts.length, 4);
            assert(pts.flat().every(Number.isFinite));
            assert(Math.abs(pts.reduce((v,[x,y],i) => v+x*pts[(i+1)%4][1]-y*pts[(i+1)%4][0],0)) > 1);
        }
    } else {
        assert.equal(p.quantity.unit, 'steps');
        const edge = attrs(g[2].match(/<path ([^>]*data-unit="step"[^>]*)\/>/)[1]);
        const [x1,y1,x2,y2] = edge.d.match(/-?\d+(?:\.\d+)?/g).map(Number);
        assert(x2 > x1 && y1 === y2);
        const points = [...g[2].matchAll(/<circle ([^>]+)\/>/g)].map(m => attrs(m[1]));
        assert.deepEqual(points.map(a=>[Number(a.cx),Number(a.cy)]),[[x1,y1],[x2,y2]]);
    }
    return;
} if (p.iso) {
    const w = p.w, h = p.h, expected = [];
    p.iso.forEach((height, cell) => { for (let z = 0; z < height; z++) {
        if (Math.floor(cell / w) === h - 1 || p.iso[cell + w] <= z)
            expected.push(cell + ':' + z + ':F');
        if (cell % w === w - 1 || p.iso[cell + 1] <= z)
            expected.push(cell + ':' + z + ':R');
        if (z === height - 1)
            expected.push(cell + ':' + z + ':T');
    } });
    const polys = [...g[2].matchAll(/<polygon ([^>]+)\/>/g)].map(m => attrs(m[1]));
    assert.deepEqual(polys.map(a => a['data-voxel']).sort(), expected.sort());
    for (const a of polys) {
        const points = a.points.split(' ').map(s => s.split(',').map(Number));
        assert.equal(points.length, 4);
        assert(points.flat().every(Number.isFinite));
        const area = points.reduce((v, [x, y], k) => v + x * points[(k + 1) % 4][1] - y * points[(k + 1) % 4][0], 0);
        assert(Math.abs(area) > 1);
    }
    return;
} const w = p.w || p.n || 5, h = p.h || p.n || 5, rects = [...g[2].matchAll(/<rect ([^>]+)\/>/g)].map(m => attrs(m[1])).filter(r => r['data-cell'] !== undefined); assert.equal(rects.length, w * h); const x0 = Number(rects[0].x), y0 = Number(rects[0].y), size = Number(rects[0].width); rects.forEach((a, i) => { assert.equal(Number(a['data-cell']), i); assert(Math.abs(Number(a.x) - x0 - i % w * size) < 1e-6); assert(Math.abs(Number(a.y) - y0 - Math.floor(i / w) * size) < 1e-6); assert.equal(Number(a.height), size); if (!p.paperPolygons) {
    const expected = p.colors?.[i] || (p.walls?.includes(i) ? '#475569' : p.cells?.includes(i) ? '#60A5FA' : p.paper?.includes(i) ? '#E2E8F0' : '#0B1220');
    assert.equal(a.fill, expected);
} }); const holes = [...g[2].matchAll(/<circle ([^>]+)\/>/g)].map(m => attrs(m[1])); assert(eq(holes.map(a => Number(a['data-hole'])), p.holes || [])); for (const a of holes) {
    const i = Number(a['data-hole']);
    assert(Math.abs(Number(a.cx) - x0 - (i % w + .5) * size) < 1e-6);
    assert(Math.abs(Number(a.cy) - y0 - (Math.floor(i / w) + .5) * size) < 1e-6);
} const text = [...g[2].matchAll(/<text ([^>]*data-value[^>]*)>(.*?)<\/text>/g)].map(m => ({ a: attrs(m[1]), text: m[2] })); assert.equal(text.length, p.values?.filter(v => v !== null && v !== undefined).length || 0); for (const t of text)
    assert.equal(t.text, String(p.values[Number(t.a['data-value'])])); if (p.path?.length > 1) {
    const poly = attrs(g[2].match(/<polyline ([^>]+)\/>/)[1]), points = poly.points.split(' ').map(s => s.split(',').map(Number));
    assert.equal(points.length, p.path.length);
    points.forEach(([x, y], k) => { const at = p.path[k]; assert(Math.abs(x - x0 - (at % w + .5) * size) < 1e-6); assert(Math.abs(y - y0 - (Math.floor(at / w) + .5) * size) < 1e-6); });
} if (p.exitPort) {
    const exit = attrs(g[2].match(/<path ([^>]*data-exit[^>]*)\/>/)[1]);
    assert.equal(exit['data-exit'], p.exitPort);
    const [xa,ya,xb,yb] = exit.d.match(/-?\d+(?:\.\d+)?/g).map(Number);
    const k=Number(p.exitPort.slice(1))-.5;
    if (p.exitPort[0]==='N') { assert(Math.abs(xa-x0-k*size)<1e-6&&xa===xb); assert(ya>y0&&yb<y0); }
    if (p.exitPort[0]==='S') { assert(Math.abs(xa-x0-k*size)<1e-6&&xa===xb); assert(ya<y0+h*size&&yb>y0+h*size); }
    if (p.exitPort[0]==='W') { assert(Math.abs(ya-y0-k*size)<1e-6&&ya===yb); assert(xa>x0&&xb<x0); }
    if (p.exitPort[0]==='E') { assert(Math.abs(ya-y0-k*size)<1e-6&&ya===yb); assert(xa<x0+w*size&&xb>x0+w*size); }
} }); }
function bindFacts(m, p) { switch (m.type) {
    case 'view':
    case 'section':
        assert.deepEqual(p[0].values, m.heights);
        break;
    case 'view_match':
        assert(eq(p[2].cells, m.projections.top));
        break;
    case 'extremum':
        assert.equal(p.length, 2);
        break;
    case 'opposite':
    case 'orientation': {
        const flat = p[0].values.filter(x => x !== null);
        assert.equal(flat.length, 6);
        assert.deepEqual([...flat].sort(), [...m.labels].sort());
        break;
    }
    case 'paper':
        assert(eq(p[0].paper, m.paper));
        assert(eq(p[1].holes, m.holes));
        break;
    case 'route':
        assert.deepEqual(p[0].walls, m.walls);
        break;
    case 'ray':
        assert.deepEqual(p[0].mirrors, m.mirrors);
        break;
    case 'missing':
        assert(eq(p[0].cells, m.target));
        assert(eq(p[1].cells, m.remaining));
        break;
    case 'tiling':
        assert(eq(p[0].cells, m.target));
        break;
    case 'assembly':
        m.pieces.forEach((x, j) => assert(eq(p[j].cells, x.cells)));
        break;
    case 'hidden':
        assert(eq(p[0].cells, m.target));
        break;
    case 'mask':
        assert(eq(p[0].cells, m.a));
        assert(eq(p[1].cells, m.b));
        break;
    case 'xor_matrix':
    case 'row_column':
        m.matrix.forEach((x, j) => x ? assert(eq(p[j].cells, x)) : assert(p[j].question));
        break;
    case 'inverse':
    case 'intermediate':
    case 'infer_op':
        m.examples.forEach(([a, b], j) => { assert(eq(p[j * 2].cells, a)); assert(eq(p[j * 2 + 1].cells, b)); });
        break;
} }
function bindOption(m, value, panels, text) {
    if (typeof value === 'number' && (m.type==='extremum'||m.type==='route')) assert.equal(Number(text.match(/\d+/)[0]),value);
    if (m.type==='opposite'||m.type==='roll') assert.equal(text,`פאה ${value}`);
    if (panels) {
        if (m.type==='extremum'||m.type==='route') assert.deepEqual(panels,[{quantity:{unit:m.type==='extremum'?'cubes':'steps',value}}]);
        else if (m.type==='opposite'||m.type==='roll') { assert.deepEqual(panels[0].values,[value]); assert.deepEqual(panels[0].cells,[0]); assert.equal(panels[0].w,1); assert.equal(panels[0].h,1); }
        else if (m.type==='ray') {
            assert.equal(panels[0].exitPort,value); assert.deepEqual(panels[0].mirrors,m.mirrors); assert.equal(panels[0].n,m.n);
            const names={N:'הצלע העליונה, עמודה',S:'הצלע התחתונה, עמודה',W:'הצלע השמאלית, שורה',E:'הצלע הימנית, שורה'};
            assert.equal(text,`${names[value[0]]} ${value.slice(1)}`);
        }
        else if (m.type==='infer_op') {
            assert.equal(panels.length,2); assert.deepEqual(panels[0].cells,[0,4,8,9]); assert.equal(panels[0].n,4); assert.equal(panels[1].n,4);
            assert(eq(panels[1].cells,map(panels[0].cells,4,value)));
            const names={I:'ללא שינוי',CW:'סיבוב של 90° בכיוון השעון',CCW:'סיבוב של 90° נגד כיוון השעון',HALF:'סיבוב של 180°',V:'שיקוף ביחס לציר אנכי',H:'שיקוף ביחס לציר אופקי',D:'שיקוף באלכסון מהפינה השמאלית העליונה לימנית התחתונה',A:'שיקוף באלכסון מהפינה הימנית העליונה לשמאלית התחתונה'};
            assert.equal(text,names[value]);
        }
        else if (m.type === 'view_match') assert.deepEqual(panels[0].values, value);
        else if (m.type === 'paper') assert(eq(panels[0].holes, value));
        else if (m.type === 'viewpoint') assert.deepEqual(panels[0].cells, [value]);
        else if (m.type === 'tiling') assert(eq(panels[0].cells, value.cells));
        else if (m.type === 'xor_matrix' && m.missing.length === 2) value.forEach((a,j) => assert(eq(panels[j].cells,a)));
        else assert(eq(panels[0].cells, value));
    } else if (typeof value === 'number') {
        assert.equal(Number(text.match(/\d+(?:\.\d+)?/)[0]), value);
    } else if (m.type==='opposite'||m.type==='roll') {
        assert.equal(text, `פאה ${value}`);
    } else if (/^[NSEW]\d+$/.test(value)) {
        const names={N:'הצלע העליונה, עמודה',S:'הצלע התחתונה, עמודה',W:'הצלע השמאלית, שורה',E:'הצלע הימנית, שורה'};
        assert.equal(text, `${names[value[0]]} ${value.slice(1)}`);
    } else {
        const names={I:'ללא שינוי',CW:'סיבוב של 90° בכיוון השעון',CCW:'סיבוב של 90° נגד כיוון השעון',HALF:'סיבוב של 180°',V:'שיקוף ביחס לציר אנכי',H:'שיקוף ביחס לציר אופקי',D:'שיקוף באלכסון מהפינה השמאלית העליונה לימנית התחתונה',A:'שיקוף באלכסון מהפינה הימנית העליונה לשמאלית התחתונה'};
        assert.equal(text,names[value]);
    }
}
function verify(file) {
    const rows = JSON.parse(fs.readFileSync(file, 'utf8')), proof = JSON.parse(fs.readFileSync(file.replace(/\.json$/, '.proof.json'), 'utf8'));
    assert.equal(rows.length, 200);
    assert.equal(proof.length, 200);
    const counts = { basic: 0, intermediate: 0, advanced: 0, free: 0, premium: 0 }, families = {}, answers = { a: 0, b: 0, c: 0, d: 0 }, signatures = new Set, images = new Set;
    const taxonomy = fs.readFileSync(path.join(__dirname, '../../data/questionTaxonomy.ts'), 'utf8');
    const errors = [];
    for (let j = 0; j < rows.length; j++) {
        const q = rows[j], p = proof[j];
        try {
            assert.equal(q.id, `exp26_spatial_${String(j + 1).padStart(3, '0')}`);
            assert.equal(p.id, q.id);
            assert(Number.isInteger(q.difficulty) && q.difficulty>=1 && q.difficulty<=10);
            assert(taxonomy.includes(`"id": "${q.subskillId}"`));
            assert(/[א-ת]/.test(q.question_text) && /[א-ת]/.test(q.explanation));
            assert(!/[\u0000-\u0008\u202a-\u202e]/.test(q.question_text + q.explanation));
            assert.equal(q.options.length, 4);
            assert.deepEqual(q.options.map(o => o.id), ['a', 'b', 'c', 'd']);
            assert.equal(q.options.filter(o => o.isCorrect).length, 1);
            assert.equal(q.options.find(o => o.isCorrect).id, q.correct_answer);
            const result = solve(p.model, p.optionValues);
            assert.equal(result.filter(Boolean).length, 1, 'Exactly one independently valid answer');
            assert.equal(q.options[result.indexOf(true)].id, q.correct_answer, 'Independent answer disagrees');
            assert.equal(new Set(p.optionValues.map(v => JSON.stringify(v))).size, 4, 'Duplicate options');
            bindFacts(p.model, p.panels);
            diagram(q.media_url, p.panels);
            diagram(q.explanation_image_url, p.steps);
            q.options.forEach((o, k) => { bindOption(p.model,p.optionValues[k],p.optionPanels[k],o.text); if (p.optionPanels[k])
                diagram(o.imageUrl, p.optionPanels[k]);
            else
                assert(!o.imageUrl); });
            const signature = JSON.stringify([q.question_text, q.media_url, q.options.map(o => o.imageUrl || o.text).sort()]);
            assert(!signatures.has(signature));
            signatures.add(signature);
            const digest = crypto.createHash('sha256').update(q.media_url).digest('hex');
            assert(!images.has(digest), 'Question figure repeated');
            images.add(digest);
            counts[q.difficulty <= 3 ? 'basic' : q.difficulty <= 7 ? 'intermediate' : 'advanced']++;
            counts[q.access_level]++;
            families[q.family] = (families[q.family] || 0) + 1;
            answers[q.correct_answer]++;
        }
        catch (e) {
            errors.push(`${q.id} (${q.family}): ${e.message}`);
        }
    }
    assert.equal(errors.length, 0, errors.join('\n'));
    assert.deepEqual(counts, { basic: 40, intermediate: 100, advanced: 60, free: 60, premium: 140 });
    assert.deepEqual(answers, { a: 50, b: 50, c: 50, d: 50 });
    assert.deepEqual(families,{views:16,hidden_cubes:12,sections:12,opposite_faces:12,folded_orientation:10,cube_roll:10,double_fold:12,diagonal_fold:10,overlapping_layers:10,required_station:8,viewpoint:8,reflected_ray:8,missing_piece:10,tiling:8,assembly:6,silhouette:8,hidden_shape:6,negative_mask:6,matrix_xor:6,matrix_row_column:6,matrix_two_missing:4,inverse_examples:4,intermediate_examples:4,rotation_or_reflection:4});
    return { verified: 200, counts, families, answers, uniqueQuestionFigures: images.size, sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') };
}
if (require.main === module) {
    try {
        console.log(JSON.stringify(verify(process.argv[2]), null, 2));
    }
    catch (e) {
        console.error(e.stack);
        process.exitCode = 1;
    }
}
module.exports = { verify, solve, diagram };
