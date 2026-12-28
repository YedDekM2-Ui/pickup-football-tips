const vm2=require('vm'), fs2=require('fs'), V={};
for(const file of ['star-calc','star-app','star-table','star-v2'])vm2.runInNewContext(fs2.readFileSync(__dirname+'/../web/js/'+file+'.js','utf8'),V);
test('V2 two earlier draws keep zero and exclude target',()=>eq(V.v2History({'2027-01-01':['9'],'2026-12-22':['0','1'],'2026-12-23':['2'],'2026-12-20':['3']},'2027-01-01').map(x=>x.value),['2','01']));
test('V2 sign degrees include zero and exclude 30',()=>eq(['','0','29.99','30','-1','abc'].map(V.v2Degree),[null,0,29.99,null,null,null]));
test('V2 rank by total across positions',()=>{const a=V.v2Rank([{rank:[{d:'0',s:1},{d:'2',s:3}]},{rank:[{d:'0',s:4}]}]);eq(a[0],{d:'0',s:5,score:100});eq(a.length,10)});
test('V2 repeated digit creates a loop and zero degrees moves a star',()=>{
 const chart={rasi:[['0'],['1'],[],[],[],[],[],[],[],[],[],[]]};
 const m={chart,loc:V.scLoc_(chart),pr:{dayStar:'2'},history:[],pick:'00'};
 const plain=V.v2Wheel(m,{});
 ok(plain.includes('data-layer="4"'));ok(plain!==V.v2Wheel(m,{0:['0','']}));
 ok(!plain.includes('NaN'));
});

test('Degree table ignores ordinary screenshots, keeps empty unknowns',()=>{
 const pixels=new Uint8ClampedArray(591*1000*4);
 eq(V.v2Table(pixels,1000),null);
 eq(V.v2Match([],{}),null);
});
test('Four shortcuts are named and route to unique sections',()=>{
 const icons=V.v2Tools();
 eq((icons.match(/data-panel=/g)||[]).length,4);
 eq((icons.match(/<svg/g)||[]).length,4);
});
