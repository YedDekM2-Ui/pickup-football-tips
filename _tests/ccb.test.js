'use strict';
const {loadGas}=require('./gasEnv');
const fixture='8707 0875 4196 5640 2909 3838 9223 3215 5683 0354 2972 1737 0705 4103 7823 1801 0179 5791 3947 8727 5341 9441 0071 0900 9836 2193 3546 7038 8098 4079'.split(' ').reverse().map(four=>({four}));
function env(){
 const g=loadGas(['Config','LotCal','LotDue','LotCore','Tg','CCBCore','CCBProbability','CCBTelegram'].map(n=>'gas/'+n+'.gs'));
 const raw={thai:[[],['2026-11-16','x','3821','01','003821'],['2026-12-01','x','9007','01','009007'],['2026-12-17','x','5203','01','']],
 lao:[[],['2026-12-16','x','0123','123'],['2026-12-17','x','0012','012'],['2026-12-18','x','9007','007']]};
 Object.assign(g,{raw,THAI_LOT:{SHEET:'thai'},LAO:{SHEET:'lao'},stCharts_:()=>[],tgChat_:()=>'1',tgMark_:()=>{}, sent:[],tgApi_:(m,p)=>{if(m==='sendMessage')g.sent.push(p);return {ok:true};},lotTodayISO_:()=>'2026-12-20',ccbClosed_:()=>false,ccbHash_:s=>require('crypto').createHash('sha256').update(s).digest('hex'),tgSend_:(id,text)=>g.sent.push({text})});
 g.sheetIfExists_=g.sheetEnsure_=k=>({getDataRange:()=>({getValues:()=>raw[k]})});
 g.__props.CCB_1_THAI_N=g.__props.CCB_1_LAO_N='3';
 g.ask=(text,id=1)=>g.tgHandle_({message:{chat:{id:1},from:{id},text}});
 g.click=(data,id=1)=>g.tgHandle_({callback_query:{id:'x',data,from:{id},message:{chat:{id:1}}}});
 return g;
}
test('CCB reference ranking, groups, ties and limits',()=>{
 const g=env(),p=g.ccbFeatures(),r=g.ccbRank_(fixture,false);
 eq(p.length,10000);eq(new Set(p.map(f=>f.key)).size,715);
 eq(r.top.slice(0,3).map(x=>[x.four,x.score.toFixed(2)]),[['0875','71.69'],['4079','71.22'],['7823','68.89']]);
 eq(new Set(r.top.map(x=>x.four.slice(-2))).size,10);
 eq(new Set(r.top.map(x=>p[+x.four].key)).size,10);
 const m=g.ccbModel_(fixture);ok(p.every(x=>m.score(x)>=0&&m.score(x)<=90));
 eq(g.ccbRank_(fixture,false),r);
 throws(()=>g.ccbRank_(fixture.slice(1),false),/window/);
});
test('CCB shared source, zeros, revisions, duplicates and missing first prize',()=>{
 const g=env();
 for(const k of ['lao','thai']){
   const compare=()=>eq(g.ccbRows_(k).rows.map(x=>[x.d,x.four]),g.lotResultRows_(k).map(x=>[x[0],x[2]]));
   compare();
   g.raw[k].push(['2027-01-02','x','9007','007']);compare();
   g.raw[k].push(['2027-01-02','x','9008','008']);compare();
 }
 eq(g.ccbRows_('thai').rows.slice(0,2).map(x=>[x.six,x.four,x.four.slice(-3),x.four.slice(-2)]),[['003821','3821','821','21'],['009007','9007','007','07']]);
 eq(g.ccbDay_('2569-12-17'),'2026-12-17');
 g.raw.thai[1][4]='000000';eq(g.ccbRows_('thai').bad,['2026-11-16']);
});
test('CCB owner, aliases, old buttons, market binding, home and no duplicate snapshot',()=>{
 const g=env();
 g.ask('/laob');ok(g.sent[0].text.includes('เลขคัด B · 3 ชุด'));
 const buttons=g.sent[0].reply_markup.inline_keyboard;
 const next=buttons[0][0].callback_data;
 g.click(next,2);eq(g.sent.length,1);
 g.ask('หวย ไทย b งวดหน้า 6 ตัว');ok(g.sent.at(-1).text.includes('ขาด 2 หลักหน้า'));
 g.click(next);g.click(next);ok(g.sent.at(-1).text.includes('หวยลาวB · 21/12/2569'));
 eq(Object.keys(g.__props).filter(x=>x.startsWith('CCB:')).length,2);
 g.click(buttons[3][1].callback_data);eq(g.sent.at(-1).text,g.TG_MENU_);
 eq(g.ccbRoute_('1','1','หวยไทย',null),false);
 g.ask('หวยลาวB ย้อนหลัง 50 งวด');ok(g.sent.at(-1).text.includes('ขาด 47'));
 g.ask('หวยไทยB ทำไมเลือกเลขนี้ 123456');ok(g.sent.at(-1).text.includes('3456'));
 g.ask('/thaib');ok(g.sent.at(-1).text.includes('หวยไทยB'));
});
test('CCB cache isolated after same-length edits, never overwrite first set',()=>{
 const g=env(),ask=()=>{g.ask('/laob งวดหน้า');g.ask('/thaib งวดหน้า');};
 ask();const before=JSON.stringify(g.__props);
 const count=()=>Object.keys(g.__cache).filter(k=>k.startsWith('rank:')).length;
 eq(count(),2);g.raw.lao[1][2]='0999';ask();eq(count(),3);
 g.raw.thai[1][2]='1111';g.raw.thai[1][4]='001111';ask();eq(count(),4);
 eq(JSON.stringify(g.__props),before);
});
test('CCB walk forward uses strict past, stale and closed draws blocked',()=>{
 const g=env(),seen=[];
 g.ccbRank_=r=>{seen.push(r.map(x=>x.four));return {top:r};};
 g.ccbWalk_(fixture.slice(0,5),3,false);
 eq(seen,[[ '4079','8098','7038'],['8098','7038','3546']]);
 g.raw.lao.pop();g.ask('/laob งวดหน้า');ok(g.sent.at(-1).text.includes('พักคัด'));
 g.ccbClosed_=()=>true;g.ask('/thaib งวดหน้า');ok(g.sent.at(-1).text.includes('ปิดคัด'));
 eq(seen.length,2);
});

test('Both B menus immediately show compressed picks, no-draw day and fixed buttons',()=>{
 const g=env();
 for(const [cmd,n,date] of [['หวยไทยB',6,'02/01/2570'],['หวยลาวB',3,'21/12/2569']]){
   g.ask(cmd);
   const m=g.sent.at(-1);
   ok(m.text.includes(date)&&m.text.includes('เลขคัด B · '+n+' ชุด'),m.text);
   const keys=m.reply_markup.inline_keyboard;
   g.click(keys[0][1].callback_data);
   const two=g.sent.at(-1).text;
   ok(two.includes(date)&&two.includes('เลขคัด B · 2 ชุด'));
   eq(two.split('ท้าย 3  ')[0].split('/90').length,3);
   g.ask(cmd+' วันนี้');ok(g.sent.at(-1).text.includes('ไม่มีงวด'));
   g.click(g.sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data);
   ok(g.sent.at(-1).text.includes(date));
 }
});

test('CCB rejects partial first prize text and keeps confirmed numeric leading zeros',()=>{
 const g=env();
 g.raw.thai[1][4]='3821';
 eq(g.ccbRows_('thai').bad,['2026-11-16']);
 g.raw.thai[1][4]=3821;
 eq(g.ccbRows_('thai').rows[0].six,'003821');
});
