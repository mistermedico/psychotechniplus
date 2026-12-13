'use strict';
// Exercises the app's actual shared decoder and the installed react-native-svg
// XML parser. Native host components are replaced with inert React tags; this
// verifies parser compatibility, not simulator pixels or native layout.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const React = require('react');
const repo = path.resolve(__dirname, '../..');
function compile(file, dependencies = {}) {
    const module = { exports: {} };
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText;
    const context = { module, exports: module.exports, console, require: name => {
        if (Object.hasOwn(dependencies, name)) return dependencies[name];
        throw Error(`Unexpected parser dependency: ${name}`);
    } };
    vm.runInNewContext(source, context, { filename: file });
    return module.exports;
}
const util = compile(path.join(repo, 'utils/visualMedia.ts'));
const tagsSource = fs.readFileSync(path.join(repo, 'node_modules/react-native-svg/src/xmlTags.ts'), 'utf8');
const tags = Object.fromEntries([...tagsSource.matchAll(/^\s+(\w+):\s+\w+,/gm)].map(m => [m[1], m[1]]));
assert(tags.svg && tags.polygon && tags.text);
const parser = compile(path.join(repo, 'node_modules/react-native-svg/src/xml.tsx'), {
    react: React,
    './xmlTags': { tags },
    './utils/fetchData': { fetchText: () => { throw Error('Network must never be used'); } },
});
function check(uri) {
    const xml = util.svgXmlFromUri(uri);
    assert(xml, 'Actual app decoder accepts the inline SVG');
    const size = util.svgIntrinsicSize(xml);
    assert(size && size.width > 0 && size.height > 0);
    const cleaned = util.normalizeSvgViewport(util.withoutEmbeddedSvgAccessibility(xml));
    const ast = parser.parse(cleaned);
    assert(ast && ast.tag === 'svg', 'Actual react-native-svg parser accepts the decoded document');
    for (const m of cleaned.matchAll(/<([a-zA-Z]\w*)\b/g)) assert(tags[m[1]], `Unknown native SVG tag ${m[1]}`);
    return size;
}
const rows = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const spatial = compile(path.join(repo, 'utils/spatialVisualAssets.ts'));
const title = compile(path.join(repo, 'utils/svgTitle.ts'));
const quality = compile(path.join(repo, 'utils/questionQuality.ts'), { './svgTitle': title });
for (const q of rows) {
    // Match rowToQuestion before its real readiness gate. In particular,
    // topic_spatial is normalized to shapes even if the database says otherwise.
    const prepared = spatial.ensureSpatialVisualAssets({
        id:q.id,topicId:'topic_spatial',targetIds:['target_psychometric'],
        questionType:q.options.every(o=>o.imageUrl)?'shapes':'multiple_choice',
        questionText:q.question_text,mediaUrl:q.media_url,mediaType:q.media_type,
        explanationImageUrl:q.explanation_image_url,options:q.options,
        correctAnswer:q.correct_answer,explanation:q.explanation,difficulty:q.difficulty,
    });
    assert.equal(prepared.questionType, 'shapes');
    assert.equal(quality.auditPsychotechnicQuestion(prepared).length, 0, `${q.id}: ${quality.auditPsychotechnicQuestion(prepared).join('; ')}`);
}
let assets = 0;
const sizes = new Set();
for (const q of rows) for (const uri of [q.media_url, q.explanation_image_url, ...q.options.map(o => o.imageUrl)].filter(Boolean)) {
    const size = check(uri);
    sizes.add(`${size.width}x${size.height}`);
    assets++;
}
const unicode = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><text x="50" y="50">צורה</text></svg>';
assert.equal(util.svgXmlFromUri('data:image/svg+xml;utf8,' + encodeURIComponent(unicode)), unicode);
check('data:image/svg+xml;utf8,' + encodeURIComponent(unicode));
assert.equal(util.svgXmlFromUri('data:image/svg+xml;utf8,%3Csvg%bad'), null);
assert.throws(() => parser.parse('<svg><rect></svg>'));
console.log(JSON.stringify({ questions: rows.length, assets, actualSpatialNormalizationAndReadiness: 'passed', nativeAndWebSharedDecoder: 'passed without Buffer/atob/TextDecoder globals', installedReactNativeSvgParser: 'passed', unicodeUtf8: 'passed', malformedInputsRejected: true, intrinsicSizes: [...sizes], limitation: 'Native host drawing and application layout require separate browser/simulator integration checks' }, null, 2));
