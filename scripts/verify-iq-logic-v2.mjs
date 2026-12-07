import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logicAdvancedItems as items } from '../data/iqLogicAdvanced.ts';

// Independent semantic models: these do not call a question generator or its answer key.
const implies = (a, b) => !a || b;
const bits = (n) => Array.from({ length: 2 ** n }, (_, m) =>
  Array.from({ length: n }, (_, i) => Boolean(m & (1 << i))));
const permutations = (xs) => xs.length === 0 ? [[]] :
  xs.flatMap((x, i) => permutations(xs.filter((_, j) => i !== j)).map((tail) => [x, ...tail]));
const worlds = (properties) => {
  const people = bits(properties);
  // Two objects suffice for the counterexamples below: a witness and a non-witness.
  return [...people.map((p) => [p]), ...people.flatMap((p) => people.map((q) => [p, q]))];
};
function keyedText(index, expected) {
  const item = items[index];
  assert.equal(item.options[item.answer], expected, `Question ${index + 1}`);
}
function uniqueNecessary(index, models, claims) {
  assert.ok(models.length > 0, `Question ${index + 1} premises must be satisfiable`);
  assert.equal(claims.length, 4);
  const entailed = claims.flatMap((claim, i) => models.every(claim) ? [i] : []);
  assert.deepEqual(entailed, [items[index].answer], `Question ${index + 1}: exactly one necessary option`);
}

test('24 authored items have progressive levels, balanced keys and complete distinct Hebrew content', () => {
  assert.equal(items.length, 24);
  assert.deepEqual(items.map((q) => q.difficulty), [
    ...Array(8).fill('foundation'), ...Array(8).fill('intermediate'), ...Array(8).fill('advanced'),
  ]);
  assert.deepEqual([0, 1, 2, 3].map((p) => items.filter((q) => q.answer === p).length), [6, 6, 6, 6]);
  assert.equal(new Set(items.map((q) => q.prompt)).size, 24);
  assert.equal(new Set(items.map((q) => q.skill)).size, 6);
  assert.ok(new Set(items.map((q) => q.kind)).size >= 12);
  for (const q of items) {
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4);
    assert.ok(q.skill && q.kind && /[א-ת]/.test(q.prompt));
    assert.ok(q.prompt.length >= 50 && q.explanation.length >= 100);
    assert.ok(!/אחוזון|נורמה|מנת משכל|IQ\s*\d/i.test(q.prompt + q.explanation));
  }
});

test('1: contraposition excludes express service, with countermodels for the converse and destination', () => {
  // Per parcel: express, scanned, abroad. The first parcel is Tamar's and has left unscanned.
  const models = worlds(3).filter((w) => !w[0][1] && w.every(([e, s]) => implies(e, s)));
  uniqueNecessary(0, models, [() => false, (w) => w.every(([e, s]) => implies(s, e)),
    (w) => !w[0][0], (w) => w[0][2]]);
  keyedText(0, 'החבילה של תמר לא נשלחה בשירות המהיר');
});

test('2: an existential intersection transfers exclusion but does not make it universal', () => {
  // blue, ceramic, outdoor
  const models = worlds(3).filter((w) => w.every(([, c, o]) => !(c && o)) && w.some(([b, c]) => b && c));
  uniqueNecessary(1, models, [(w) => w.some(([b, , o]) => b && !o),
    (w) => w.every(([b, c]) => implies(b, c)), (w) => w.every(([b, , o]) => !(b && o)),
    (w) => w.every(([, c, o]) => implies(!o, c))]);
});

test('3: every presentation slot is filled, making Tal immediately before Ron', () => {
  const valid = permutations(['ליה', 'נועה', 'טל', 'רון']).filter((p) =>
    p.indexOf('ליה') < p.indexOf('טל') && p.indexOf('טל') < p.indexOf('רון') &&
    p.indexOf('נועה') > p.indexOf('ליה') && p.indexOf('נועה') < p.indexOf('טל'));
  assert.deepEqual(valid, [['ליה', 'נועה', 'טל', 'רון']]);
  keyedText(2, valid[0][valid[0].indexOf('רון') - 1]);
});

test('4: independent feature coding preserves the stated character order', () => {
  const examples = [['מנוקד', 'קטן', 'נק'], ['מפוספס', 'קטן', 'פק'], ['מנוקד', 'גדול', 'נג']];
  const patterns = new Map(examples.map(([p, , code]) => [p, code[0]]));
  const sizes = new Map(examples.map(([, s, code]) => [s, code[1]]));
  for (const [p, s, code] of examples) assert.equal(patterns.get(p) + sizes.get(s), code);
  keyedText(3, patterns.get('מפוספס') + sizes.get('גדול'));
});

test('5: seeing a double seam leaves both waterproof and non-waterproof models', () => {
  const models = bits(2).filter(([waterproof, seam]) => implies(waterproof, seam) && seam);
  assert.deepEqual(new Set(models.map(([waterproof]) => waterproof)), new Set([false, true]));
  keyedText(4, 'ייתכן שגם תיק שאינו עמיד למים עשוי עם תפר כפול');
});

test('6: exactly one true label rules out blue but leaves two token locations', () => {
  const valid = ['red', 'blue', 'green'].filter((p) =>
    [p === 'red', p !== 'red', p === 'blue'].filter(Boolean).length === 1);
  assert.deepEqual(valid, ['red', 'green']);
  uniqueNecessary(5, valid, [(p) => p === 'red', (p) => p === 'green', (p) => p === 'blue', (p) => p !== 'blue']);
});

test('7: entering without the necessary badge violates the rule regardless of approval', () => {
  const compliant = ([entered, badge, approval]) => implies(entered, badge && approval);
  const scenarios = [bits(1).map(([approval]) => [true, false, approval]),
    [[false, true, false]], [[false, true, false]], [[true, true, true]]];
  assert.deepEqual(scenarios.flatMap((s, i) => s.every((m) => !compliant(m)) ? [i] : []), [items[6].answer]);
  keyedText(6, 'מבקר נכנס בלי תג תקף');
});

test('8: universal inclusion does not assert either class exists or license the converse', () => {
  // rare, catalogued
  const models = worlds(2).filter((w) => w.every(([r, c]) => implies(r, c)));
  uniqueNecessary(7, models, [(w) => w.every(([r, c]) => implies(c, r)),
    (w) => w.some(([r]) => r), (w) => !w.some(([r, c]) => r && !c), (w) => w.some(([, c]) => c)]);
});

test('9: enumerate all 36 colour-role bijections; only Gal can have red', () => {
  const people = ['דנה', 'גל', 'טל'];
  const models = [];
  for (const colours of permutations(['red', 'blue', 'green'])) {
    for (const roles of permutations(['photo', 'edit', 'record'])) {
      if (roles[colours.indexOf('green')] === 'edit' && roles[1] === 'photo' &&
          roles[0] !== 'edit' && colours[0] !== 'red' && colours[2] !== 'blue') {
        models.push({ colours, roles });
      }
    }
  }
  assert.equal(models.length, 1);
  keyedText(8, people[models[0].colours.indexOf('red')]);
});

test('10: only night and no-permission cards can conceal counterexamples to the stated rule', () => {
  // Hidden sides: permission behind NIGHT, permission behind DAY, night behind YES, night behind NO.
  const violationMasks = bits(4).map(([nightHasApproval, , , noApprovalIsNight]) =>
    [!nightHasApproval, false, false, noApprovalIsNight]);
  const sufficient = (selection) => violationMasks.every((v) => !v.some(Boolean) || selection.some((i) => v[i]));
  const proposed = [[0, 2], [1, 3], [0, 3], [1, 2]];
  assert.deepEqual(proposed.flatMap((s, i) => sufficient(s) ? [i] : []), [items[9].answer]);
  assert.ok(!sufficient([0]) && !sufficient([3]));
  keyedText(9, '״לילה״ ו״אין אישור״');
});

test('11: existential greenhouse witness passes through both universal rules', () => {
  // garden, greenhouse, herbaceous, woody
  const models = worlds(4).filter((w) => w.every(([, h, e, woody]) => implies(h, e) && !(e && woody)) &&
    w.some(([g, h]) => g && h));
  uniqueNecessary(10, models, [(w) => w.every(([g, h]) => implies(g, h)),
    (w) => w.some(([g, , , woody]) => g && !woody),
    (w) => w.every(([, h, , woody]) => implies(!woody, h)),
    (w) => w.every(([g, , , woody]) => !(g && woody))]);
});

test('12: the observations fit distinct causal models, including a staffing-only explanation', () => {
  const observed = [{ system: 0, staffingChange: 0, wait: 10 }, { system: 1, staffingChange: 1, wait: 5 }];
  const bySystem = ({ system }) => 10 - 5 * system;
  const byStaff = ({ staffingChange }) => 10 - 5 * staffingChange;
  for (const model of [bySystem, byStaff]) assert.ok(observed.every((row) => model(row) === row.wait));
  assert.notEqual(bySystem({ system: 1, staffingChange: 0 }), byStaff({ system: 1, staffingChange: 0 }));
  keyedText(11, 'גם מספר עובדי הקבלה השתנה, והוא עשוי להשפיע על ההמתנה');
});

test('13: exhaustive book orders prove one impossible option and exhibit witnesses for all others', () => {
  const models = permutations(['אגם', 'יער', 'מדבר', 'נחל', 'שדה']).filter((p) => {
    const at = (s) => p.indexOf(s);
    return at('אגם') < at('יער') && at('מדבר') === at('נחל') + 1 && at('שדה') > 0 && at('שדה') < 4 && at('שדה') < at('יער');
  });
  const claims = [(p) => p[1] === 'יער', (p) => p[0] === 'נחל', (p) => p[4] === 'מדבר', (p) => p[2] === 'שדה'];
  assert.deepEqual(claims.flatMap((c, i) => models.some(c) ? [] : [i]), [items[12].answer]);
  for (const witness of [['נחל', 'מדבר', 'שדה', 'אגם', 'יער'], ['אגם', 'שדה', 'יער', 'נחל', 'מדבר']]) {
    assert.ok(models.some((p) => p.join() === witness.join()), 'Explanation witness must satisfy every rule');
  }
});

test('14: signed AND (urgent OR checked) requires both signed and checked when approved but not urgent', () => {
  const models = bits(3).filter(([signed, urgent, checked]) => signed && (urgent || checked) && !urgent);
  assert.deepEqual(models, [[true, false, true]]);
  keyedText(13, 'היא חתומה ונבדקה בידי בודק');
});

test('15: the second swap uses the changed positions, not the original labels', () => {
  const p = ['דקל', 'ארז', 'זית'];
  [p[0], p[1]] = [p[1], p[0]];
  [p[1], p[2]] = [p[2], p[1]];
  keyedText(14, p.join(', '));
});

test('16: exactly one two-speaker truth assignment satisfies both statements', () => {
  const models = bits(2).filter(([noa, lia]) => noa === lia && lia === (noa !== lia));
  assert.deepEqual(models, [[false, false]]);
  keyedText(15, 'שתיהן משקרות');
});

test('17: enumerate all 576 schedules and topic assignments, retaining the two genuinely possible endings', () => {
  const models = [];
  for (const names of permutations(['יואב', 'נדב', 'רוני', 'מירה'])) {
    for (const topics of permutations(['biology', 'computing', 'art', 'chemistry'])) {
      const at = (n) => names.indexOf(n);
      if (topics.indexOf('computing') === topics.indexOf('biology') + 1 &&
          topics[at('רוני')] === 'art' && topics[at('מירה')] === 'chemistry' &&
          at('יואב') < at('רוני') && at('נדב') !== 0 && at('מירה') > at('נדב')) models.push({ names, topics });
    }
  }
  assert.equal(models.length, 2);
  assert.deepEqual([...new Set(models.map((m) => m.names[1]))], ['נדב']);
  assert.equal(new Set(models.map((m) => m.names[2])).size, 2, 'The explanation must not assert a unique third presenter');
  keyedText(16, 'נדב');
});

test('18: mutually dependent statements resolve consistently to liar, truthful, truthful', () => {
  const models = bits(3).filter(([adam, barak, daniel]) =>
    adam === (barak !== daniel) && barak === !adam && daniel === barak);
  assert.deepEqual(models, [[false, true, true]]);
  keyedText(17, 'אדם משקר; ברק ודניאל דוברי אמת');
});

test('19: only the additional existential tester-volunteer premise guarantees the desired witness', () => {
  // tester, certified, trainee, volunteer
  const models = worlds(4).filter((w) => w.every(([t, c, trainee]) => implies(t, c) && !(trainee && c)));
  const extra = [(w) => w.some(([, c]) => c), (w) => w.every(([, c, , v]) => implies(v, c)),
    (w) => w.every(([, c, , v]) => implies(c, v)), (w) => w.some(([t, , , v]) => t && v)];
  const target = (w) => w.some(([, , trainee, v]) => v && !trainee);
  const sufficient = extra.flatMap((p, i) => {
    const admitted = models.filter(p);
    assert.ok(admitted.length > 0);
    return admitted.every(target) ? [i] : [];
  });
  assert.deepEqual(sufficient, [items[18].answer]);
});

test('20: backwards exclusion of forest followed by the exclusive choice forces coast and boat', () => {
  const models = bits(5).filter(([forest, coast, bridge, permit, boat]) =>
    forest !== coast && implies(forest, bridge) && implies(bridge, permit) && implies(coast, boat) && !permit);
  assert.deepEqual(models, [[false, true, false, false, true]]);
  keyedText(19, 'נבחר מסלול חוף ונדרשת סירה');
});

test('21: only time-saving implies money-saving bridges the gap; existential distractor has a countermodel', () => {
  // saving money, approved, saving time; first object is Guy's proposal.
  const models = worlds(3).filter((w) => !w[0][1] && w.every(([money, approved]) => implies(money, approved)));
  const extra = [(w) => w.every(([m, , t]) => implies(m, t)),
    (w) => w.every(([, a, t]) => implies(a, t)), (w) => w.every(([m, , t]) => implies(t, m)),
    (w) => w.some(([m, , t]) => m && t)];
  assert.deepEqual(extra.flatMap((p, i) => {
    const admitted = models.filter(p);
    assert.ok(admitted.length);
    return admitted.every((w) => !w[0][2]) ? [i] : [];
  }), [items[20].answer]);
  keyedText(20, 'כל הצעה שמקצרת את זמן העבודה חוסכת כסף');
});

test('22: all 120 five-person schedules yield the one fully determined order', () => {
  const valid = permutations(['אור', 'בר', 'גל', 'דנה', 'טל']).filter((p) => {
    const at = (n) => p.indexOf(n);
    return at('אור') < at('בר') && at('טל') === at('בר') + 1 && at('טל') !== 4 && at('אור') !== 0 && at('גל') < at('דנה');
  });
  assert.deepEqual(valid, [['גל', 'אור', 'בר', 'טל', 'דנה']]);
  keyedText(21, valid[0][4]);
});

test('23: invert the composed operations and verify no other starting permutation gives the target', () => {
  const a = ([first, ...rest]) => [...rest, first];
  const b = ([x, y, z, w]) => [x, z, y, w];
  const target = ['זית', 'דקל', 'אלון', 'ברוש'];
  const valid = permutations(target).filter((p) => a(b(a(p))).join() === target.join());
  assert.deepEqual(valid, [['אלון', 'ברוש', 'דקל', 'זית']]);
  keyedText(22, valid[0].join(', '));
  const undoA = (p) => [p.at(-1), ...p.slice(0, -1)];
  assert.deepEqual(undoA(b(undoA(target))), valid[0]);
});

test('24: exactly two selected plants leave precisely two models, both with cedar/cypress equivalence', () => {
  const models = bits(4).filter(([cedar, cypress, palm, olive]) =>
    [cedar, cypress, palm, olive].filter(Boolean).length === 2 &&
    implies(cedar, cypress) && implies(!cedar, palm) && implies(palm, olive));
  assert.deepEqual(models, [[true, true, false, false], [false, false, true, true]]);
  uniqueNecessary(23, models, [([c, , p]) => c === p, ([c, y]) => c === y,
    ([, , p, o]) => p !== o, ([, , , o]) => o]);
});
