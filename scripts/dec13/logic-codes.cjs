'use strict';
const assert=require('node:assert/strict');
module.exports=add=>{
  const code=(family,weight,prompt,answers,explanation)=>add(family,'instructions_codes',weight,prompt,answers,explanation);
  const transforms=[
    ['כפל בשתיים והוספת שלוש',x=>2*x+3],['הוספת שלוש וכפל בשתיים',x=>2*(x+3)],
    ['העלאה בריבוע וחיסור אחת',x=>x*x-1],['כפל בשלוש וחיסור שתיים',x=>3*x-2]];
  for(const [i,[rule,fn]] of transforms.entries()){
    const raw=[[3,6],[2,5],[4,7],[5,8]][i],values=raw.map(fn);
    const trials=raw.map((x,k)=>'בקלט '+x+' התקבל '+values[k]).join(', ');
    const survivors=transforms.filter(([,g])=>raw.every((x,k)=>g(x)===values[k]));
    assert.equal(survivors.length,1);
    const foil=transforms[(i+1)%4],index=raw.findIndex((x,k)=>foil[1](x)!==values[k]);
    code('decode',5+i,'מכונת קידוד מפעילה אחת מארבע הפעולות המוצעות. '+trials+'. איזו פעולה מתאימה לשתי הדוגמאות?',
      [rule,...transforms.map(x=>x[0]).filter(r=>r!==rule)],
      'מציבים את שני הקלטים לפי הסדר. הפעולה ״'+rule+'״ נותנת '+values.join(' ואז ')+'. למשל, ״'+foil[0]+'״ נותנת בקלט '+raw[index]+' את הערך '+foil[1](raw[index])+' ולכן נפסלת.');
  }
  const flow=[['להוסיף 4',x=>x+4],['לכפול ב־3',x=>3*x],['לחסר 6',x=>x-6],['לחלק ב־2',x=>x/2]];
  const labels=['השלב הראשון','השלב השני','השלב השלישי','השלב הרביעי'];
  for(let i=0;i<4;i++){
    const input=6+i*4,steps=flow.slice(i).concat(flow.slice(0,i));
    const fault=[2,0,3,1][i], trace=[input];let expected;
    steps.forEach(([,fn],k)=>{const x=fn(trace.at(-1));if(k===fault)expected=x;trace.push(x+(k===fault?2:0));});
    assert.deepEqual(steps.flatMap(([,fn],k)=>fn(trace[k])!==trace[k+1]?[k]:[]),[fault]);
    code('flow_error',6+i,'בתרשים הזרימה מבצעים לפי הסדר את הפעולות הבאות — '+steps.map(x=>x[0]).join(', ')+'. הקלט הוא '+input+'. התוצאות שנרשמו אחרי כל שלב הן, לפי הסדר, '+trace.slice(1).join(', ')+'. באיזה שלב בוצעה הפעולה השגויה?',
      [labels[fault],...labels.filter((_,k)=>k!==fault)],
      'בודקים כל מעבר מול הערך שנרשם לפניו. בכניסה לשלב '+(fault+1)+' התקבל '+trace[fault]+'. צריך '+steps[fault][0]+' ולקבל '+expected+', אך נרשם '+trace[fault+1]+'. יתר המעברים תקינים ביחס לקלט שקיבלו.');
  }
  const compare=[
    ['מוסיפים 3','מחברים את הערך המוחלט של הקלט ל־3',x=>x+3,x=>Math.abs(x)+3,[-2,0,2,6]],
    ['משאירים את ספרת היחידות','מחזירים את המספר כולו',x=>x%10,x=>x,[18,1,5,9]],
    ['מעגלים כלפי מטה לחצי הקלט השלם הקרוב','מעגלים כלפי מעלה לחצי הקלט השלם הקרוב',x=>Math.floor(x/2),x=>Math.ceil(x/2),[13,2,8,14]],
    ['מחשבים את ריבוע הקלט','מכפילים את הקלט בערכו המוחלט',x=>x*x,x=>x*Math.abs(x),[-3,0,1,4]]];
  compare[2][0]='מחלקים בשתיים ומעגלים כלפי מטה למספר שלם';
  compare[2][1]='מחלקים בשתיים ומעגלים כלפי מעלה למספר שלם';
  for(const [i,[a,b,f,g,choices]] of compare.entries()){
    const [x,...rest]=choices;
    assert.deepEqual(choices.filter(y=>f(y)!==g(y)),[x]);
    const fmt=z=>z<0?'מינוס '+Math.abs(z):String(z);
    code('distinguish',7+i,'לפי כלל א '+a+'. לפי כלל ב '+b+'. איזה קלט יחיד מתוך האפשרויות יפיק פלטים שונים ויכריע בין הכללים?',choices.map(fmt),
      'בוחנים את הקלט '+fmt(x)+'. לפי הכלל הראשון מקבלים '+fmt(f(x))+' ולפי השני '+fmt(g(x))+'. לעומת זאת, בקלטים '+rest.join(', ')+' מתקבלים לפי שני הכללים אותם פלטים בהתאמה — '+rest.map(f).join(', ')+'.');
  }
};
