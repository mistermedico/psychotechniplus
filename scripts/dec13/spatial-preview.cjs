'use strict';
const fs = require('node:fs');
const path = require('node:path');
const input = process.argv[2];
const out = process.argv[3];
if (!input || !out) throw Error('Usage: node spatial-preview.cjs input.json output-directory');
const rows = JSON.parse(fs.readFileSync(input, 'utf8'));
const esc = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
fs.mkdirSync(out, { recursive: true });
const style = `<style>*{box-sizing:border-box}body{margin:0;background:#0f172a;color:#e2e8f0;font:18px/1.65 Arial,sans-serif;direction:rtl}main{max-width:800px;margin:auto;padding:16px}h1{font-size:22px}h2{font-size:20px}p,h1,h2{text-align:right;overflow-wrap:anywhere}img{display:block;width:100%;height:auto;border-radius:12px}a{color:#93c5fd}article{margin:20px 0;padding:16px;background:#172135;border:1px solid #475569;border-radius:16px}.meta{font-size:13px;color:#cbd5e1;direction:ltr;text-align:right}.options{display:grid;grid-template-columns:1fr 1fr;gap:10px}.option{padding:10px;border:1px solid #64748b;border-radius:12px}.correct{border:2px solid #34d399}.solution{margin-top:18px;border-top:1px solid #64748b;padding-top:12px}.contact{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;direction:ltr}.contact article{margin:0}.contact img{height:270px;object-fit:contain}.contact .meta{font-size:16px;text-align:left}.contact p{font-size:14px;direction:rtl}.contact main{max-width:1500px}@media(max-width:360px){main{padding:10px}.option{padding:5px}.options{gap:6px}article{padding:10px}}</style>`;
const page = (title, body) => `<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${style}<main>${body}</main></html>`;
function card(q) {
    return `<article id="${q.id}"><div class="meta">${q.id} · ${q.family} · ${q.difficulty} · ${q.access_level}</div><h2>${esc(q.question_text)}</h2><img alt="תרשים השאלה" src="${q.media_url}"><div class="options">${q.options.map(o => `<div class="option ${o.isCorrect ? 'correct' : ''}"><p>${esc(o.id)} · ${esc(o.text)}</p>${o.imageUrl ? `<img alt="איור תשובה" src="${o.imageUrl}">` : ''}</div>`).join('')}</div><div class="solution"><p>${esc(q.explanation)}</p><img alt="שלבי פתרון" src="${q.explanation_image_url}"></div></article>`;
}
const families = [...new Set(rows.map(q => q.family))];
fs.writeFileSync(path.join(out, 'index.html'), page('ביקורת 200 שאלות מרחביות', `<h1>ביקורת מקומית — 200 שאלות מרחביות</h1><p>תצוגת ביקורת בלבד; התשובה הנכונה מסומנת בירוק. מקור השאלות: spatial.json.</p><ul>${families.map(f => `<li><a href="${f}.html">${f} · ${rows.filter(q => q.family === f).length}</a></li>`).join('')}</ul>`));
for (const family of families) fs.writeFileSync(path.join(out, family + '.html'), page(family, `<a href="index.html">כל המשפחות</a>${rows.filter(q => q.family === family).map(card).join('')}`));
for (const q of rows) fs.writeFileSync(path.join(out, q.id + '.html'), page(q.id, card(q)));
for (let j = 0; j < rows.length; j += 20) {
    const chunk = rows.slice(j, j + 20);
    fs.writeFileSync(path.join(out, `contact-${String(j / 20 + 1).padStart(2, '0')}.html`), page('תרשימי שאלות ופתרונות', `<div class="contact">${chunk.map(q => `<article><div class="meta">${q.id}</div><p>${esc(q.family)}</p><img alt="שאלה" src="${q.media_url}"><img alt="פתרון" src="${q.explanation_image_url}"><a href="${q.id}.html">שאלה מלאה</a></article>`).join('')}</div>`).replace('max-width:800px', 'max-width:1500px'));
}
const numericOrNamed = rows.filter(q=>['hidden_cubes','opposite_faces','cube_roll','required_station','reflected_ray','rotation_or_reflection'].includes(q.family));
for (let j=0;j<numericOrNamed.length;j+=9) {
    const body=numericOrNamed.slice(j,j+9).map(q=>`<article><div class="meta">${q.id} · ${q.family} · answer ${q.correct_answer}</div><div class="options" style="grid-template-columns:repeat(4,1fr)">${q.options.map(o=>`<div class="option ${o.isCorrect?'correct':''}"><p>${esc(o.id)} · ${esc(o.text)}</p><img alt="איור תשובה" style="height:170px;object-fit:contain" src="${o.imageUrl}"></div>`).join('')}</div></article>`).join('');
    fs.writeFileSync(path.join(out,`answer-contact-${String(j/9+1).padStart(2,'0')}.html`),page('חלופות מצוירות — ביקורת',body).replace('max-width:800px','max-width:1400px'));
}
console.log(JSON.stringify({ directory: path.resolve(out), individualPages: rows.length, familyPages: families.length, contactSheets: 10, answerContactSheets:6 }));
