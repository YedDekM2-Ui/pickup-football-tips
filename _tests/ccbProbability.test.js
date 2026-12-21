const {loadGas:loadCC}=require('./gasEnv');
test('CC probability normalization including 0000, doubles and permutations',()=>{
 const g=loadCC(['gas/CCBProbability.gs']);
 const f=g.ccbDistributions_(['0000','0012','1133','0123','1112'].map(four=>({four})));
 const sums=[0,0,0,0];
 for(let i=0;i<10000;i++) f(String(i).padStart(4,'0')).forEach((x,j)=>sums[j]+=x);
 ok(sums.every(s=>Math.abs(s-10000)<1e-6));
 eq(f('1200')[2],f('0012')[2]);ok(f('0000')[2]>f('0012')[2]);
});
test('CC held-out results cannot change validation choice',()=>{
 const g=loadCC(['gas/CCBProbability.gs']);
 const r=Array.from({length:120},()=>({four:'0000'}));
 const a=g.ccbEvidence_(r,30);ok(a.model>=0);eq(a.tested,30);
 for(let i=a.split;i<r.length;i++)r[i]={four:String(1000+i)};
 const b=g.ccbEvidence_(r,30);eq(b.validation,a.validation);eq(b.name,a.name);
 eq(g.ccbEvidence_(r.slice(0,40),30).model,-1);
 eq(g.ccbOddsText_(r.slice(0,40),30,r.slice(0,3)).includes('0.01%'),true);
});