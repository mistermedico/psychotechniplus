import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript');
const root=fileURLToPath(new URL('../../',import.meta.url)),cache=new Map();
// Execute the same local data modules Metro resolves, without Node-specific
// .ts extensions in production imports or generating files in the checkout.
export function loadLocalTs(file){
 const path=resolve(root,file);if(cache.has(path))return cache.get(path).exports;
 const module={exports:{}};cache.set(path,module);
 const source=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 new Function('require','module','exports',source)(name=>{
  if(!name.startsWith('.'))throw new Error('Unexpected external dependency in data test: '+name);
  const base=resolve(dirname(path),name),target=[base,base+'.ts',base+'.tsx'].find(p=>existsSync(p));
  if(!target)throw new Error('Missing data dependency '+name);return loadLocalTs(target);
 },module,module.exports);
 return module.exports;
}
