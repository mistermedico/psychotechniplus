'use strict';
const {writeBank}=require('./authoring.cjs');
const assert=require('node:assert/strict');
const items=[];
function add(family,skill,weight,prompt,choices,explanation){
  items.push({family,subskillId:'logic_'+skill,weight,question_text:prompt,choices,explanation});
}
function perm(xs){return xs.length ? xs.flatMap((x,i)=>perm(xs.filter((_,k)=>k!==i)).map(ys=>[x,...ys])):[[]];}
const names='אורי נועם רות יובל שחר אסף ענבר זיו ליאור מאיה גל תמר יעל טל נדב הדר אדם ניר סיון מעיין דני רוני ענבל איתמר'.split(' ');
const positions=perm([0,1,2,3]);
const tasks=[
  'צילום עריכה בימוי הפקה','תכנון מדידה שרטוט בנייה','שירה הלחנה נגינה ניצוח','קטיף מיון אריזה משלוח',
  'קבלה סריקה תיוק מסירה','ספירה שקילה סימון אחסון','תיעוד בדיקה ניקוי שימור','הכנה אפייה קישוט הגשה',
  'כתיבה הגהה עימוד הדפסה','ריאיון הקלטה תמלול תרגום','חרישה זריעה השקיה קציר','ציור פיסול רישום קרמיקה',
  'נגרות ריפוד צביעה ליטוש','חתירה שחייה ריצה קפיצה','שיבוץ הדרכה ליווי רישום','איתור איסוף ניתוח דיווח',
];
const times=['שמונה','תשע','עשר','אחת עשרה','שתים עשרה','אחת בצהריים','שתיים בצהריים','שלוש בצהריים'];
const keyOrder=(i,size)=>Array.from({length:size},(_,j)=>(j+i)%size);
for(let i=0;i<24;i++){
  const kind=Math.floor(i/8), v=i%8, people=Array.from({length:4},(_,j)=>names[(5*i+7*j)%names.length]);
  const jobs=kind?tasks[i-8].split(' '):[];
  const time=times.slice(i%5,i%5+4).map(t=>'בשעה '+t);
  const p=positions[(7*i+2)%24], f=positions[(5*i+9)%24];
  const schedule=kind===1?jobs:time;
  const solution=kind===1?f:p;
  let lines=[], pool=[], question, choices, result, proof, count=1;
  function clue(text,fn){pool.push([text,fn]);}
  if(kind===1){
    // The four assignment graphs differ by a permutation of which edges are removed.
    const left=keyOrder(v,4);
    people.forEach((name,j)=>{
      const possible=[j];
      for(let k=0;k<left.indexOf(j);k++)if(k===0||k===left.indexOf(j)-1||v%2)possible.push(left[k]);
      const values=possible.map(k=>solution[k]);
      clue(values.length===1?'המשימה של '+name+' היא '+schedule[values[0]]:
        'האפשרויות היחידות של '+name+' הן '+values.map(z=>schedule[z]).sort().join(' או '),x=>values.includes(x[j]));

    });
    const omitted=left[3];
    pool.splice(omitted,1);
    const ask=left[v%2?3:2];
    question=v%3?'מהי המשימה של '+people[ask]+'?':'מי אחראי למשימה ״'+schedule[solution[ask]]+'״?';
    choices=v%3?schedule:people;
    result=v%3?schedule[solution[ask]]:people[ask];
    proof=left.map((j,k)=>k===0?'מתחילים בשיבוץ הנתון של '+people[j]+' למשימה ״'+jobs[solution[j]]+'״':
      'ל'+people[j]+' נותרת רק המשימה ״'+jobs[solution[j]]+'״').join('. ')+'. כל משימה שכבר שובצה נפסלת אצל כל השאר.';
  } else {
    const nodes=kind===2?[...people,...jobs]:people;
    const values=kind===2?[...p,...f]:p;
    const subject=j=>j<4?'המועד של '+nodes[j]:'המועד של משימת '+nodes[j];
    const chronological=keyOrder(0,4).map(t=>p.indexOf(t));
    const byTime=t=>kind===2 && (t+v)%2===0?4+f.indexOf(t):chronological[t];
    const anchors=[0,1,2,3].map(byTime);
    if(kind===2) for(let idx=0;idx<4;idx++){
      const j=chronological[idx], k=f.indexOf(idx);
      if(idx!==v%4)clue('המשימה של '+people[j]+' היא '+jobs[k],x=>x[j]===x[4+k]);
    }
    const [w,x,y,z]=anchors;
    const fix=j=>clue(subject(j)+' נקבע '+time[values[j]],r=>r[j]===values[j]);
    const before=(j,k)=>clue(subject(j)+' קודם ל'+subject(k).slice(1),r=>r[j]<r[k]);
    const gap=(j,k)=>{const delta=values[k]-values[j];clue(subject(k)+' מאוחר ב'+['','שעה אחת','שעתיים','שלוש שעות'][delta]+' מ'+subject(j),r=>r[k]-r[j]===delta);};
    switch(v){
      case 0:before(w,x);before(x,y);before(y,z);break;
      case 1:fix(y);gap(w,x);before(w,z);break;
      case 2:gap(w,z);before(x,y);break;
      case 3:gap(x,z);gap(w,y);before(w,x);break;
      case 4:fix(x);before(w,x);before(y,z);break;
      case 5:gap(x,y);before(y,z);before(w,x);break;
      case 6:gap(w,y);before(x,y);before(y,z);break;
      case 7:gap(w,z);gap(w,x);break;
    }
    const t=[2,3,1,2,3,1,0,2][v];
    if(kind===2 && v%3===0){
      question='מי מבצע את המשימה שנקבעה '+time[t]+'?';
      choices=people;result=people[p.indexOf(t)];
    } else if(kind===2) {
      question='איזו משימה נקבעה '+time[t]+'?';choices=jobs;result=jobs[f.indexOf(t)];
    } else {
      question=v%2?'מתי נקבע המפגש של '+people[p.indexOf(t)]+'?':'למי נקבע מפגש '+time[t]+'?';
      choices=v%2?time:people;result=v%2?time[t]:people[p.indexOf(t)];
    }
    proof=['ארבעה מועדים שונים מסודרים בשרשרת אחת. מציבים את המוקדם ביותר בשעה הראשונה וממשיכים לפי הסדר.',
      'המועד השלישי תפוס. לזוג הרצוף נותרו רק שתי השעות הראשונות, ולכן השעה האחרונה נקבעת מיד.',
      'הפרש של שלוש שעות מחייב את שני הקצוות. מסדרים את שתי השעות האמצעיות לפי הקדימות הנתונה.',
      'שני זוגות בהפרש שעתיים תופסים את המקומות הראשון והשלישי ואת השני והרביעי. הקדימות קובעת איזה זוג מתחיל.',
      'השעה השנייה ידועה. יש רק שעה אחת לפניה, ואת שתי האחרונות משבצים לפי סדר הקדימות.',
      'לזוג הרצוף דרוש מקום אחד לפניו ומקום אחד אחריו, ולכן הוא תופס את שני המקומות האמצעיים.',
      'הזוג בהפרש שעתיים חייב להשאיר מקום אחרי המאוחר מביניהם. לכן הוא תופס את המקומות הראשון והשלישי.',
      'הפער הגדול מציב את שני המועדים בקצוות. שעה אחת אחרי המועד הראשון היא השעה השנייה, והשלישית נקבעת באלימינציה.'][v]+
      (kind===2?' משלימים את השיוך הרביעי לפי שלוש המשימות הידועות.':'')+' השיבוץ לפי הסדר הוא '+chronological.map((j,t)=>people[j]+(kind===2?' ('+jobs[f.indexOf(t)]+')':'')).join(', ')+'.';
  }
  if(kind===1 && v>=4){
    // Leave two admissible matchings. Ask about the unresolved pair or a distinguishing clue.
    pool=pool.slice();
    const [m,n,r,s]=keyOrder(v,4);
    pool=[['המשימה של '+people[m]+' היא '+jobs[f[m]],x=>x[m]===f[m]],
      ['ל'+people[n]+' הוצעו רק '+jobs[f[m]]+' או '+jobs[f[n]],x=>[f[m],f[n]].includes(x[n])]];
    count=2;
    const claim=(j,k)=>'המשימה של '+people[j]+' היא '+jobs[f[k]];
    if(v%2===0){
      question='איזה שיבוץ אפשרי אך אינו הכרחי?';
      choices=[claim(r,r),claim(m,m),claim(s,n),claim(n,m)];
    }else{
      question='איזה פרט נוסף, אם יתברר כנכון, יאפשר לקבוע את כל השיבוצים?';
      choices=[claim(s,s),claim(n,n),claim(m,m),'המשימה של '+people[r]+' אינה '+jobs[f[m]]];
    }
    result=choices[0];
    proof='ל'+people[m]+' כבר הוקצתה המשימה ״'+jobs[f[m]]+'״, ולכן ל'+people[n]+' נותרה ״'+jobs[f[n]]+'״. '+people[r]+' ו'+people[s]+' יכולים לחלק ביניהם את המשימות ״'+jobs[f[r]]+'״ ו״'+jobs[f[s]]+'״ בשני אופנים. '+(v%2?'שיוך של אחת המשימות לאחד מהם קובע גם את השנייה. יתר הפרטים כבר נובעים מהנתונים.':'לכן השיבוץ ״'+result+'״ מתקיים בדיוק באחד משני הפתרונות.');
  }
  const solutions=(kind===2?positions.flatMap(a=>positions.map(b=>[...a,...b])):positions).filter(s=>pool.every(([,test])=>test(s)));
  assert.equal(solutions.length,count,String(i));
  assert.ok(solutions.some(row=>row.join()===(kind===2?[...p,...f]:solution).join()));
  lines=pool.map(([text])=>text);
  const header=people.join(', ')+'. '+(kind!==1?'לכל אחד מארבעת המשתתפים נקבע מועד שונה. המועדים הם '+time.join(', ')+'. ':'')+
    (kind?'כל משתתף אחראי למשימה אחת שונה מתוך הרשימה '+jobs.join(', ')+'. ':'');
  add(['people_time','people_job','triple_assignment'][kind],'ordering_assignment',kind===2?9:4+v%4,
    'המשתתפים הם '+header+lines.reverse().join('. ')+'. '+question,[result,...choices.filter(q=>q!==result)],proof);

}
require('./logic-rules.cjs')(add);
require('./logic-argument.cjs')(add);
require('./logic-codes.cjs')(add);
for(let i=0;i<12;i++){
  const family=Math.floor(i/4), variant=i%4;
  const team=Array.from({length:6},(_,k)=>names[(7*k+5*i)%names.length]);
  const [a,b,c,d,e,f]=team;
  const direction=variant%2?'נגד כיוון השעון':'בכיוון השעון';
  const steps=['','מקום אחד','שני מקומות','שלושה מקומות','ארבעה מקומות','חמישה מקומות'];
  const links=[[[0,3],[1,4],[2,5],[0,1],[3,5]],[[0,2],[2,4],[1,4],[5,1],[0,3]],[[2,5],[0,4],[1,3],[0,2],[4,1]],[[0,1],[1,3],[3,4],[2,4],[2,5]]][variant];
  if(family===1 && variant<3)links.splice([0,4,0][variant],1);
  const valid=perm([1,2,3,4,5]).map(r=>[0,...r]).filter(row=>links.every(([x,y])=>(row.indexOf(y)-row.indexOf(x)+6)%6===(y-x+6)%6));
  assert.deepEqual(valid,[[0,1,2,3,4,5]]);
  const clues=links.map(([x,y])=>{
    const k=(y-x+6)%6;
    return k===3?team[y]+' מול '+team[x]:team[y]+' במרחק '+steps[k]+' מ'+team[x]+' '+direction;
  });
  const changed=[...team], u=[1,0,4,5][variant],v=[3,4,2,1][variant];
  if(family===2)[changed[u],changed[v]]=[changed[v],changed[u]];
  const anchor=family===2?(u+5)%6:(family===0?[2,3,2,4]:[0,3,2,4])[variant], offset=family===1?3:1;
  const target=changed[(anchor+offset)%6];
  const after=family===2?' כעת '+team[u]+' ו'+team[v]+' מחליפים ביניהם מקומות וכל השאר נשארים במקומם.':'';
  const request=family===1?'מי יושב מול '+changed[anchor]+'?':'מי יושב מיד אחרי '+changed[anchor]+' '+direction+'?';
  add(['adjacent','opposite','swap'][family],'ordering_circular',6+family+variant/2,
    'שישה משתתפים יושבים סביב שולחן עגול במרווחים שווים, ופניהם '+(i%2?'החוצה':'למרכז')+'. '+clues.join('. ')+'.'+after+' '+request,
    [target,...team.filter(q=>q!==target&&q!==changed[anchor]).slice(0,3)],
    'מקבעים את המקום של '+a+' כדי למנוע סיבובים שקולים. מציבים את המשתתפים במרחקים הנתונים ומקבלים '+direction+' את הסדר הבא — '+team.join(', ')+'. '+
    (family===2?'לאחר ההחלפה הסדר הוא '+changed.join(', ')+'. ':'')+'סופרים '+steps[offset]+' מ'+changed[anchor]+' באותו כיוון ומגיעים ל'+target+'.');
}
writeBank('logic',items,[12,50,38],30);
