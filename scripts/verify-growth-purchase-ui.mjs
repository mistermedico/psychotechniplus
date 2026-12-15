import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const code = file => ts.transpileModule(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
const compiled = new Map();
function setup(file, options = {}) {
  let cursor = 0, dirty = true, tree;
  const slots = [], effects = [], memory = new Map(), calls = { routes: [], events: [], purchases: [], alerts: [], signups: 0 };
  const params = options.params || {}, variant = { value: options.variant || 'control', ready: options.ready !== false };
  const user = { userId: 'guest-id', isGuest: true, isPremium: false, totalAnswered: 0, totalSessions: 0, topicPerformance: {}, hasCompletedOnboarding: false, ...options.user };
  user.initialize = async id => { user.userId = id; user.isGuest = false; dirty = true; };
  user.continueAsGuest = async () => {};
  const storage = { async getItem(k) { return memory.get(k) || null; }, async setItem(k, v) { memory.set(k, v); }, async removeItem(k) { memory.delete(k); } };
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  const React = {
    Fragment: 'Fragment', createElement: (type, props, ...children) => ({ type, props: { ...props, children: children.flat(Infinity) } }),
    useState(initial) { const i = cursor++; if (!slots[i]) slots[i] = { value: typeof initial === 'function' ? initial() : initial }; return [slots[i].value, value => { slots[i].value = typeof value === 'function' ? value(slots[i].value) : value; dirty = true; }]; },
    useRef(initial) { const i = cursor++; return slots[i] || (slots[i] = { current: initial }); },
    useEffect(fn, deps) { const i = cursor++; if (!slots[i] || !same(slots[i].deps, deps)) { const old = slots[i]; slots[i] = { deps }; effects.push(() => { old?.cleanup?.(); slots[i].cleanup = fn(); }); } },
  };
  React.useLayoutEffect = React.useEffect;
  const packages = ['weekly', 'monthly', 'lifetime'].map((identifier, i) => ({ identifier, price: [49.9, 99.9, 199][i], priceString: ['₪49.90', '₪99.90', '₪199.00'][i], isSubscription: i < 2 }));
  const purchase = { packages: options.empty ? [] : packages, isPurchasing: false, isRestoring: false, loadError: options.empty ? 'network' : null, async fetchOfferings() {}, async initialize() {}, async purchase(pkg) { calls.purchases.push(pkg.identifier); return options.purchase ? options.purchase() : { success: false, cancelled: true }; }, async restore() { return options.restore || { isPremium: false }; } };
  const iq = { ownerId: null, ownedTests: [], purchasableTests: [], products: Object.fromEntries(['logic', 'sequences', 'spatial'].map((id, i) => [id, { priceString: ['₪49.90', '₪59.90', '₪69.90'][i] }])), isLoading: false, isPurchasing: false, isRestoring: false, error: null, async loadProducts() {}, async refreshEntitlements() {}, async purchase(id) { calls.purchases.push(id); } };
  const store = value => Object.assign(selector => selector ? selector(value) : value, { getState: () => value });
  const forms = ['logic', 'sequences', 'spatial'].map(id => ({ id, title: id, description: 'תרגול בתחום', minutes: 16, example: { prompt: 'דוגמה', solution: 'פתרון' }, items: [] }));
  const authResult = () => options.pendingEmail ? { data: { user: { id: 'account' }, session: null }, error: null } : { data: { user: { id: 'account', user_metadata: {} }, session: {} }, error: null };
  const modules = {
    react: React,
    'react-native': { View: 'View', Pressable: 'Pressable', TextInput: 'TextInput', ScrollView: 'ScrollView', ActivityIndicator: 'ActivityIndicator', KeyboardAvoidingView: 'KeyboardAvoidingView', Platform: { OS: 'ios' }, StyleSheet: { create: x => x }, Animated: { View: 'View', Value: class { setValue() {} }, parallel: () => ({ start() {} }), timing() {}, spring() {} }, Alert: { alert: (...args) => calls.alerts.push(args) }, Linking: { async openURL() {} }, AccessibilityInfo: { announceForAccessibility() {} }, AppState: { addEventListener: () => ({ remove() {} }) } },
    'expo-router': { useLocalSearchParams: () => params, useRootNavigationState: () => ({ key: 'root' }), router: { push: route => calls.routes.push(route), replace: route => calls.routes.push(route), canGoBack: () => true, back: () => calls.routes.push('back') } },
    'expo-linear-gradient': { LinearGradient: 'LinearGradient' }, 'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' }, '@expo/vector-icons': { Ionicons: 'Icon' }, 'expo-linking': { createURL: path => 'psychotechniplus://' + path }, '@react-native-async-storage/async-storage': storage,
    '../components/HebrewText': { Text: 'Text', TextInput: 'TextInput' }, '../components/IntroOffer': { IntroOffer: 'IntroOffer' },
    '../hooks/useReducedMotion': { useReducedMotion: () => true }, '../lib/offerExperiment': { useOfferExperiment: () => ({ variant: variant.value, ready: variant.ready }) },
    '../constants/colors': { Colors: new Proxy({ gradients: { primary: ['#fff', '#000'] } }, { get: (x, key) => x[key] || '#ddd' }) }, '../constants/theme': { FontFamily: {}, FontSize: {}, Radius: {} },
    '../utils/haptics': { impactAsync() {}, selectionAsync() {}, notificationAsync() {}, ImpactFeedbackStyle: {}, NotificationFeedbackType: {} },
    '../store/userStore': { useUserStore: store(user) }, '../store/purchaseStore': { usePurchaseStore: store(purchase) }, '../store/iqPurchaseStore': { useIQPurchaseStore: store(iq) }, '../store/adminStore': { useAdminStore: store({ isAdmin: false, setIsAdmin() {}, appConfig: { registrationOpen: true } }) },
    '../lib/premiumFunnel': { createFunnelJourney: () => 'purchase_test_journey', trackPremiumFunnel: (...args) => calls.events.push(args) }, '../lib/adminEmail': { notifySignup() {} },
    '../lib/supabase': { supabase: { rpc: async () => ({ data: false }), auth: { async signUp() { calls.signups++; if (options.signup) await options.signup(); return authResult(); }, async signInWithPassword() { return authResult(); } } } },
    '../data/iqTests': { iqForms: forms }, '../data/iqAdvancedForms': { advancedIQForms: forms }, '../data/iqEditionB': { editionB: forms }, '../data/iqAttempt': {}, '../utils/textDirection': { formatQuestionText: v => v },
  };
  function load(name) { if (!compiled.has(name)) compiled.set(name, code(name)); const m = { exports: {} }; new Function('require', 'module', 'exports', compiled.get(name))(key => { if (key === '../components/purchaseReturn') return load('components/purchaseReturn.ts'); if (!(key in modules)) throw Error('Unexpected dependency ' + key); return modules[key]; }, m, m.exports); return m.exports; }
  const Component = load(file).default;
  function expand(n) { if (!n || typeof n !== 'object') return n; if (typeof n.type === 'function') return expand(n.type(n.props)); return { ...n, props: { ...n.props, children: (n.props?.children || []).map(expand) } }; }
  function render() { let loops = 0; while (dirty) { assert.ok(++loops < 20); dirty = false; cursor = 0; tree = expand(Component()); while (effects.length) effects.shift()(); } }
  function nodes(check) { const walk = n => !n || typeof n !== 'object' ? [] : [...(check(n) ? [n] : []), ...(n.props?.children || []).flatMap(walk)]; return walk(tree); }
  const text = n => typeof n === 'string' || typeof n === 'number' ? String(n) : (n?.props?.children || []).map(text).join('');
  const buttons = () => nodes(n => n.type === 'Pressable');
  function button(label) { const b = buttons().find(n => n.props.accessibilityLabel === label || text(n) === label); assert.ok(b, 'Missing button ' + label); return b; }
  async function settle() { for (let i = 0; i < 15; i++) { await Promise.resolve(); render(); } }
  render();
  return { calls, user, variant, memory, load, nodes, text: () => text(tree), buttons, button, render: () => { dirty = true; render(); }, settle,
    async press(b) { if (typeof b === 'string') b = button(b); assert.ok(!b.props.disabled); const result = b.props.onPress(); render(); await result; await settle(); },
    input(label, value) { const n = nodes(n => n.type === 'TextInput' && n.props.accessibilityLabel === label)[0]; assert.ok(n); n.props.onChangeText(value); render(); } };
}

test('guest sees real prices and all selectable plans; selection survives auth without purchase', async () => {
  const f = setup('app/paywall.tsx');
  assert.match(f.text(), /₪49.90/); assert.match(f.text(), /₪99.90/); assert.match(f.text(), /₪199.00/);
  await f.press(f.buttons().find(n => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel.includes('לצמיתות')));
  await f.press('יצירת חשבון והמשך לתוכנית שבחרתי');
  assert.equal(f.calls.routes.at(-1).params.plan, 'lifetime'); assert.equal(f.calls.routes.at(-1).params.mode, 'register'); assert.deepEqual(f.calls.purchases, []);
});
test('experiment changes default and order, but never a deliberate choice or explicit return', async () => {
  const f = setup('app/paywall.tsx');
  assert.match(f.buttons().find(n => n.props.accessibilityRole === 'radio').props.accessibilityLabel, /שבועי/);
  await f.press(f.buttons().find(n => n.props.accessibilityLabel?.includes('לצמיתות')));
  f.variant.value = 'monthly_first'; f.render();
  assert.match(f.buttons().find(n => n.props.accessibilityState?.checked).props.accessibilityLabel, /לצמיתות/);
  const returned = setup('app/paywall.tsx', { params: { plan: 'weekly', returned: '1' }, variant: 'monthly_first', user: { userId: 'a', isGuest: false } });
  assert.match(returned.buttons().find(n => n.props.accessibilityState?.checked).props.accessibilityLabel, /שבועי/); assert.deepEqual(returned.calls.purchases, []);
});
test('store price failure exposes retry and free continuation, never an actionable unknown price', () => {
  const f = setup('app/paywall.tsx', { empty: true });
  assert.ok(f.button('יצירת חשבון והמשך לתוכנית שבחרתי').props.disabled); f.button('נסה שוב'); f.button('אפשר להמשיך בתרגול החינמי');
  assert.ok(f.calls.events.some(e => e[1] === 'prices_failed'));
});
test('assignment readiness prevents an intermediate default flashing or accepting a checkout', () => {
  const f = setup('app/paywall.tsx', { ready: false });
  assert.equal(f.buttons().filter(n => n.props.accessibilityRole === 'radio').length, 0);
  assert.ok(f.button('יצירת חשבון והמשך לתוכנית שבחרתי').props.disabled);
  assert.ok(!f.calls.events.some(e => e[1] === 'prices_ready'));
  f.variant.value = 'monthly_first'; f.variant.ready = true; f.render();
  assert.match(f.buttons().find(n => n.props.accessibilityState?.checked).props.accessibilityLabel, /חודשי/);
});
test('cancelling premium restore is silent and a retained purchase tap cannot charge twice', async () => {
  const f = setup('app/paywall.tsx', { user: { userId: 'account', isGuest: false }, restore: { isPremium: false, cancelled: true } });
  await f.press('שחזר רכישה קודמת'); assert.deepEqual(f.calls.alerts, []);
  let release; const gate = new Promise(resolve => { release = resolve; });
  const purchase = setup('app/paywall.tsx', { user: { userId: 'account', isGuest: false }, purchase: () => gate });
  const tap = purchase.buttons().find(n => n.props.accessibilityLabel?.startsWith('המשך לרכישה')).props.onPress;
  const a = tap(), b = tap(); assert.equal(purchase.calls.purchases.length, 1); release({ success: false, cancelled: true }); await Promise.all([a, b]);
});
test('personalized context uses actual saved answers, not invented scores', () => {
  const f = setup('app/paywall.tsx', { user: { totalAnswered: 5, totalSessions: 1, topicPerformance: { topic_logic: { history: [true, false, false, true, false].map(isCorrect => ({ isCorrect })) } } } });
  assert.match(f.text(), /2 מתוך 5/); assert.match(f.text(), /5 שאלות נענו · אימון אחד הושלם/);
});
test('registration needs one password, prevents repeated submit, and returns chosen plan with no automatic purchase', async () => {
  let release; const gate = new Promise(resolve => { release = resolve; });
  const f = setup('app/auth.tsx', { params: { mode: 'register', redirect: 'paywall', plan: 'lifetime', source: '/results' }, signup: () => gate });
  assert.equal(f.nodes(n => n.props?.accessibilityLabel === 'אימות סיסמה').length, 0);
  f.input('כתובת מייל', 'test@example.com'); f.input('סיסמה', 'secret123');
  const handler = f.button('יצירת חשבון').props.onPress;
  const first = handler(), second = handler(); await f.settle(); assert.equal(f.calls.signups, 1); release(); await Promise.all([first, second]); await f.settle();
  assert.equal(f.calls.routes.at(-1).params.plan, 'lifetime'); assert.equal(f.calls.routes.at(-1).pathname, '/paywall'); assert.deepEqual(f.calls.purchases, []);
  assert.ok(f.calls.events.some(e => e[1] === 'auth_success'));
});
test('email confirmation keeps safe return intent; malformed routes cannot be persisted', async () => {
  const f = setup('app/auth.tsx', { params: { mode: 'register', redirect: 'iq', plan: 'logic' }, pendingEmail: true });
  f.input('כתובת מייל', 'test@example.com'); f.input('סיסמה', 'secret123'); await f.press('יצירת חשבון');
  const helper = f.load('components/purchaseReturn.ts'); assert.equal((await helper.takePurchaseReturn()).plan, 'logic'); assert.equal(await helper.takePurchaseReturn(), null);
  assert.equal(helper.normalizePurchaseReturn({ redirect: 'https://bad.example' }), null);
  assert.equal(helper.normalizePurchaseReturn({ redirect: 'paywall', plan: 'logic', source: 'private text' }).plan, '');
});
test('IQ guest sees individual price and goes to registration with the selected test', async () => {
  const f = setup('app/iq.tsx'); assert.match(f.text(), /₪69.90 · תשלום חד־פעמי/);
  await f.press('יצירת חשבון והמשך · ₪69.90'); assert.equal(f.calls.routes.at(-1).params.plan, 'spatial'); assert.equal(f.calls.routes.at(-1).params.mode, 'register'); assert.deepEqual(f.calls.purchases, []);
});
