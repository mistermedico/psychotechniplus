import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url), ts = require('typescript');
const root = fileURLToPath(new URL('../', import.meta.url)), compiled = new Map();
const normalize = value => value.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');

// Exercise production components, effects and retained event handlers. Small
// question fixtures keep these race regressions independent of question content.
function screen(entry, { premium = false, admin = false } = {}) {
  let clock = 1000, cursor = 0, dirty = true, tree, timerId = 0, prevent;
  const slots = [], pending = [], timers = new Map(), backListeners = new Set(), modules = new Map();
  const user = { isPremium: premium }, administrator = { isAdmin: admin };
  const calls = { begins: 0, reports: [], routes: [], exits: 0 };
  const same = (a, b) => a && b && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
  const React = {
    forwardRef: render => props => render(props, null),
    isValidElement: value => Boolean(value && typeof value === 'object' && value.props),
    Children: { toArray: value => [value].flat(Infinity).filter(v => v != null && typeof v !== 'boolean'), map: (value, fn) => [value].flat(Infinity).filter(v => v != null && typeof v !== 'boolean').map(fn) },
    createElement(type, props, ...children) { return { type, props: { ...props, children: children.flat(Infinity) } }; }, Fragment: 'Fragment',
    useState(initial) {
      const i = cursor++; if (!slots[i]) slots[i] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[i].value, value => { const next = typeof value === 'function' ? value(slots[i].value) : value; if (!Object.is(next, slots[i].value)) { slots[i].value = next; dirty = true; } }];
    },
    useRef(initial) { const i = cursor++; return slots[i] ?? (slots[i] = { current: initial }); },
    useMemo(fn, deps) { const i = cursor++; if (!slots[i] || !same(slots[i].deps, deps)) slots[i] = { value: fn(), deps }; return slots[i].value; },
    useEffect(fn, deps) {
      const i = cursor++;
      if (!slots[i] || !same(slots[i].deps, deps)) {
        const cleanup = slots[i]?.cleanup; slots[i] = { deps, cleanup };
        pending.push(() => { cleanup?.(); slots[i].cleanup = fn(); });
      }
    },
  };
  const report = { status: 'idle', begin() { calls.begins++; report.status = 'idle'; }, async save(value) { calls.reports.push(value); report.status = 'saved'; return true; }, async retry() { return true; } };
  const question = id => ({ id, domain: 'verbal', prompt: 'בחרו תשובה', options: ['אחד', 'שניים', 'שלושה', 'ארבעה'], answer: 0, explanation: 'האפשרות הראשונה נכונה.' });
  const forms = [{ id: 'a', title: 'טופס א', items: [question('a1'), question('a2')] }, { id: 'b', title: 'טופס ב', items: [question('b1'), question('b2')] }];
  const visual = Array.from({ length: 8 }, (_, i) => ({ id: 'v' + i, kind: 'סוג ' + i, prompt: 'סמנו עיגול', explanation: 'העיגול הוא המטרה.', board: [{ tokens: ['○', '□'] }], targets: [0] }));
  const starter = visual.slice(0, 6);
  const construction = [1, 2].map(i => ({ id: 'n' + i, type: 'number', domain: 'verbal', label: 'מספרים', prompt: 'מהו 1 + 1?', correct: 2, explanation: 'שתיים.' }));
  const external = {
    react: React,
    'react-native': { Pressable: 'Pressable', Text: 'Text', View: 'View', ScrollView: 'ScrollView', TextInput: 'TextInput',
      StyleSheet: { create: value => value, flatten: value => Object.assign({}, ...[value].flat(Infinity).filter(Boolean)) }, Platform: { OS: 'ios' }, AppState: { addEventListener: () => ({ remove() {} }) },
      BackHandler: { addEventListener(_event, callback) { backListeners.add(callback); return { remove() { backListeners.delete(callback); } }; } } },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
    'react-native-svg': { __esModule: true, default: 'Svg', Rect: 'Rect' },
    '@react-navigation/native': { usePreventRemove(enabled, callback) { prevent = { enabled, callback }; } },
    'expo-router': { router: { push(route) { calls.routes.push(route); }, canGoBack: () => true, back() { calls.routes.push('back'); }, replace(route) { calls.routes.push(route); } } },
  };
  const stores = (value, name) => ({ [name]: Object.assign(selector => selector ? selector(value) : value, { getState: () => value }) });
  const local = new Map([
    ['store/userStore.ts', stores(user, 'useUserStore')], ['store/adminStore.ts', stores(administrator, 'useAdminStore')],
    ['hooks/useSpecialTrainingReport.ts', { useSpecialTrainingReport: () => report }],
    ['components/AdBanner.tsx', { AdBanner: 'AdBanner' }], ['components/PerformanceAccessCard.tsx', { PerformanceAccessCard: 'PerformanceAccessCard' }],
    ['lib/ads.ts', { async showInterstitialAfterSession() {} }],
    ['data/reasoningTests.ts', { reasoningForms: forms, reasoningDomains: { verbal: 'מילולי' } }],
    ['data/attentionTests.ts', { attentionForms: [], visualSearchItems: visual, visualSearchMixedItems: visual, visualSearchStarterItems: starter, isVisualSearchStarter: value => value === starter }],
    ['data/constructionTests.ts', { constructionItems: construction }],
  ].map(([path, value]) => [resolve(root, path), value]));
  if (entry === 'app/reasoning-tests.tsx') {
    local.set(resolve(root, 'components/VisualSearch.tsx'), { VisualSearch: 'VisualSearch' });
    local.set(resolve(root, 'components/ConstructionPractice.tsx'), { ConstructionPractice: 'ConstructionPractice' });
  }
  const FakeDate = class extends Date { constructor(...args) { super(...(args.length ? args : [clock])); } static now() { return clock; } };
  function load(file) {
    const path = resolve(root, file); if (local.has(path)) return local.get(path); if (modules.has(path)) return modules.get(path).exports;
    const module = { exports: {} }; modules.set(path, module);
    if (!compiled.has(path)) compiled.set(path, ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText);
    const req = name => {
      if (external[name]) return external[name]; if (!name.startsWith('.')) return require(name);
      const base = resolve(dirname(path), name); return load([base + '.ts', base + '.tsx', base].find(p => existsSync(p)));
    };
    new Function('require', 'module', 'exports', 'Date', 'setInterval', 'clearInterval', compiled.get(path))(req, module, module.exports, FakeDate,
      (fn, delay) => { const id = ++timerId; timers.set(id, { fn, at: clock + delay, delay }); return id; }, id => timers.delete(id));
    return module.exports;
  }
  const api = load(entry), Component = api.default ?? api.VisualSearch ?? api.ConstructionPractice;
  function expand(node) {
    if (!node || typeof node !== 'object') return node;
    if (typeof node.type === 'function') return expand(node.type(node.props));
    return { ...node, props: { ...node.props, children: (node.props.children ?? []).map(expand) } };
  }
  function flush() {
    let count = 0;
    while (dirty) { assert.ok(++count < 30, 'render loop'); dirty = false; cursor = 0; tree = expand(Component({ onExit() { calls.exits++; } })); while (pending.length) pending.shift()(); }
  }
  function text(node) { return typeof node === 'string' || typeof node === 'number' ? normalize(String(node)) : node?.props?.children?.map(text).join('') ?? ''; }
  function nodes(predicate) {
    // Undefined conditional children are leaves, never a request to restart at
    // the root (which a recursive default parameter would do).
    const visit = node => !node || typeof node !== 'object' ? []
      : [...(predicate(node) ? [node] : []), ...(node.props?.children ?? []).flatMap(visit)];
    return visit(tree);
  }
  function button(label) { return nodes(n => n.type === 'Pressable' && text(n) === label)[0]; }
  function press(node) { assert.ok(node && !node.props.disabled, 'button exists and is enabled'); node.props.onPress(); flush(); }
  function advance(ms) {
    const end = clock + ms;
    for (;;) { const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; const [, timer] = next; clock = timer.at; timer.at += timer.delay; timer.fn(); flush(); }
    clock = end; flush();
  }
  flush();
  return { user, administrator, calls, text, nodes, button, press, advance, get prevent() { return prevent; }, get nativeBack() { return [...backListeners].at(-1); }, click(label) { press(button(label)); }, invoke(callback) { callback(); flush(); } };
}

const paidStarts = [
  ['app/reasoning-tests.tsx', 'טופס ב · ללא הגבלת זמן'],
  ['components/VisualSearch.tsx', 'כל הלוחות · 8 · פרימיום'],
  ['components/ConstructionPractice.tsx', 'כל המשימות · 2'],
];
for (const [entry, label] of paidStarts) {
  test(`${entry}: queued start reads current entitlement after downgrade`, () => {
    const f = screen(entry, { premium: true }), oldStart = f.button(label); f.user.isPremium = false; f.press(oldStart);
    assert.equal(f.calls.begins, 0); assert.equal(f.calls.routes[0].pathname, '/performance-plan');
  });
  test(`${entry}: queued start accepts newly granted premium/admin entitlement`, () => {
    for (const grant of ['premium', 'admin']) {
      const f = screen(entry), oldStart = f.button(label);
      if (grant === 'premium') f.user.isPremium = true; else f.administrator.isAdmin = true;
      f.press(oldStart); assert.equal(f.calls.begins, 1); assert.equal(f.calls.routes.length, 0);
    }
  });
}

test('timed reasoning: retained native back, navigation removal and exit handlers cannot hide the finished result', () => {
  const f = screen('app/reasoning-tests.tsx');
  f.press(f.nodes(n => n.type === 'Pressable' && f.text(n).startsWith('טופס א · ') && f.text(n).endsWith(' דקות'))[0]);
  const nativeBack = f.nativeBack, remove = f.prevent.callback, headerBack = f.nodes(n => n.props.accessibilityLabel === 'חזרה')[0];
  f.press(headerBack); const exit = f.button('יציאה מהמבחן');
  f.advance(60 * 60 * 1000);
  assert.equal(f.calls.reports.length, 1);
  for (const callback of [nativeBack, remove, headerBack.props.onPress, exit.props.onPress]) {
    f.invoke(callback); assert.ok(f.button('לבחירת מבחן אחר')); assert.equal(f.button('יציאה מהמבחן'), undefined);
  }
  assert.equal(f.calls.reports.length, 1);
});

test('visual search: retained submit/removal handlers cannot finish or quit after jumping to another board', () => {
  const f = screen('components/VisualSearch.tsx'); f.click('מסלול היכרות חינמי · 6 לוחות'); f.click('דלג על הלוח');
  const remove = f.prevent.callback;
  f.click('הגשה מוקדמת'); const oldSubmit = f.button('הגשה והצגת תוצאות');
  f.click('ללוח הראשון ללא סימונים'); f.press(oldSubmit); f.invoke(remove);
  assert.equal(f.calls.reports.length, 0); assert.equal(f.button('יציאה לבחירת מסלול'), undefined);
  assert.ok(f.button('דלג על הלוח'));
  f.click('הגשה מוקדמת'); f.click('הגשה והצגת תוצאות');
  assert.equal(f.calls.reports.length, 1);
});

test('construction: retained removal and back handlers cannot replace the completed report', () => {
  const f = screen('components/ConstructionPractice.tsx', { premium: true }); f.click('כל המשימות · 2');
  const remove = f.prevent.callback, nativeBack = f.nativeBack, back = f.button('חזרה');
  f.click('סקירה מוקדמת'); f.click('הגשת התרגול'); f.click('הגשה בכל זאת');
  assert.equal(f.calls.reports.length, 1);
  for (const callback of [remove, nativeBack, back.props.onPress]) { f.invoke(callback); assert.ok(f.button('ניסיון חוזר')); }
  assert.equal(f.calls.reports.length, 1);
});
