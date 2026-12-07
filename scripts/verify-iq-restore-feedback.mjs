import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = ts.createSourceFile('iq.tsx', readFileSync(new URL('../app/iq.tsx', import.meta.url), 'utf8'),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let restoreAction;
function visit(node) {
  if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === 'Action') {
    const prop = (name) => node.attributes.properties.find(p => ts.isJsxAttribute(p) && p.name.getText(source) === name);
    if (prop('label')?.initializer?.getText(source).includes("'שחזור רכישות'")) {
      restoreAction = prop('onPress').initializer.expression.getText(source);
    }
  }
  ts.forEachChild(node, visit);
}
visit(source);
assert.ok(restoreAction, 'Restore action present in the catalog');

async function feedback(result, currentUser = 'original') {
  const messages = [];
  const handler = new Function('setRestoreMessage', 'userId', 'isGuest', 'store', 'useUserStore', 'return (' + restoreAction + ')');
  const callback = handler(message => messages.push(message), 'original', false,
    { restore: async () => result }, { getState: () => ({ userId: currentUser }) });
  await callback();
  return messages;
}

test('cancelling the native restore sheet clears old feedback without displaying a restore error', async () => {
  assert.deepEqual(await feedback({ success: false, cancelled: true }), ['']);
});
test('the restore action reports success or failure only to the account that initiated it', async () => {
  assert.deepEqual(await feedback({ success: true }, 'other'), ['']);
  assert.deepEqual(await feedback({ success: false, error: 'החנות אינה זמינה' }), ['', 'החנות אינה זמינה']);
  assert.match((await feedback({ success: true }))[1], /בדיקת הרכישות הסתיימה/);
});
