'use strict';
const fs = require('node:fs');
const path = require('node:path');
const S = require('./spatial-core.cjs');
const { rng, key, equal, range, union, minus, xor, transform, ops, opText, cells, asymmetric, normalize, connected, neighbors, poly, variants, image, coords, place, tilings } = S;
const proven = require('../lib/spatial-question-generator.cjs')._internal;
const PLAN = [
    ['views', 16, 4, 8, 'spatial_views_orthographic'], ['hidden_cubes', 12, 0, 8, 'spatial_construction_cubes'], ['sections', 12, 4, 6, 'spatial_views_sections'],
    ['opposite_faces', 12, 6, 6, 'spatial_construction_nets'], ['folded_orientation', 10, 2, 6, 'spatial_views_orientation'], ['cube_roll', 10, 2, 4, 'spatial_views_orientation'],
    ['double_fold', 12, 2, 6, 'spatial_folding_paper'], ['diagonal_fold', 10, 2, 4, 'spatial_folding_paper'], ['overlapping_layers', 10, 0, 6, 'spatial_folding_paper'],
    ['required_station', 8, 2, 4, 'spatial_paths_constraints'], ['viewpoint', 8, 2, 4, 'spatial_views_orientation'], ['reflected_ray', 8, 0, 4, 'spatial_paths_rays'],
    ['missing_piece', 10, 4, 4, 'spatial_construction_assembly'], ['tiling', 8, 2, 4, 'spatial_geometry_tiling'], ['assembly', 6, 0, 4, 'spatial_construction_assembly'],
    ['silhouette', 8, 4, 4, 'spatial_discrimination_contour'], ['hidden_shape', 6, 2, 4, 'spatial_discrimination_containment'], ['negative_mask', 6, 0, 4, 'spatial_discrimination_containment'],
    ['matrix_xor', 6, 2, 2, 'spatial_patterns_matrix'], ['matrix_row_column', 6, 0, 2, 'spatial_patterns_matrix'], ['matrix_two_missing', 4, 0, 0, 'spatial_patterns_matrix'],
    ['inverse_examples', 4, 0, 2, 'spatial_transformations_composition'], ['intermediate_examples', 4, 0, 2, 'spatial_transformations_composition'], ['rotation_or_reflection', 4, 0, 2, 'spatial_patterns_analogy'],
];
const GRID_NOTE = 'שורות נספרות מלמעלה ועמודות משמאל; כיווני האיור קבועים ואינם מתהפכים עם כיוון הכתיבה.';
const BOARD = (a, n = 5, label) => ({ n, cells: a, label });
function numbers(answer) { return [answer, answer + 1, Math.max(0, answer - 1), answer + 2].filter((x, i, a) => a.indexOf(x) === i).slice(0, 4); }
function numeric(answer) { const a = numbers(answer); while (a.length < 4)
    a.push(Math.max(...a) + 1); return a; }
function opticalOptions(correct, r, n) { return [correct, ...variants(correct, r, n)].map(a => ({ text: 'תרשים', panels: [BOARD(a, n)], value: a })); }
function projections(heights, w, h) { return { front: range(w).map(c => Math.max(...range(h).map(r => heights[r * w + c]))), side: range(h).map(r => Math.max(...heights.slice(r * w, (r + 1) * w))), top: range(w * h).filter(i => heights[i] > 0) }; }
function bars(values, label) { const height = Math.max(...values, 1); return { w: values.length, h: height, cells: values.flatMap((v, c) => range(v).map(k => (height - 1 - k) * values.length + c)), label }; }
function heightSpec(r, i) {
    const w = 3, h = 3, heights = range(w * h).map(() => r.int(4)), p = projections(heights, w, h);
    if (p.top.length < 4)
        return heightSpec(r, i);
    const direction = ['front', 'side', 'top'][i % 3];
    if (i < 8) {
        const shown = direction === 'side' ? [...p.side].reverse() : p[direction];
        const answer = direction === 'top' ? p.top : range((direction === 'front' ? w : h) * 3).filter(k => Math.floor(k / (direction === 'front' ? w : h)) >= 3 - shown[k % (direction === 'front' ? w : h)]);
        const n = 3;
        return { model: { type: 'view', heights, w, h, direction }, prompt: `תרשים 1 הוא מפת גבהים של מגדלים רצופים: המספר בכל תא הוא מספר קוביות היחידה שבו, ו־0 הוא תא ריק. החץ מסמן את החזית; השורה התחתונה קרובה לחזית. איזה תרשים מציג ${direction === 'front' ? 'מבט מלפנים' : direction === 'side' ? 'מבט מימין, כשהחזית נמצאת בצד שמאל של המבט' : 'מבט מלמעלה (מסמנים תא אם יש בו קובייה אחת לפחות)'}? ${GRID_NOTE}`, panels: [{ w, h, values: heights, front: true, label: '1' }], choices: opticalOptions(answer, r, n), steps: [{ w, h, values: heights, front: true, label: '1' }, BOARD(answer, n, '2')], explanation: direction === 'top' ? `במבט על אין חשיבות לגובה: מסמנים בדיוק את ${p.top.length} התאים שערכם חיובי. התאים המסומנים הם ${coords(answer, n)}.` : `קו הראייה מסתיר מגדלים נמוכים מאחורי הגבוה ביותר. הגבהים הנראים ${direction === 'front' ? 'משמאל לימין' : 'מהחזית אל העורף'} הם ${(direction === 'side' ? [...p.side].reverse() : p.front).join(', ')}. בפתרון 1 מופיעים הגבהים המקוריים ובפתרון 2 ממלאים כל עמודה עד לגובה המרבי שלה.` };
    }
    const options = [heights];
    for (let t = 0; t < 300 && options.length < 4; t++) {
        const a = [...heights];
        a[r.int(a.length)] = r.int(4);
        if (JSON.stringify(projections(a, w, h)) !== JSON.stringify(p) && !options.some(v => equal(v.map((x, i) => i * 10 + x), a.map((x, i) => i * 10 + x))))
            options.push(a);
    }
    return { model: { type: 'view_match', w, h, projections: p }, prompt: `שלושת התרשימים מתארים אותו מבנה של מגדלים רצופים: 1 — מבט מלפנים; 2 — מבט מימין, מהחזית משמאל אל העורף מימין; 3 — מבט על, כשהחזית למטה. איזו מפת גבהים מתאימה לכל שלושת המבטים? המספרים באפשרויות מציינים קוביות בכל תא. ${GRID_NOTE}`, panels: [bars(p.front, '1'), bars([...p.side].reverse(), '2'), { w, h, cells: p.top, front: true, label: '3' }], choices: options.map(a => ({ text: 'מפת גבהים', panels: [{ w, h, values: a, front: true }], value: a })), steps: [{ w, h, values: heights, front: true, label: '1' }, bars(p.front, '2'), bars([...p.side].reverse(), '3'), { w, h, cells: p.top, front: true, label: '4' }], explanation: `בוחנים את שלוש הדרישות יחד: גבהי החזית משמאל לימין ${p.front.join(', ')}; גבהי השורות מהחזית לעורף ${[...p.side].reverse().join(', ')}; ובמבט העל מסומנים רק ${p.top.length} תאים. מפת הפתרון מקיימת את שלושת התנאים; כל מסיח מפר לפחות אחד מהם.` };
}
function extremumSpec(r, i) {
    const w = 3, h = 2, heights = range(w * h).map(() => 1 + r.int(4)), p = projections(heights, w, h), maximum = i % 2 === 1;
    let witness, max = -1, min = Infinity;
    function enumerate(k, a) { if (k === w * h) {
        const q = projections(a, w, h);
        if (key(q.front.map((v, i) => i * 10 + v)) !== key(p.front.map((v, i) => i * 10 + v)) || key(q.side.map((v, i) => i * 10 + v)) !== key(p.side.map((v, i) => i * 10 + v)))
            return;
        const sum = a.reduce((a, b) => a + b, 0);
        if ((maximum && sum > max) || (!maximum && sum < min))
            witness = [...a];
        max = Math.max(max, sum);
        min = Math.min(min, sum);
        return;
    } for (let n = 0; n <= Math.min(p.front[k % w], p.side[Math.floor(k / w)]); n++)
        enumerate(k + 1, [...a, n]); }
    enumerate(0, []);
    const answer = maximum ? max : min;
    const overlap = range(4).map(k => k + 1).reduce((s, k) => s + k * Math.min(p.front.filter(v => v === k).length, p.side.filter(v => v === k).length), 0);
    return { model: { type: 'extremum', w, h, front: p.front, side: p.side, maximum }, prompt: `על בסיס של 2 שורות ו־3 עמודות מותר להציב בכל תא מגדל רצוף של קוביות יחידה או להשאירו ריק. תרשים 1 הוא מבט מלפנים; תרשים 2 הוא מבט מימין, מהחזית משמאל לעורף מימין. מהו מספר הקוביות ${maximum ? 'המרבי' : 'המזערי'} האפשרי? אין מידע נוסף על תאים נסתרים.`, panels: [bars(p.front, '1'), bars([...p.side].reverse(), '2')], choices: numeric(answer).map(v => ({ text: `${v} קוביות`, value: v })), steps: [{ w, h, values: witness, front: true, label: '1' }, bars(p.front, '2'), bars([...p.side].reverse(), '3')], explanation: maximum ? `כל תא מוגבל גם בגובה המרבי של השורה שלו וגם בגובה המרבי של העמודה שלו. לכן מציבים בו את הקטן מביניהם. מפת הגבהים בפתרון 1 היא ${witness.join(', ')} לפי שורות; סכומה ${answer}, והיא משחזרת בדיוק את שני המבטים. כל תוספת תחרוג מאחד המבטים.` : `סכום דרישות הגובה בעמודות הוא ${p.front.reduce((a, b) => a + b, 0)}, ובשורות ${p.side.reduce((a, b) => a + b, 0)}. מגדל אחד יכול למלא שתי דרישות מרביות יחד רק כשגובהיהן שווים; החפיפה המרבית במשקל היא ${overlap}. לכן נדרשות לפחות ${answer} קוביות. מפת פתרון 1 משיגה את החסם בדיוק ומציגה שגם שאר התאים יכולים להיות ריקים.` };
}
function sectionSpec(r, i) {
    const n = 4, heights = range(n * n).map(() => r.int(5)), horizontal = i < 6, level = 1 + r.int(3), row = r.int(n);
    let answer, opts;
    if (horizontal) {
        answer = range(n * n).filter(j => heights[j] > level);
        opts = opticalOptions(answer, r, n);
    }
    else {
        answer = range(n * n).filter(j => Math.floor(j / n) >= n - heights[row * n + j % n]);
        opts = opticalOptions(answer, r, n);
    }
    return { model: { type: 'section', n, heights, horizontal, level, row }, prompt: `בתרשים מפת גבהים של מגדלי קוביות רצופים, ללא חללים פנימיים; כל מספר הוא גובה ביחידות. ${horizontal ? `חותכים במישור אופקי בגובה ${level}.5 יחידות מעל הבסיס. איזה תרשים מציג את אזורי החומר במישור החתך, במבט מלמעלה?` : `חותכים במישור אנכי העובר במרכזי התאים של שורה ${row + 1} מלמעלה, במקביל לחזית. איזה תרשים מציג את החתך מלפנים? אין לצרף מגדלים משורות אחרות.`} ${GRID_NOTE}`, panels: [{ n, values: heights, front: true, label: '1' }], choices: opts, steps: [{ n, values: heights, front: true, label: '1' }, BOARD(answer, n, '2')], explanation: horizontal ? `המישור עובר בתוך מגדל רק אם גובהו גדול מ־${level}. מגדל בגובה ${level} מסתיים מתחת לחתך ולכן אינו נכלל. התאים שנחתכים: ${coords(answer, n)}; אלה בדיוק התאים בפתרון 2.` : `נלקחים רק הגבהים בשורה ${row + 1}: ${heights.slice(row * n, (row + 1) * n).join(', ')}. בניגוד למבט חיצוני, כאן לא לוקחים מקסימום על פני כל השורות. בפתרון 2 נבנית כל עמודה מהבסיס לפי גובה התא שנחתך.` };
}
const neg = v => v.map(x => -x), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
function foldNet(net) { const set = new Set(net.map(p => p.join(','))), out = new Map([[net[0].join(','), { u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] }]]), q = [net[0]]; while (q.length) {
    const [x, y] = q.shift(), b = out.get(`${x},${y}`);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + dx},${y + dy}`;
        if (!set.has(k) || out.has(k))
            continue;
        const c = dx === 1 ? { u: neg(b.n), v: b.v, n: b.u } : dx === -1 ? { u: b.n, v: b.v, n: neg(b.u) } : dy === 1 ? { u: b.u, v: neg(b.n), n: b.v } : { u: b.u, v: b.n, n: neg(b.v) };
        out.set(k, c);
        q.push([x + dx, y + dy]);
    }
} return out; }
let nets;
function netPanel(net, labels, label = '1', marked) { const w = Math.max(...net.map(p => p[0])) + 1, h = Math.max(...net.map(p => p[1])) + 1; const values = range(w * h).map(() => null), colors = {}; net.forEach(([x, y], i) => { values[y * w + x] = labels[i]; colors[y * w + x] = i === marked ? '#B45309' : '#1E293B'; }); return { w, h, values, colors, label, noGrid: true }; }
function oppositeSpec(r, i) {
    nets ??= proven.cubeNets();
    const net = r.pick(nets), basis = foldNet(net), labels = r.shuffle(['A', 'B', 'C', 'D', 'E', 'F']), target = r.int(6), tn = basis.get(net[target].join(',')).n, opposite = net.findIndex(p => dot(basis.get(p.join(',')).n, tn) === -1), correct = labels[opposite], others = r.shuffle(labels.filter((_, j) => j !== target && j !== opposite)).slice(0, 3);
    const pairs = [];
    for (let a = 0; a < 6; a++)
        for (let b = a + 1; b < 6; b++)
            if (dot(basis.get(net[a].join(',')).n, basis.get(net[b].join(',')).n) === -1)
                pairs.push(`${labels[a]}–${labels[b]}`);
    return { model: { type: 'opposite', net, labels, target }, prompt: `מקפלים את הפריסה לקובייה בלי להפוך אותה ובלי לנתק פאות. איזו פאה תהיה נגדית לפאה ${labels[target]} המסומנת בכתום? פאות נגדיות אינן נפגשות בקצה.`, panels: [netPanel(net, labels, '1', target)], choices: [correct, ...others].map(v => ({ text: `פאה ${v}`, value: v })), steps: [netPanel(net, labels, '1', target), netPanel(net, labels, '2', opposite)], explanation: `מקפלים בהדרגה לאורך הקצוות המשותפים. זוגות הפאות הנגדיות הם ${pairs.join('; ')}. לכן ${labels[target]} מול ${correct}, המודגשת בפתרון 2. שלוש הפאות האחרות המוצעות נוגעות בפאת המטרה לאורך קצה ולכן אינן נגדיות.` };
}
function orientationSpec(r, i) {
    nets ??= proven.cubeNets();
    const net = r.pick(nets), labels = r.shuffle(['A', 'B', 'C', 'D', 'E', 'F']), b = foldNet(net), side = r.pick(range(6).filter(j => j > 0 && b.get(net[j].join(',')).n[1] === 0)), basis = b.get(net[side].join(',')), turn = r.int(4), shape = transform([0, 3, 4], 3, ['I', 'CW', 'HALF', 'CCW'][turn]), cameraU = basis.n[2] === 1 ? [1, 0, 0] : basis.n[2] === -1 ? [-1, 0, 0] : basis.n[0] === 1 ? [0, 0, -1] : [0, 0, 1];
    const answer = shape.map(p => { const x = p % 3 - 1, y = Math.floor(p / 3) - 1, world = basis.u.map((a, k) => x * a + y * basis.v[k]); return (dot(world, [0, 1, 0]) + 1) * 3 + dot(world, cameraU) + 1; }).sort((a, b) => a - b);
    return { model: { type: 'orientation', net, labels, side, shape, cameraU }, prompt: `הפאה ${labels[0]} נשארת קדמית ואנכית, והקצה העליון שלה נשאר למעלה. מקפלים ממנה את שאר הפריסה לאחור לקובייה. על פאה ${labels[side]} מצויר הסימן הא־סימטרי המוגדל בתרשים 2, בדיוק בכיוון שבו הוא מופיע בפריסה. מביטים ישירות מבחוץ בפאה ${labels[side]}, כשהכיוון האנכי נשאר למעלה. איך נראה הסימן? אין לסובב את הראש.`, panels: [netPanel(net, labels, '1', side), BOARD(shape, 3, '2')], choices: opticalOptions(answer, r, 3), steps: [netPanel(net, labels, '1', 0), BOARD(shape, 3, '2'), BOARD(answer, 3, '3')], explanation: `מקבעים תחילה את הפאה הקדמית ${labels[0]} ואת הכיוון האנכי. עוקבים אחרי הקצה העליון והימני של פאה ${labels[side]} לאורך הקיפולים, ואז מסתכלים מבחוץ על הפאה. הסימן עובר מהתאים ${coords(shape, 3)} לתאים ${coords(answer, 3)}. פתרון 3 שומר על הכיוון האנכי של הקובייה; המסיחים מסובבים או משקפים את הסימן מעבר לקיפול שנדרש.` };
}
const ROLLS = { E: s => ({ T: s.W, B: s.E, E: s.T, W: s.B, N: s.N, S: s.S }), W: s => ({ T: s.E, B: s.W, E: s.B, W: s.T, N: s.N, S: s.S }), N: s => ({ T: s.S, B: s.N, N: s.T, S: s.B, E: s.E, W: s.W }), S: s => ({ T: s.N, B: s.S, N: s.B, S: s.T, E: s.E, W: s.W }) };
const DIR_HE = { N: 'למעלה באיור', E: 'ימינה באיור', S: 'למטה באיור', W: 'שמאלה באיור' };
function rollSpec(r, i) {
    const perm = r.shuffle(['A', 'B', 'C', 'D', 'E', 'F']), initial = { T: perm[0], B: perm[1], N: perm[2], S: perm[3], E: perm[4], W: perm[5] }, route = range(3 + i % 4).map(() => r.pick(['N', 'E', 'S', 'W']));
    let state = initial;
    const tops = [initial.T];
    for (const d of route) {
        state = ROLLS[d](state);
        tops.push(state.T);
    }
    const correct = state.T, others = r.shuffle(perm.filter(x => x !== correct)).slice(0, 3), values = [null, initial.N, null, initial.W, initial.T, initial.E, null, initial.S, null, null, initial.B, null];
    return { model: { type: 'roll', initial, route }, prompt: `קובייה מתחילה כך: למעלה ${initial.T}, למטה ${initial.B}, בצד האחורי של האיור ${initial.N}, בצד הקדמי ${initial.S}, מימין ${initial.E} ומשמאל ${initial.W}. תרשים 1 מציג את שש הפאות בפריסה, כשהפאה המרכזית עליונה. מגלגלים רבע סיבוב בכל צעד לפי הסדר: ${route.map((d,j) => `${j+1}. ${DIR_HE[d]}`).join('; ')}. איזו פאה תהיה למעלה בסיום? כיווני המסלול קבועים ביחס לאיור, ולא ביחס לקובייה.`, panels: [{ w: 3, h: 4, values, label: '1' }], choices: [correct, ...others].map(v => ({ text: `פאה ${v}`, value: v })), steps: [{ w: tops.length, h: 1, values: tops, label: '1' }, { w: 3, h: 4, values: [null, state.N, null, state.W, state.T, state.E, null, state.S, null, null, state.B, null], label: '2' }], explanation: `בכל גלגול הפאה שנמצאת נגד כיוון התנועה הופכת לעליונה. רצף הפאות העליונות, כולל המצב ההתחלתי, הוא ${tops.map((v,j) => j===0?`בתחילה ${v}`:`לאחר גלגול ${j}: ${v}`).join('; ')}. פתרון 1 מציג את הרצף משמאל לימין; פתרון 2 מציג את המצב הסופי. לכן הפאה העליונה בסיום היא ${correct}.` };
}
function applyFold([x, y], f, n) { if (f.type === 'x' && ((f.side === 'low' && x < f.at) || (f.side === 'high' && x > f.at)))
    return [2 * f.at - x, y]; if (f.type === 'y' && ((f.side === 'low' && y < f.at) || (f.side === 'high' && y > f.at)))
    return [x, 2 * f.at - y]; if (f.type === 'diag' && y < x)
    return [y, x]; if (f.type === 'anti' && x + y < n)
    return [n - y, n - x]; return [x, y]; }
function folded(paper, n, folds) { let positions = paper.map(i => [i % n + .5, Math.floor(i / n) + .5]); const states = [positions]; for (const f of folds) {
    positions = positions.map(p => applyFold(p, f, n));
    states.push(positions);
} return states; }
function foldDistance([x, y], f, n) { return f.type === 'x' ? (x - f.at) * (f.side === 'high' ? -1 : 1) : f.type === 'y' ? (y - f.at) * (f.side === 'high' ? -1 : 1) : f.type === 'diag' ? y - x : x + y - n; }
function paperPolygons(paper, n, folds) {
    let polys = paper.map(p => { const x = p % n, y = Math.floor(p / n); return [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]; });
    const clip = (poly, f, positive) => { const result = []; for (let j = 0; j < poly.length; j++) {
        const a = poly[j], b = poly[(j + 1) % poly.length], da = foldDistance(a, f, n) * (positive ? 1 : -1), db = foldDistance(b, f, n) * (positive ? 1 : -1);
        if (da >= -1e-9)
            result.push(a);
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
            const t = da / (da - db);
            result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
    } return result; };
    for (const f of folds)
        polys = polys.flatMap(p => [clip(p, f, true), clip(p, f, false).map(p => applyFold(p, f, n))]).filter(p => p.length >= 3 && Math.abs(p.reduce((s, [x, y], j) => s + x * p[(j + 1) % p.length][1] - y * p[(j + 1) % p.length][0], 0)) > 1e-6);
    return polys;
}
function foldSpec(r, i, family) {
    const n = 8, first = { type: i % 2 ? 'x' : 'y', at: 4, side: i % 4 < 2 ? 'low' : 'high' }, second = { type: first.type === 'x' ? 'y' : 'x', at: 4, side: i % 3 ? 'low' : 'high' };
    let folds = family === 'diagonal_fold' ? [{ type: i % 2 ? 'diag' : 'anti' }, ...(i >= 4 ? [{ type: 'x', at: 4, side: 'low' }] : [])] : [first, second];
    let paper = range(n * n);
    if (family === 'overlapping_layers') {
        const removed = r.int(4);
        paper = paper.filter(p => !(Math.floor(p / n) < 2 + r.int(1) && p % n < (2 + i % 2) && removed % 2 === 0));
        if (removed % 2)
            paper = paper.filter(p => !(Math.floor(p / n) > 5 && p % n > 4));
    }
    const states = folded(paper, n, folds), last = states.at(-1), possible = union([], last.map(([x, y]) => Math.floor(y) * n + Math.floor(x))), safe = possible.filter(pos => last.every((p, j) => Math.floor(p[1]) * n + Math.floor(p[0]) !== pos || folds.every((f, s) => Math.abs(foldDistance(states[s][j], f, n)) > .01))), holes = r.shuffle(safe).slice(0, i % 3 === 0 ? 2 : 1), answer = paper.filter((p, j) => holes.includes(Math.floor(last[j][1]) * n + Math.floor(last[j][0]))), alts = [answer];
    for (const op of ops) {
        const a = transform(answer, n, op);
        if (a.every(p => paper.includes(p)) && !alts.some(b => equal(a, b)))
            alts.push(a);
        if (alts.length === 4)
            break;
    }
    while (alts.length < 4) {
        const a = r.shuffle(paper).slice(0, answer.length).sort((a, b) => a - b);
        if (!alts.some(b => equal(a, b)))
            alts.push(a);
    }
    const names = folds.map(f => f.type === 'diag' ? 'החלק שמעל האלכסון הראשי מקופל אל מתחתיו' : f.type === 'anti' ? 'החלק שמעל האלכסון המשני מקופל אל מתחתיו' : `${f.type === 'x' ? (f.side === 'low' ? 'החצי השמאלי אל הימני' : 'החצי הימני אל השמאלי') : (f.side === 'low' ? 'החצי העליון אל התחתון' : 'החצי התחתון אל העליון')}`);
    const initial = { n, paper, label: '1', folds: [folds[0]] }, final = { n, paper: possible, paperPolygons: paperPolygons(paper, n, folds), holes, label: '2' };
    const reverseSteps = [{ ...final, label: '1' }];
    for (let s = states.length - 2; s >= 0; s--) {
        const originalHits = paper.map((p, j) => answer.includes(p) ? j : -1).filter(j => j >= 0), st = states[s], sh = union([], originalHits.map(j => Math.floor(st[j][1]) * n + Math.floor(st[j][0]))), material = union([], st.map(([x, y]) => Math.floor(y) * n + Math.floor(x)));
        reverseSteps.push({ n, paper: material, paperPolygons: paperPolygons(paper, n, folds.slice(0, s)), holes: sh, label: String(reverseSteps.length + 1) });
    }
    return { model: { type: 'paper', n, paper, folds, holes }, prompt: `נייר ${family === 'overlapping_layers' ? 'בצורה הלבנה המוצגת (התאים הכהים חסרים מלכתחילה)' : 'ריבועי'} מחולק ל־8×8 תאים. מבצעים לפי הסדר: ${names.join('; אחר כך ')}. הקווים המקווקווים מסמנים את קו הקיפול הראשון; תרשים 2 מראה את הנייר המקופל ואת מרכזי הניקובים בכתום. מנקבים דרך כל השכבות בכל סימון, ואז פותחים את כל הקיפולים. איזה תרשים מראה את כל החורים בנייר המקורי? אין לנקב תאים נוספים.`, panels: [initial, final], choices: alts.map(a => ({ text: 'נייר פתוח', panels: [{ n, paper, holes: a }], value: a })), steps: reverseSteps, explanation: `פותחים את הקיפולים בסדר הפוך לזה שבו נסגרו. ${reverseSteps.map((s, k) => `בשלב ${k + 1} רואים ${s.holes.length} מיקומי חורים שונים`).join('; ')}. חורים בשכבות שנפגשות באותו מיקום נספרים פעם אחת במבט המקופל, אך נפרדים בפתיחה. בנייר הפתוח יש ${answer.length} חורים, בתאים ${coords(answer, n)}. ${family === 'overlapping_layers' ? 'אין להוסיף חור באזור שבו לא היה נייר מלכתחילה.' : 'כל מיקום חייב להיות תמונת השיקוף של ניקוב קיים באחד משלבי הפתיחה.'}` };
}
function routePath(n, walls, start, goal, via) { const q = [[start, start === via, [start]]], seen = new Set; while (q.length) {
    const [at, visited, path] = q.shift(), k = `${at}:${visited}`;
    if (seen.has(k))
        continue;
    seen.add(k);
    if (at === goal && visited)
        return path;
    for (const next of neighbors(at, n, n))
        if (!walls.includes(next))
            q.push([next, visited || next === via, [...path, next]]);
} return null; }
function routeSpec(r, i) {
    const n = 5, start = r.int(5) * 5, goal = r.int(5) * 5 + 4, via = 6 + r.int(13), walls = cells(r, n, 5 + i % 3).filter(p => ![start, goal, via].includes(p)), route = routePath(n, walls, start, goal, via);
    if (!route || route.length < 7 || start === via || goal === via)
        return routeSpec(r, i);
    const answer = route.length - 1;
    return { model: { type: 'route', n, walls, start, goal, via }, prompt: `יוצאים מתא A, חייבים לבקר בתא B, ומסיימים בתא C. בכל צעד עוברים לתא צמוד אופקית או אנכית; אין תנועה באלכסון ואין כניסה לתאים האפורים. מותר לבקר שוב בתא. מהו מספר הצעדים הקטן ביותר? ${GRID_NOTE}`, panels: [{ n, walls, tags: { [start]: 'A', [via]: 'B', [goal]: 'C' }, direction: { at: start, dr: 0, dc: 1 } }], choices: numeric(answer).map(v => ({ text: `${v} צעדים`, value: v })), steps: [{ n, walls, tags: { [start]: 'A', [via]: 'B', [goal]: 'C' }, path: route, label: '1' }], explanation: `כל מסלול תקף מתפצל במספר צעדים מזערי מ־A ל־B ואז מ־B ל־C. המרחקים הם ${routePath(n, walls, start, via, via).length - 1} ו־${routePath(n, walls, via, goal, via).length - 1}; סכומם ${answer}. הקו בפתרון מציג מסלול שמשיג את החסם. סדר התאים שלו הוא ${coords(route, n)}; מספר הצעדים קטן באחד ממספר התאים ברשימה.` };
}
const DELTA = [[-1, 0], [0, 1], [1, 0], [0, -1]];
function viewpointSpec(r, i) {
    const n = 5, start = r.pick([6, 7, 8, 11, 12, 13, 16, 17, 18]), initial = r.int(4);
    let pos = start, dir = initial;
    const commands = [], route = [start];
    for (let j = 0; j < 4 + i % 3; j++) {
        const choices = [-1, 0, 1].map(turn => { const d = (dir + turn + 4) % 4, [dr, dc] = DELTA[d], rr = Math.floor(pos / n) + dr, cc = pos % n + dc; return { turn, d, rr, cc }; }).filter(p => p.rr >= 0 && p.cc >= 0 && p.rr < n && p.cc < n);
        const step = r.pick(choices);
        dir = step.d;
        pos = step.rr * n + step.cc;
        commands.push(step.turn);
        route.push(pos);
    }
    if (pos === start)
        return viewpointSpec(r, i);
    const choices = [pos, ...r.shuffle(range(n * n).filter(p => p !== pos && p !== start)).slice(0, 3)];
    return { model: { type: 'viewpoint', n, start, initial, commands }, prompt: `הדמות מתחילה בתא A ופונה בכיוון החץ. פנייה נעשית במקום ביחס לכיוון שאליו הדמות פונה באותו רגע, ואחריה מתקדמים תא אחד. בצעו לפי הסדר: ${commands.map((t, j) => `${j + 1}. ${t === 0 ? 'ישר' : t === 1 ? 'פנייה ימינה' : 'פנייה שמאלה'} ואז צעד אחד`).join('; ')}. באיזה תא תסיים? באפשרויות התא הסופי מסומן בכחול. ${GRID_NOTE}`, panels: [{ n, tags: { [start]: 'A' }, direction: { at: start, dr: DELTA[initial][0], dc: DELTA[initial][1] } }], choices: choices.map(v => ({ text: 'מיקום סופי', panels: [{ n, cells: [v], tags: { [start]: 'A' } }], value: v })), steps: [{ n, tags: { [start]: 'A' }, path: route, direction: { at: pos, dr: DELTA[dir][0], dc: DELTA[dir][1] }, cells: [pos], label: '1' }], explanation: `מעדכנים את כיוון הדמות לפני כל צעד; ימין הדמות אינו תמיד ימין האיור. מיקומי הדמות, כולל ההתחלה, הם ${coords(route, n)}. התא האחרון הוא שורה ${Math.floor(pos / n) + 1}, עמודה ${pos % n + 1}. הקו בפתרון עובר בכל המיקומים לפי הסדר.` };
}
function traceRay(n, mirrors, start) { let row = start, col = -1, dr = 0, dc = 1, bounces = 0; const path = [], seen = new Set; while (path.length < 200) {
    row += dr;
    col += dc;
    if (row < 0 || col < 0 || row >= n || col >= n)
        return { port: row < 0 ? `N${col + 1}` : row >= n ? `S${col + 1}` : col < 0 ? `W${row + 1}` : `E${row + 1}`, path, bounces };
    const at = row * n + col, k = `${at}:${dr}:${dc}`;
    if (seen.has(k))
        return null;
    seen.add(k);
    path.push(at);
    if (mirrors[at]) {
        [dr, dc] = mirrors[at] === '/' ? [-dc, -dr] : [dc, dr];
        bounces++;
    }
} return null; }
const portText = p => `${({ N: 'הצלע העליונה, עמודה', S: 'הצלע התחתונה, עמודה', W: 'הצלע השמאלית, שורה', E: 'הצלע הימנית, שורה' })[p[0]]} ${p.slice(1)}`;
function raySpec(r, i) {
    const n = 5, mirrors = {};
    for (const p of cells(r, n, 5 + i % 4))
        mirrors[p] = r.int(2) ? '/' : '\\';
    const start = r.int(n), result = traceRay(n, mirrors, start);
    if (!result || result.bounces < 2 || result.bounces > 7)
        return raySpec(r, i);
    const options = [result.port, ...r.shuffle(['N', 'S', 'E', 'W'].flatMap(s => range(n).map(j => s + (j + 1))).filter(v => v !== result.port)).slice(0, 3)];
    return { model: { type: 'ray', n, mirrors, start }, prompt: `קרן נכנסת משמאל למרכז שורה ${start + 1}, בכיוון החץ. היא נעה בין מרכזי תאים. בכל מראה אלכסונית היא מוחזרת בזווית ישרה: זווית הפגיעה שווה לזווית ההחזרה; תא ללא מראה אינו משנה את הכיוון. מאיזה פתח בגבול הלוח תצא הקרן? ${GRID_NOTE}`, panels: [{ n, mirrors, direction: { at: start * n, dr: 0, dc: 1 } }], choices: options.map(v => ({ text: portText(v), value: v })), steps: [{ n, mirrors, path: result.path, direction: { at: start * n, dr: 0, dc: 1 }, label: '1' }], explanation: `עוקבים עד המראה הקרובה, משנים כיוון רק שם וממשיכים. הקרן עוברת ${result.bounces} החזרות. רצף מרכזי התאים הוא ${coords(result.path, n)}; לאחר התא האחרון היא יוצאת דרך ${portText(result.port)}. הקו הכתום בפתרון מציג את המסלול, כולל חזרות דרך תאים שכבר נחצו.` };
}
function pieceSpec(r, i) {
    const n = 5, target = poly(r, n, 12 + i % 4), part = r.shuffle(target).slice(0, 4 + i % 3), remaining = minus(target, part), answer = normalize(part, n);
    if (!connected(answer, n))
        return pieceSpec(r, i);
    const alternatives = [answer, ...variants(answer, r, n).map(a => normalize(a, n))];
    if (new Set(alternatives.map(key)).size < 4)
        return pieceSpec(r, i);
    return { model: { type: 'missing', n, target, remaining }, prompt: `תרשים 1 הוא הצורה השלמה ותרשים 2 הוא החלק שכבר הונח במקומו. איזה חלק משלים בדיוק את כל התאים החסרים בלי חפיפה ובלי חריגה? מותר להזיז את החלק בלבד; אסור לסובב או לשקף אותו. כל משבצת באותו גודל. ${GRID_NOTE}`, panels: [BOARD(target, n, '1'), BOARD(remaining, n, '2')], choices: alternatives.map(a => ({ text: 'חלק משלים', panels: [BOARD(a, n)], value: a })), steps: [BOARD(target, n, '1'), { n, cells: remaining, colors: Object.fromEntries(part.map(p => [p, S.C.mark])), label: '2' }, BOARD(answer, n, '3')], explanation: `מחסרים מהצורה השלמה את התאים שכבר כוסו. נשארים ${part.length} תאים: ${coords(part, n)}. בפתרון 2 הם מסומנים בכתום. מזיזים את החלק כך שהתא השמאלי העליון של המסגרת שלו מתאים למסגרת החסר; צורת פתרון 3 מכסה בדיוק את החסר. שוויון בשטח בלבד אינו מספיק: מיקום כל בליטה ושקע חייב להתאים.` };
}
const tileShapes = [{ n: 4, cells: [0, 1, 2, 3] }, { n: 4, cells: [0, 1, 4, 5] }, { n: 4, cells: [0, 1, 2, 5] }, { n: 4, cells: [0, 4, 8, 9] }, { n: 4, cells: [1, 2, 4, 5] }];
function tilingSpec(r, i) {
    const n = 5, correctPiece = r.int(tileShapes.length), piece = tileShapes[correctPiece], count = 2 + i % 2, poss = ['I', 'CW', 'HALF', 'CCW'].flatMap(op => place(transform(piece.cells, piece.n, op), piece.n, n, n));
    let selected = [], target = [];
    for (let j = 0; j < count; j++) {
        const candidates = poss.filter(a => !a.some(p => target.includes(p)) && (j === 0 || a.some(p => neighbors(p, n, n).some(t => target.includes(t)))));
        if (!candidates.length)
            return tilingSpec(r, i);
        const p = r.pick(candidates);
        selected.push(p);
        target = union(target, p);
    }
    const feasible = tileShapes.map(p => tilings(target, n, n, [p], { repeat: true, limit: 1 }).length > 0);
    const wrong = range(tileShapes.length).filter(j => !feasible[j]);
    if (wrong.length < 3)
        return tilingSpec(r, i);
    const options = [correctPiece, ...r.shuffle(wrong).slice(0, 3)];
    const colors = {};
    selected.forEach((a, j) => a.forEach(p => colors[p] = ['#60A5FA', '#F59E0B', '#34D399'][j]));
    return { model: { type: 'tiling', n, target, count }, prompt: `איזה אריח מהאפשרויות מאפשר לרצף את כל הצורה בעזרת ${count} עותקים זהים שלו, בלי רווח ובלי חפיפה? מותר להזיז ולסובב כל עותק ברבעי סיבוב, אך אסור לשקף או לחתוך. כל תא קטן הוא יחידת שטח אחת.`, panels: [BOARD(target, n, '1')], choices: options.map(j => ({ text: 'אריח', panels: [BOARD(tileShapes[j].cells, 4)], value: tileShapes[j] })), steps: [{ n, colors, label: '1' }, ...selected.map((a, j) => BOARD(a, n, String(j + 2)))], explanation: `שטח הצורה הוא ${target.length} תאים, לכן נדרשים בדיוק ${count} אריחים בני 4 תאים. השטח לבדו אינו מכריע: גם הקצוות חייבים להתאים. הפתרון הצבעוני מציג כיסוי מלא; מיקומי העותקים הם ${selected.map((a, j) => `${j + 1}: ${coords(a, n)}`).join(' | ')}. בכל אפשרות אחרת נבדקו כל ההזזות ורבעי הסיבוב האפשריים ולא קיים כיסוי בלי חפיפה.` };
}
function assemblySpec(r, i) {
    const n = 5, pieces = [{ n, cells: poly(r, n, 4) }, { n, cells: poly(r, n, 3 + i % 2) }], poss = pieces.map(p => ['I', 'CW', 'HALF', 'CCW'].flatMap(op => place(transform(p.cells, n, op), n, n, n)));
    const a = r.pick(poss[0]), bs = poss[1].filter(b => !b.some(p => a.includes(p)) && b.some(p => neighbors(p, n, n).some(x => a.includes(x))));
    if (!bs.length)
        return assemblySpec(r, i);
    const b = r.pick(bs), target = union(a, b), wrong = [];
    for (let t = 0; t < 500 && wrong.length < 3; t++) {
        const candidate = poly(r, n, target.length);
        if (equal(candidate, target) || wrong.some(v => equal(v, candidate)))
            continue;
        if (!tilings(candidate, n, n, pieces, { limit: 1 }).length)
            wrong.push(candidate);
    }
    if (wrong.length !== 3)
        return assemblySpec(r, i);
    const colors = Object.fromEntries([...a.map(p => [p, S.C.fill]), ...b.map(p => [p, S.C.mark])]);
    return { model: { type: 'assembly', n, pieces }, prompt: 'לפניכם שני חלקים. באיזו צורה מהאפשרויות אפשר להשתמש בכל חלק פעם אחת ולכסות בדיוק את הצורה, בלי חפיפה ובלי רווח? מותר להזיז ולסובב ברבעי סיבוב; אסור לשקף, לחתוך או להשמיט חלק. כל המשבצות באותו גודל.', panels: pieces.map((p, j) => BOARD(p.cells, n, String(j + 1))), choices: [target, ...wrong].map(a => ({ text: 'צורה מורכבת', panels: [BOARD(a, n)], value: a })), steps: [{ n, colors, label: '1' }, BOARD(a, n, '2'), BOARD(b, n, '3')], explanation: `מניחים את חלק 1 בתאים ${coords(a, n)} ואת חלק 2 בתאים ${coords(b, n)}. קבוצות התאים זרות, וסכומן מכסה את כל ${target.length} תאי הצורה. בפתרון 1 כל חלק צבוע בצבע אחר. למסיחים אותו שטח כולל, אך אין בהם מיקום חוקי לשני החלקים יחד, גם לאחר בדיקת רבעי הסיבוב.` };
}
function silhouetteSpec(r, i) { const n = 5, a = poly(r, n, 7), b = poly(r, n, 6); const target = union(a, b); if (target.length < 9)
    return silhouetteSpec(r, i); const colors = Object.fromEntries([...a.map(p => [p, S.C.fill]), ...b.map(p => [p, S.C.mark])]); return { model: { type: 'silhouette', n, a, b }, prompt: `שני החלקים הצבעוניים מונחים זה על זה בדיוק במיקום המוצג. איזה תרשים מציג את הצללית המאוחדת שלהם — כל תא המכוסה בחלק אחד לפחות? אין לשנות מיקום או כיוון, ותא שבו החלקים חופפים מופיע פעם אחת. ${GRID_NOTE}`, panels: [{ n, colors, label: '1' }], choices: opticalOptions(target, r, n), steps: [BOARD(a, n, '1'), BOARD(b, n, '2'), BOARD(target, n, '3')], explanation: `לוקחים את איחוד התאים של שני החלקים. בחלק הראשון ${a.length} תאים, בשני ${b.length}, ו־${a.filter(p => b.includes(p)).length} תאים משותפים; לכן בצללית ${target.length} תאים. הפתח והבליטות צריכים להישאר באותם מקומות. פתרונות 1 ו־2 מפרידים את השכבות, ופתרון 3 מחבר אותן ללא ספירה כפולה.` }; }
function contains(big, target, n) { return place(target, n, n, n).some(a => a.every(p => big.includes(p))); }
function hiddenSpec(r, i) { const n = 5, target = poly(r, n, 4 + i % 2), placements = place(target, n, n, n), fit = r.pick(placements), answer = union(fit, cells(r, n, 8)), wrong = []; for (let t = 0; t < 500 && wrong.length < 3; t++) {
    const a = cells(r, n, answer.length);
    if (!contains(a, target, n) && !wrong.some(b => equal(a, b)))
        wrong.push(a);
} if (wrong.length < 3)
    return hiddenSpec(r, i); return { model: { type: 'hidden', n, target }, prompt: 'באיזה לוח מהאפשרויות מסתתרת הצורה המוצגת? מותר להזיז את הצורה בלבד, ללא סיבוב או שיקוף. כל תאי הצורה חייבים לחפוף לתאים כחולים בלוח; תאים כחולים נוספים סביבם מותרים. אין דרישה שהצורה תהיה מנותקת מהתאים הנוספים.', panels: [BOARD(target, n, '1')], choices: [answer, ...wrong].map(a => ({ text: 'לוח', panels: [BOARD(a, n)], value: a })), steps: [{ n, cells: answer, colors: Object.fromEntries(fit.map(p => [p, S.C.mark])), label: '1' }], explanation: `הצורה מופיעה בתאים ${coords(fit, n)}, המסומנים בכתום בפתרון. כל תא מהצורה המקורית עובר באותה הזזה. אפשר להתעלם מתאים כחולים נוספים, אך אסור להשלים תא חסר או לשנות את כיוון הצורה. בשאר הלוחות אין אף הזזה שבה כל תאי הצורה מכוסים.` }; }
function maskSpec(r, i) { const n = 5, a = cells(r, n, 12), b = cells(r, n, 9), answer = minus(a, b); return { model: { type: 'mask', n, a, b }, prompt: `תרשים 1 הוא שכבת הצורה. בתרשים 2 מסכה: התאים הכחולים אטומים ושאר התאים שקופים. מניחים את המסכה בדיוק מעל הצורה, ללא הזזה או סיבוב. אילו תאים כחולים של הצורה עדיין ייראו? ${GRID_NOTE}`, panels: [BOARD(a, n, '1'), BOARD(b, n, '2')], choices: opticalOptions(answer, r, n), steps: [BOARD(a, n, '1'), { n, cells: a, colors: Object.fromEntries(b.map(p => [p, '#475569'])), label: '2' }, BOARD(answer, n, '3')], explanation: `תא נראה רק אם הוא מסומן בשכבת הצורה ואינו מכוסה בתא אטום של המסכה. מוחקים את ${a.filter(p => b.includes(p)).length} תאי החפיפה; נשארים ${answer.length} תאים: ${coords(answer, n)}. תא שקוף במסכה אינו יוצר תא חדש במקום שבו לא הייתה צורה.` }; }
function xorMatrix(r, i, two = false) {
    const n = 4, a = cells(r, n, 4), b = cells(r, n, 5), c = cells(r, n, 4), d = cells(r, n, 5), matrix = [a, b, xor(a, b), c, d, xor(c, d), xor(a, c), xor(b, d), xor(xor(a, b), xor(c, d))], missing = two ? [6, 8] : [8];
    if (matrix.some(x => x.length === 0))
        return xorMatrix(r, i, two);
    const correct = missing.map(j => matrix[j]);
    let choices;
    if (two) {
        choices = [correct, [matrix[6], union(matrix[2], matrix[5])], [union(a, c), matrix[8]], [matrix[8], matrix[6]]];
        if (new Set(choices.map(JSON.stringify)).size < 4)
            return xorMatrix(r, i, two);
    }
    else
        choices = [correct, ...variants(matrix[8], r, n).map(x => [x])];
    return { model: { type: 'xor_matrix', n, matrix: matrix.map((a, j) => missing.includes(j) ? null : a), missing }, prompt: `במטריצה 3×3 מפעילים את אותו כלל בכל שורה ובכל עמודה: התרשים השלישי מתקבל מחפיפת שני הראשונים, תוך ביטול תא המסומן בשניהם. כלומר, נשאר תא המסומן בדיוק באחד מהם. ${two ? 'חסרים שני תרשימים, A ו־B. איזו אפשרות משלימה את שניהם? בכל אפשרות A מוצג משמאל ו־B מימין.' : 'איזה תרשים משלים את התא החסר?'} המספור במטריצה הוא משמאל לימין ומלמעלה למטה. ${GRID_NOTE}`, panels: matrix.map((a, j) => missing.includes(j) ? { question: true, label: two ? (j === 6 ? 'A' : 'B') : '?' } : BOARD(a, n, String(j + 1))), columns: 3, choices: choices.map(a => ({ text: two ? 'A ואחריו B' : 'תרשים', panels: a.map((x, j) => BOARD(x, n, two ? ['A', 'B'][j] : undefined)), value: two ? a : a[0] })), steps: missing.map((j, k) => BOARD(matrix[j], n, two ? ['A', 'B'][k] : '1')), explanation: two ? `תחילה משלימים את A מחפיפה וביטול של תאים 1 ו־4: ${coords(matrix[6], n)}. אחר כך משלימים את B גם מתאי 3 ו־6 וגם מ־A ותא 8; בשתי הדרכים מתקבל ${coords(matrix[8], n)}. מסיח שמתקן רק אחד מהחסרים אינו מקיים את כל העמודות והשורה התחתונה.` : `בחיבור התרשימים 3 ו־6 מבטלים את ${matrix[2].filter(p => matrix[5].includes(p)).length} התאים המשותפים. נשארים התאים ${coords(matrix[8], n)}. אותה תוצאה מתקבלת מחיבור וביטול של תרשימים 7 ו־8, ולכן מתקיימים גם כלל השורה וגם כלל העמודה. איחוד ללא ביטול משאיר תאים עודפים.` };
}
function rowColumnSpec(r, i) {
    const n = 5, bases = [asymmetric(r, n, 6), asymmetric(r, n, 7), asymmetric(r, n, 8)], turns = i % 2 ? ['I', 'CCW', 'HALF'] : ['I', 'CW', 'HALF'], matrix = bases.flatMap(a => turns.map(op => transform(a, n, op))), missing = 7, correct = matrix[missing], wrong = [matrix[6], matrix[8], matrix[4]];
    return { model: { type: 'row_column', n, matrix: matrix.map((v, j) => j === missing ? null : v) }, prompt: `בכל שורה נשמרת אותה צורה, אך כיוונה משתנה מצעד לצעד. פעולת המעבר מעמודה לעמודה זהה בכל שלוש השורות. איזה תרשים חסר? העמודות נקראות משמאל לימין, והמספור מלמעלה למטה. אין שינוי במספר התאים ואין שיקוף.`, panels: matrix.map((a, j) => j === missing ? { question: true, label: '?' } : BOARD(a, n, String(j + 1))), columns: 3, choices: [correct, ...wrong].map(a => ({ text: 'תרשים', panels: [BOARD(a, n)], value: a })), steps: [BOARD(matrix[6], n, '1'), BOARD(correct, n, '2'), BOARD(matrix[8], n, '3')], explanation: `בשתי השורות המלאות מזהים ${opText[turns[1]]} בכל מעבר ימינה. בשורה התחתונה הצורה שונה, אך הפעולה חייבת להיות זהה. מפעילים אותה על תא 7 ומקבלים את תאי ${coords(correct, n)}. אותה פעולה נוספת נותנת בדיוק את תא 9. המסיח עם צורת השורה האמצעית מקיים את הכיוון אך מפר את זהות הצורה בשורה.` };
}
function exampleSpec(r, i, family) {
    const n = 5, op = ['CW', 'V', 'CCW', 'H'][i], a = asymmetric(r, n, 6), b = asymmetric(r, n, 7), aa = transform(a, n, op), bb = transform(b, n, op), query = asymmetric(r, n, 8);
    let correct, choices, prompt, steps, extra, model;
    if (family === 'rotation_or_reflection') {
        // The first example alone deliberately leaves both a rotation and a
        // reflection plausible. The second is asymmetric and disambiguates them.
        const symmetric = [0, 1, 5, 7, 11, 12], first = transform(symmetric, n, op);
        const confusable = ops.find(t => t !== op && equal(transform(symmetric, n, t), first));
        const candidates = [op, confusable, ...r.shuffle(ops.filter(x => x !== op && x !== confusable)).slice(0, 2)];
        return { model: { type: 'infer_op', n, examples: [[symmetric, first], [b, bb]] }, prompt: `אותה פעולה גאומטרית בוצעה בשתי הדוגמאות: 1 הפך ל־2, ו־3 הפך ל־4. הפעולה נעשית סביב מרכז המסגרת, ללא הזזה. איזו מהפעולות המוצעות מסבירה את שתי הדוגמאות יחד? יש לבדוק גם את הדוגמה השנייה; צורה סימטרית לבדה עלולה להתאים לכמה פעולות.`, panels: [BOARD(symmetric, n, '1'), BOARD(first, n, '2'), BOARD(b, n, '3'), BOARD(bb, n, '4')], choices: candidates.map(v => ({ text: opText[v], value: v })), steps: [BOARD(b, n, '1'), BOARD(bb, n, '2')], explanation: `בודקים כל הצעה על שתי הדוגמאות. ${opText[op]} מעבירה את כל התאים בדוגמה 1 לתוצאה 2 ואת כל תאי דוגמה 3 לתוצאה 4. בדוגמה הלא־סימטרית, התאים ${coords(b, n)} עוברים לתאים ${coords(bb, n)}. כל הצעה אחרת נכשלת לפחות באחת הדוגמאות; התאמה חלקית או סימטריה של הדוגמה הראשונה אינה מספיקה.` };
    }
    if (family === 'inverse_examples') {
        const result = transform(query, n, op);
        correct = query;
        extra = [{ question: true, label: '?' }, BOARD(result, n, '5')];
        prompt = 'לאחר מכן אותה פעולה הופעלה על צורה חסרה והתקבל תרשים 5. מה הייתה הצורה לפני הפעולה?';
        model = { type: 'inverse', n, examples: [[a, aa], [b, bb]], result };
        steps = [BOARD(query, n, '1'), BOARD(result, n, '2')];
    }
    else {
        correct = transform(query, n, op);
        const second = ['V', 'CW', 'H', 'CCW'][i], result = transform(correct, n, second);
        extra = [BOARD(query, n, '5'), { question: true, label: '?' }, BOARD(result, n, '6')];
        prompt = `בשלב הבא מתחילים מתרשים 5, מפעילים את הפעולה שנלמדה מהדוגמאות, ואז מבצעים ${opText[second]} ומקבלים את תרשים 6. מהו מצב הביניים שבין שתי הפעולות?`;
        model = { type: 'intermediate', n, examples: [[a, aa], [b, bb]], query, second, result };
        steps = [BOARD(query, n, '1'), BOARD(correct, n, '2'), BOARD(result, n, '3')];
    }
    choices = opticalOptions(correct, r, n);
    return { model, prompt: `בשתי דוגמאות מופעלת אותה פעולה סביב מרכז מסגרת 5×5: 1 הופך ל־2, ו־3 הופך ל־4. ${prompt} ${GRID_NOTE}`, panels: [BOARD(a, n, '1'), BOARD(aa, n, '2'), BOARD(b, n, '3'), BOARD(bb, n, '4'), ...extra], choices, steps, explanation: `שתי הדוגמאות מזהות את הפעולה: ${opText[op]}. ${family === 'inverse_examples' ? 'כדי לשחזר את המקור צריך להפעיל את הפעולה ההפוכה, ולא לחזור אוטומטית על אותה פעולה.' : 'מפעילים תחילה רק את הפעולה שנלמדה; הפעולה השנייה עדיין לא בוצעה במצב הביניים.'} התאים המבוקשים הם ${coords(correct, n)}. תרשימי הפתרון מראים את הסדר ומאפשרים להפעיל שוב את הפעולה קדימה כדי לבדוק שמתקבלת התוצאה הנתונה.` };
}
const BUILD = { views: heightSpec, hidden_cubes: extremumSpec, sections: sectionSpec, opposite_faces: oppositeSpec, folded_orientation: orientationSpec, cube_roll: rollSpec, double_fold: foldSpec, diagonal_fold: foldSpec, overlapping_layers: foldSpec, required_station: routeSpec, viewpoint: viewpointSpec, reflected_ray: raySpec, missing_piece: pieceSpec, tiling: tilingSpec, assembly: assemblySpec, silhouette: silhouetteSpec, hidden_shape: hiddenSpec, negative_mask: maskSpec, matrix_xor: (r, i) => xorMatrix(r, i, false), matrix_row_column: rowColumnSpec, matrix_two_missing: (r, i) => xorMatrix(r, i, true), inverse_examples: exampleSpec, intermediate_examples: exampleSpec, rotation_or_reflection: exampleSpec };
function answerPanels(model, value) {
    if (model.type === 'extremum' || model.type === 'route')
        return [{ quantity: { unit: model.type === 'extremum' ? 'cubes' : 'steps', value } }];
    if (model.type === 'opposite' || model.type === 'roll')
        return [{ w: 1, h: 1, cells: [0], values: [value] }];
    if (model.type === 'ray')
        return [{ n: model.n, mirrors: model.mirrors, exitPort: value }];
    if (model.type === 'infer_op') {
        // Demonstrate the proposed operation on a separate asymmetric marker,
        // not on either solved example from the question.
        const marker = [0, 4, 8, 9];
        return [BOARD(marker, 4, '1'), BOARD(transform(marker, 4, value), 4, '2')];
    }
    throw Error(`Missing visual answer representation: ${model.type}`);
}
function generate(seed = 20261213) {
    const r = rng(seed), rows = [], proof = [], seen = new Set, seenFigures = new Set;
    for (const [family, count, basic, mid, subskillId] of PLAN) {
        for (let i = 0; i < count; i++) {
            let spec, signature, figure;
            for (let retry = 0; retry < 100; retry++) {
                spec = BUILD[family](r, i, family);
                if (spec.model.type === 'view' || spec.model.type === 'section') {
                    const m = spec.model;
                    spec.panels.push({ w: m.w || m.n, h: m.h || m.n, iso: m.heights, label: '2' });
                    spec.prompt += ' תרשים 2 מציג המחשה תלת־ממדית של אותו מבנה; החץ מציין את החזית.';
                }
                signature = JSON.stringify([family, spec.prompt, spec.panels]);
                figure = image(spec.panels, { columns: spec.columns || Math.min(2, spec.panels.length) });
                if (!seen.has(signature) && !seenFigures.has(figure))
                    break;
            }
            if (seen.has(signature) || seenFigures.has(figure))
                throw Error(`Repeated ${family}`);
            seen.add(signature);
            seenFigures.add(figure);
            const index = rows.length, answer = index % 4, sourceChoices = spec.choices;
            if (sourceChoices.length !== 4)
                throw Error(`Four options required: ${family}`);
            const choices = [...sourceChoices.slice(1)];
            choices.splice(answer, 0, sourceChoices[0]);
            const renderedOptions = choices.map(c => c.panels || answerPanels(spec.model, c.value));
            const difficulty = i < basic ? 1 + i % 3 : i < basic + mid ? 4 + i % 4 : 8 + i % 3;
            const row = { id: `exp26_spatial_${String(index + 1).padStart(3, '0')}`, subskillId, family, question_text: spec.prompt, options: choices.map((c, j) => ({ id: S.ids[j], text: c.panels ? `${c.text} ${['א׳', 'ב׳', 'ג׳', 'ד׳'][j]}` : c.text, isCorrect: j === answer, imageUrl: image(renderedOptions[j]) })), correct_answer: S.ids[answer], explanation: `התשובה היא אפשרות ${['א׳', 'ב׳', 'ג׳', 'ד׳'][answer]}. ${spec.explanation}`, media_url: image(spec.panels, { columns: spec.columns || Math.min(2, spec.panels.length) }), media_type: 'image', explanation_image_url: image(spec.steps), difficulty, access_level: index % 10 < 3 ? 'free' : 'premium' };
            rows.push(row);
            proof.push({ id: row.id, model: spec.model, optionValues: choices.map(c => c.value), panels: spec.panels, optionPanels: renderedOptions, steps: spec.steps });
        }
    }
    return { rows, proof };
}
if (require.main === module) {
    const out = process.argv[2];
    if (!out)
        throw Error('Usage: node spatial-generate.cjs <absolute-output.json>');
    const { rows, proof } = generate();
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(rows, null, 2) + '\n');
    fs.writeFileSync(out.replace(/\.json$/, '.proof.json'), JSON.stringify(proof, null, 2) + '\n');
    console.log(JSON.stringify({ count: rows.length, basic: rows.filter(q => q.difficulty <= 3).length, intermediate: rows.filter(q => q.difficulty >= 4 && q.difficulty <= 7).length, advanced: rows.filter(q => q.difficulty >= 8).length, free: rows.filter(q => q.access_level === 'free').length, output: path.resolve(out) }));
}
module.exports = { generate, PLAN };
