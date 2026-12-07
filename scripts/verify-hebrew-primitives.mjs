import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const require=createRequire(import.meta.url), ts=require('typescript'), React=require('react');
const root=fileURLToPath(new URL('../',import.meta.url));
const flatten=value=>Object.assign({},...[value].flat(Infinity).filter(Boolean));
function primitives(platform='ios', isRTL=false) {
 const cache=new Map();
 const native={Text:'NativeText',TextInput:'NativeTextInput',Platform:{OS:platform},I18nManager:{isRTL},StyleSheet:{flatten}};
 function load(file){
  if(cache.has(file))return cache.get(file);
  const mod={exports:{}};
  const code=ts.transpileModule(readFileSync(join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',code)(id=>id==='react'?React:id==='react-native'?native:load('utils/textDirection.ts'),mod,mod.exports);
  cache.set(file,mod.exports);return mod.exports;
 }
 return load('components/HebrewText.tsx');
}
const plain=value=>Array.isArray(value)?value.map(plain).join(''):value==null?'':String(value);
test('Hebrew prose has explicit native RTL/right on first LTR launch and an already-RTL device',()=>{
 for(const isRTL of [false,true]){
  const {Text}=primitives('ios',isRTL);
  const output=Text.render({children:'שלום, מה נתרגל היום?',style:{color:'red',fontSize:19,textAlign:'left'}},null);
  assert.deepEqual(flatten(output.props.style),{color:'red',fontSize:19,textAlign:'right',writingDirection:'rtl',direction:'ltr'});
  assert.equal(output.props.dir,undefined);
 }
});
test('Latin-first mixed Hebrew is RTL and inline formulas retain logical ordering',()=>{
 const {Text}=primitives();
 const output=Text.render({children:'IQ אימון: 2 + 3 = 5, נכון?'},null);
 assert.equal(flatten(output.props.style).writingDirection,'rtl');
 assert.match(plain(output.props.children),/\u2066IQ\u2069/);
 assert.match(plain(output.props.children),/\u20662 \+ 3 = 5\u2069/);
});
test('standalone equations, symbol sequences and English are not reversed or mutated',()=>{
 const {Text}=primitives();
 for(const value of ['2 + 3 = 5','2, 4, 8, ?','○ △ □','Choose the correct answer']){
  const output=Text.render({children:value},null);
  assert.equal(flatten(output.props.style).writingDirection,'ltr');
  assert.equal(plain(output.props.children),value);
 }
});
test('adjacent React interpolations form one bidi run for fractions and arithmetic',()=>{
 const {Text}=primitives();
 for(const children of [['קושי ',5,'/10'],['ניקוד ',12,' / ',18],['התוצאה: ',2,' + ',3,' = ',5]]){
  const output=Text.render({children},null);
  const rendered=plain(output.props.children);
  assert.equal((rendered.match(/\u2066/g)||[]).length,1,rendered);
  assert.equal(rendered.replace(/[\u2066-\u2069]/g,''),children.join(''));
 }
 assert.equal(plain(Text.render({children:['קושי ',5,'/10']},null).props.children),'קושי \u20665/10\u2069');
});
test('nested emphasis preserves its element, accessibility, press handler and forwarded native ref',()=>{
 const {Text}=primitives();
 const nested=React.createElement(Text,{style:{fontWeight:'bold'}},'חשוב');
 const onPress=()=>{},ref=React.createRef();
 const output=Text.render({children:['זה ',nested,' מאוד'],onPress,accessibilityRole:'button',allowFontScaling:true},ref);
 assert.equal(output.ref,ref);assert.equal(output.props.onPress,onPress);assert.equal(output.props.allowFontScaling,true);
 assert.equal(output.props.accessibilityRole,'button');assert.equal(flatten(output.props.style).writingDirection,'rtl');
 assert.equal(output.props.children[1].type,Text);
});
test('centered buttons and counters retain intentional alignment with correct paragraph direction',()=>{
 const {Text}=primitives();
 for(const [children,direction] of [['המשך','rtl'],['12:34','ltr']]){
  const output=Text.render({children,style:[{textAlign:'left'},{textAlign:'center'}]},null);
  assert.deepEqual(flatten(output.props.style),{textAlign:'center',writingDirection:direction,direction:'ltr'});
 }
});
test('numeric, password and contact inputs stay LTR even with Hebrew placeholders',()=>{
 for(const platform of ['ios','web']){
  const {TextInput}=primitives(platform);
  for(const semantic of [{keyboardType:'numeric'},{keyboardType:'email-address'},{inputMode:'tel'},{secureTextEntry:true},{textContentType:'oneTimeCode'}]){
   const onChangeText=()=>{},ref=React.createRef();
   const output=TextInput.render({...semantic,placeholder:'התשובה שלך',value:'123',style:{textAlign:'right'},onChangeText},ref);
   assert.equal(flatten(output.props.style).writingDirection,'ltr');assert.equal(flatten(output.props.style).textAlign,'left');
   assert.equal(output.props.value,'123');assert.equal(output.props.onChangeText,onChangeText);assert.equal(output.ref,ref);
   assert.equal(output.props.dir,platform==='web'?'ltr':undefined);
   assert.equal(flatten(output.props.style).direction,platform==='web'?undefined:'ltr');
  }
 }
});
test('Hebrew input and Latin search input use their own reading edge without editing input values',()=>{
 const {TextInput}=primitives('web');
 for(const [value,dir,align] of [['שלום','rtl','right'],['hello','ltr','left']]){
  const output=TextInput.render({value,multiline:true},null);
  assert.equal(flatten(output.props.style).writingDirection,dir);assert.equal(flatten(output.props.style).textAlign,align);
  assert.equal(output.props.dir,dir);assert.equal(output.props.value,value);assert.equal(output.props.multiline,true);
 }
 const empty=TextInput.render({placeholder:'השם שלך'},null);
 assert.equal(flatten(empty.props.style).writingDirection,'rtl');
});
test('native Text/TextInput imports are centralized across every app screen and component',()=>{
 const offenders=[];
 for(const folder of ['app','components']) for(const file of readdirSync(join(root,folder),{recursive:true}).filter(x=>x.endsWith('.tsx'))){
  if(file==='HebrewText.tsx')continue;
  const source=ts.createSourceFile(file,readFileSync(join(root,folder,file),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  for(const node of source.statements){
   if(!ts.isImportDeclaration(node)||node.moduleSpecifier.text!=='react-native')continue;
   const names=node.importClause?.namedBindings;
   if(names&&ts.isNamedImports(names)&&names.elements.some(e=>['Text','TextInput'].includes((e.propertyName||e.name).text)))offenders.push(folder+'/'+file);
  }
 }
 assert.deepEqual(offenders,[]);
});
test('actual native initialization block tolerates RNWeb without swapLeftAndRightInRTL',()=>{
 const source=readFileSync(join(root,'app/_layout.tsx'),'utf8');
 const parsed=ts.createSourceFile('root.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const blocks=parsed.statements.filter(node=>ts.isIfStatement(node)&&node.getText(parsed).includes('I18nManager.swapLeftAndRightInRTL'));
 assert.equal(blocks.length,1);
 const run=new Function('Platform','I18nManager',blocks[0].getText(parsed));
 // Match RNWeb's smaller I18nManager API: there is deliberately no swap method.
 const webCalls=[];
 run({OS:'web'},{allowRTL:x=>webCalls.push(x),forceRTL:x=>webCalls.push(x)});
 assert.deepEqual(webCalls,[]);
 const nativeCalls=[];
 run({OS:'ios'},Object.fromEntries(['allowRTL','forceRTL','swapLeftAndRightInRTL'].map(name=>[name,value=>nativeCalls.push([name,value])])));
 assert.deepEqual(nativeCalls,[['allowRTL',false],['forceRTL',false],['swapLeftAndRightInRTL',false]]);
});
test('native launch no longer relies on a persisted forceRTL(true) and the navigation canvas is deterministic',()=>{
 const source=readFileSync(join(root,'app/_layout.tsx'),'utf8');
 assert.doesNotMatch(source,/forceRTL\(true\)/);
 assert.match(source,/swapLeftAndRightInRTL\(false\)/);
 assert.match(source,/contentStyle:\s*\{\s*direction:\s*'ltr'/);
 const tabs=readFileSync(join(root,'app/(tabs)/_layout.tsx'),'utf8');
 assert.match(tabs,/tabBarStyle:\s*\{\s*direction:\s*'rtl'/);
});
