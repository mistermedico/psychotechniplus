'use strict';
// Same inline SVG transport and dark, high-contrast palette as the proven
// scripts/lib/spatial-question-generator.cjs. Geometry is never rasterized.
const C = { bg: '#0F172A', panel: '#0B1220', line: '#64748B', fill: '#60A5FA', mark: '#F59E0B', paper: '#E2E8F0', hole: '#111827', red: '#F87171' };
const ids = ['a', 'b', 'c', 'd'];
const enc = s => 'data:image/svg+xml;utf8,' + encodeURIComponent(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
function rng(seed) { let s = seed >>> 0; return { int(n) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor(s / 4294967296 * n); }, pick(a) { return a[this.int(a.length)]; }, shuffle(a) { a = [...a]; for (let i = a.length - 1; i; i--) {
        const j = this.int(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
    } return a; } }; }
const key = a => [...new Set(a)].sort((a, b) => a - b).join(',');
const equal = (a, b) => key(a) === key(b);
const range = n => Array.from({ length: n }, (_, i) => i);
const union = (a, b) => [...new Set([...a, ...b])].sort((a, b) => a - b);
const minus = (a, b) => a.filter(x => !b.includes(x));
const xor = (a, b) => union(minus(a, b), minus(b, a));
function transform(cells, n, op) { return cells.map(i => { const r = Math.floor(i / n), c = i % n; return ({ I: [r, c], CW: [c, n - 1 - r], CCW: [n - 1 - c, r], HALF: [n - 1 - r, n - 1 - c], V: [r, n - 1 - c], H: [n - 1 - r, c], D: [c, r], A: [n - 1 - c, n - 1 - r] })[op]; }).map(([r, c]) => r * n + c).sort((a, b) => a - b); }
const ops = ['I', 'CW', 'CCW', 'HALF', 'V', 'H', 'D', 'A'];
const opText = { I: 'ללא שינוי', CW: 'סיבוב של 90° בכיוון השעון', CCW: 'סיבוב של 90° נגד כיוון השעון', HALF: 'סיבוב של 180°', V: 'שיקוף ביחס לציר אנכי', H: 'שיקוף ביחס לציר אופקי', D: 'שיקוף באלכסון מהפינה השמאלית העליונה לימנית התחתונה', A: 'שיקוף באלכסון מהפינה הימנית העליונה לשמאלית התחתונה' };
function cells(r, n, count) { return r.shuffle(range(n * n)).slice(0, count).sort((a, b) => a - b); }
function asymmetric(r, n = 5, count = 7) { for (let tries = 0; tries < 500; tries++) {
    const a = cells(r, n, count);
    if (new Set(ops.map(op => key(transform(a, n, op)))).size === 8)
        return a;
} throw Error('No asymmetric pattern'); }
function normalize(a, n) { const coords = a.map(i => [i % n, Math.floor(i / n)]); const x = Math.min(...coords.map(p => p[0])), y = Math.min(...coords.map(p => p[1])); return coords.map(([a, b]) => (b - y) * n + a - x).sort((a, b) => a - b); }
function connected(a, n) { if (!a.length)
    return false; const seen = new Set([a[0]]), q = [a[0]]; while (q.length) {
    const p = q.shift();
    for (const x of neighbors(p, n, n))
        if (a.includes(x) && !seen.has(x)) {
            seen.add(x);
            q.push(x);
        }
} return seen.size === a.length; }
function neighbors(p, w, h) { const r = Math.floor(p / w), c = p % w; return [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([r, c]) => r >= 0 && c >= 0 && r < h && c < w).map(([r, c]) => r * w + c); }
function poly(r, n, count) { let a = [r.int(n * n)]; while (a.length < count) {
    const next = r.pick(a.flatMap(p => neighbors(p, n, n)).filter(p => !a.includes(p)));
    a.push(next);
} return normalize(a, n); }
function variants(answer, r, n) { const result = [], used = new Set([key(answer)]); for (let t = 0; t < 500 && result.length < 3; t++) {
    let v;
    if (t < 8)
        v = transform(answer, n, ops[t]);
    else {
        v = [...answer];
        v.splice(r.int(v.length), 1);
        v.push(r.pick(range(n * n).filter(p => !answer.includes(p))));
    }
    const k = key(v);
    if (!used.has(k)) {
        result.push(v.sort((a, b) => a - b));
        used.add(k);
    }
} if (result.length !== 3)
    throw Error('Not enough visual alternatives'); return result; }
function arrow(x, y, dx, dy, color = C.mark) { const len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, ex = x + dx, ey = y + dy; return `<path d="M ${x} ${y} L ${ex} ${ey}" stroke="${color}" stroke-width="4" fill="none"/><path d="M ${ex} ${ey} L ${ex - ux * 11 - uy * 6} ${ey - uy * 11 + ux * 6} L ${ex - ux * 11 + uy * 6} ${ey - uy * 11 - ux * 6} Z" fill="${color}"/>`; }
function board(p, x, y, width, height, index) {
    const w = p.w || p.n || 5, h = p.h || p.n || 5, s = Math.min((width - 58) / w, (height - 56) / h), x0 = x + (width - w * s) / 2, y0 = y + 30 + (height - 44 - h * s) / 2;
    let out = `<g data-panel="${index}"><text x="${x + width - 15}" y="${y + 22}" font-family="Arial" font-size="20" font-weight="700" fill="${C.paper}" text-anchor="end">${esc(p.label || index + 1)}</text>`;
    if (p.question)
        return out + `<text x="${x + width / 2}" y="${y + height / 2 + 25}" text-anchor="middle" font-family="Arial" font-size="64" fill="${C.mark}">?</text></g>`;
    if (p.quantity) {
        const cx = x + width * .28, cy = y + height / 2, u = 36;
        if (p.quantity.unit === 'cubes') {
            out += `<polygon data-unit="cube-top" points="${cx},${cy-u} ${cx+u},${cy-u/2} ${cx},${cy} ${cx-u},${cy-u/2}" fill="#93C5FD" stroke="${C.paper}" stroke-width="2"/><polygon data-unit="cube-left" points="${cx-u},${cy-u/2} ${cx},${cy} ${cx},${cy+u} ${cx-u},${cy+u/2}" fill="#60A5FA" stroke="${C.paper}" stroke-width="2"/><polygon data-unit="cube-right" points="${cx},${cy} ${cx+u},${cy-u/2} ${cx+u},${cy+u/2} ${cx},${cy+u}" fill="#2563EB" stroke="${C.paper}" stroke-width="2"/>`;
        } else {
            out += `<path data-unit="step" d="M ${cx-u} ${cy} L ${cx+u} ${cy}" stroke="${C.mark}" stroke-width="5"/><circle cx="${cx-u}" cy="${cy}" r="7" fill="${C.paper}"/><circle cx="${cx+u}" cy="${cy}" r="7" fill="${C.paper}"/>`;
        }
        return out + `<text data-quantity="${p.quantity.value}" x="${x+width*.66}" y="${cy+20}" text-anchor="middle" font-family="Arial" font-size="62" font-weight="700" fill="${C.paper}">× ${p.quantity.value}</text></g>`;
    }
    if (p.iso) {
        const max = Math.max(...p.iso, 1), unit = Math.min((width - 44) / (w + h), (height - 78) / (max + (w + h) / 2)), ox = x + width / 2 + (h - w) * unit / 2, oy = y + 35 + max * unit;
        const pt = ([a, b, c]) => [ox + (a - b) * unit, oy + (a + b) * unit / 2 - c * unit];
        const polygon = (corners, side, cell, z) => `<polygon data-voxel="${cell}:${z}:${side}" points="${corners.map(v => pt(v).join(',')).join(' ')}" fill="${side === 'T' ? '#93C5FD' : side === 'F' ? '#60A5FA' : '#2563EB'}" stroke="#E2E8F0" stroke-width="1.2"/>`;
        const order = range(w * h).sort((a, b) => Math.floor(a / w) + a % w - Math.floor(b / w) - b % w);
        for (const cell of order) {
            const a = cell % w, b = Math.floor(cell / w), height = p.iso[cell];
            for (let z = 0; z < height; z++) {
                if (b === h - 1 || p.iso[cell + w] <= z)
                    out += polygon([[a, b + 1, z], [a + 1, b + 1, z], [a + 1, b + 1, z + 1], [a, b + 1, z + 1]], 'F', cell, z);
                if (a === w - 1 || p.iso[cell + 1] <= z)
                    out += polygon([[a + 1, b, z], [a + 1, b + 1, z], [a + 1, b + 1, z + 1], [a + 1, b, z + 1]], 'R', cell, z);
                if (z === height - 1)
                    out += polygon([[a, b, z + 1], [a + 1, b, z + 1], [a + 1, b + 1, z + 1], [a, b + 1, z + 1]], 'T', cell, z);
            }
        }
        const from = pt([w / 2, h + .65, 0]), to = pt([w / 2, h + .1, 0]);
        out += arrow(from[0], from[1], to[0] - from[0], to[1] - from[1]);
        return out + '</g>';
    }
    if (p.paperPolygons)
        out += p.paperPolygons.map(poly => `<polygon points="${poly.map(([a, b]) => `${x0 + a * s},${y0 + b * s}`).join(' ')}" fill="${C.paper}"/>`).join('');
    for (let i = 0; i < w * h; i++) {
        const rr = Math.floor(i / w), cc = i % w, has = (p.cells || []).includes(i), isPaper = p.paper?.includes(i), value = p.values?.[i];
        const fill = p.colors?.[i] || (p.paperPolygons ? 'none' : p.walls?.includes(i) ? '#475569' : has ? C.fill : isPaper ? C.paper : C.panel);
        out += `<rect data-cell="${i}" x="${x0 + cc * s}" y="${y0 + rr * s}" width="${s}" height="${s}" fill="${fill}" stroke="${p.noGrid && !has && !isPaper ? 'none' : C.line}" stroke-width="1.4"/>`;
        if (value !== undefined && value !== null)
            out += `<text data-value="${i}" x="${x0 + (cc + .5) * s}" y="${y0 + (rr + .5) * s + 6}" text-anchor="middle" font-family="Arial" font-size="${Math.min(24, s * .5)}" font-weight="700" fill="${C.paper}">${esc(value)}</text>`;
        if (p.holes?.includes(i))
            out += `<circle data-hole="${i}" cx="${x0 + (cc + .5) * s}" cy="${y0 + (rr + .5) * s}" r="${s * .18}" fill="${isPaper ? C.hole : C.mark}" stroke="${C.mark}" stroke-width="2"/>`;
        if (p.mirrors?.[i]) {
            const slash = p.mirrors[i] === '/';
            out += `<path data-mirror="${i}" d="M ${x0 + (cc + .15) * s} ${y0 + (rr + (slash ? .85 : .15)) * s} L ${x0 + (cc + .85) * s} ${y0 + (rr + (slash ? .15 : .85)) * s}" stroke="${C.paper}" stroke-width="4"/>`;
        }
    }
    if (p.path?.length > 1)
        out += `<polyline data-path="true" points="${p.path.map(i => `${x0 + (i % w + .5) * s},${y0 + (Math.floor(i / w) + .5) * s}`).join(' ')}" fill="none" stroke="${C.mark}" stroke-width="3"/>`;
    for (const [at, label] of Object.entries(p.tags || {}))
        out += `<text x="${x0 + (Number(at) % w + .5) * s}" y="${y0 + (Math.floor(Number(at) / w) + .5) * s + 7}" text-anchor="middle" font-family="Arial" font-size="22" font-weight="700" fill="${C.mark}">${esc(label)}</text>`;
    if (p.direction) {
        const { at, dr, dc } = p.direction;
        out += arrow(x0 + (at % w + .5 - dc * .22) * s, y0 + (Math.floor(at / w) + .5 - dr * .22) * s, dc * s * .44, dr * s * .44);
    }
    if (p.front)
        out += arrow(x0 + w * s / 2, y0 + h * s + 19, 0, -16);
    if (p.exitPort) {
        const side = p.exitPort[0], at = Number(p.exitPort.slice(1)) - 1;
        const [cx, cy, dx, dy] = side === 'N' ? [x0+(at+.5)*s,y0,0,-1] : side === 'S' ? [x0+(at+.5)*s,y0+h*s,0,1] : side === 'W' ? [x0,y0+(at+.5)*s,-1,0] : [x0+w*s,y0+(at+.5)*s,1,0];
        out += `<path data-exit="${p.exitPort}" d="M ${cx-dx*16} ${cy-dy*16} L ${cx+dx*20} ${cy+dy*20}" stroke="${C.mark}" stroke-width="5" fill="none"/>`;
        out += arrow(cx, cy, dx*20, dy*20);
    }
    for (const f of p.folds || []) {
        let xa, ya, xb, yb;
        if (f.type === 'x') {
            xa = xb = x0 + f.at * s;
            ya = y0;
            yb = y0 + h * s;
        }
        else if (f.type === 'y') {
            ya = yb = y0 + f.at * s;
            xa = x0;
            xb = x0 + w * s;
        }
        else {
            xa = x0;
            ya = f.type === 'diag' ? y0 : y0 + h * s;
            xb = x0 + w * s;
            yb = f.type === 'diag' ? y0 + h * s : y0;
        }
        out += `<path d="M ${xa} ${ya} L ${xb} ${yb}" stroke="${C.red}" stroke-width="2.5" stroke-dasharray="6 5" fill="none"/>`;
    }
    return out + '</g>';
}
function image(panels, { columns = panels.length === 1 ? 1 : 2 } = {}) { const width = columns === 1 ? 420 : 720, tileW = width / columns, tileH = columns === 1 ? 330 : 300, height = Math.ceil(panels.length / columns) * tileH; return enc(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"><rect width="${width}" height="${height}" rx="18" fill="${C.bg}"/>${panels.map((p, i) => board(p, (i % columns) * tileW, Math.floor(i / columns) * tileH, tileW, tileH, i)).join('')}</svg>`); }
function coords(a, n) { return a.map(i => `(${Math.floor(i / n) + 1}, ${i % n + 1})`).join('; '); }
function place(shape, n, w, h) { const a = normalize(shape, n), sw = Math.max(...a.map(p => p % n)) + 1, sh = Math.max(...a.map(p => Math.floor(p / n))) + 1, out = []; for (let y = 0; y <= h - sh; y++)
    for (let x = 0; x <= w - sw; x++)
        out.push(a.map(i => (Math.floor(i / n) + y) * w + i % n + x)); return out; }
function tilings(boardCells, w, h, pieces, { repeat = false, limit = 2, rotate = true } = {}) {
    const target = new Set(boardCells), placements = pieces.map(p => { const seen = new Set; return (rotate ? ['I', 'CW', 'HALF', 'CCW'] : ['I']).flatMap(op => place(transform(p.cells, p.n, op), p.n, w, h)).filter(a => { const k = key(a); if (seen.has(k) || !a.every(x => target.has(x)))
        return false; seen.add(k); return true; }); });
    const solutions = [];
    function visit(remaining, used, chosen) { if (solutions.length >= limit)
        return; if (!remaining.size) {
        if (repeat || used.size === pieces.length)
            solutions.push(chosen);
        return;
    } const first = [...remaining][0]; placements.forEach((group, j) => { if (!repeat && used.has(j))
        return; for (const a of group) {
        if (!a.includes(first) || !a.every(x => remaining.has(x)))
            continue;
        visit(new Set([...remaining].filter(x => !a.includes(x))), new Set([...used, j]), [...chosen, { piece: j, cells: a }]);
    } }); }
    visit(target, new Set, []);
    return solutions;
}
module.exports = { C, ids, enc, esc, rng, key, equal, range, union, minus, xor, transform, ops, opText, cells, asymmetric, normalize, connected, neighbors, poly, variants, image, coords, place, tilings };
