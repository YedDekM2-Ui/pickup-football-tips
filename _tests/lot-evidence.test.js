const {loadGas}=require('./gasEnv')
const g=loadGas(['gas/LotCore.gs','gas/LotPredict.gs','gas/LotCal.gs','gas/LotBase.gs','gas/CCBCore.gs'])
function row(k,nums,result,time){
 const x=['2026-12-17','',k,nums,'','','','','',result,'','1']
 x[16]=time;return x
}
function stats(k,...rows){
 g.sheetIfExists_=()=>({getDataRange:()=>({getValues:()=>[[],...rows]})})
 return g.lotStats_(k)
}
test('Thai exact only counts lower pair including leading zeros',()=>{
 const s=stats('thai',row('thai','03,10','5203/01','2026-12-17 12:00'))
 eq([s.exact.n,s.exact.hits,s.exact.k],[1,0,2])
})
test('Lao duplicate picks cost only one chance',()=>{
 const s=stats('lao',row('lao','03,03','5203','2026-12-17 20:29'))
 eq([s.exact.n,s.exact.hits,s.exact.k],[1,1,1])
})
test('Unverified, late and incomplete rows cannot inflate exact rates',()=>{
 for(const [k,res,time] of [['thai','5203/01','2026-12-17 15:30'],['lao','5203','2026-12-17 20:30'],['thai','5203','2026-12-16 08:00'],['lao','5203','']]){
 eq(stats(k,row(k,'03,01',res,time)).exact.n,0)
 }
})
test('Repeated lookup must preserve original prediction and timestamp',()=>{
 const env=loadGas(['gas/LotCore.gs','gas/LotCal.gs','gas/LotPredict.gs'])
 env.sheetEnsure_=()=>({})
 env.lotEnsureHeaders_=()=>{}
 env.lotpFind_=()=>({row:2,values:row('lao','03','','2026-12-17 10:00')})
 env.lotSetText_=()=>{throw Error('overwritten')}
 eq(env.savePrediction_('lao',new Date(2026,11,17)),'existing')
})
test('Unique picks sampled without replacement',()=>{
 ok(Math.abs(g.lotUniqueChance_(4,2)-(1-96*95/9900))<1e-12)
 eq(g.lotUniqueChance_(5,0),0)
})
test('CCB simulation uses only deployable combinations and counts them once',()=>{
 const rows=['01','02','03','04'].map(t=>({four:'00'+t,six:'1200'+t}))
 const rank=g.ccbRank_
 try{
  g.ccbRank_=()=>({full:true,top:[{four:'0001',six:'120001'},{four:'0004',six:''}]})
  const r=g.ccbWalk_(rows,3,true)
  eq([r[2].k,r[2].hits,r[6].k],[1,0,1])
 }finally{g.ccbRank_=rank}
})
test('Base reports exact suffix independently of digit coverage',()=>{
 const h=Array.from({length:41},(_,i)=>['2026-'+String(1+Math.floor(i/20)).padStart(2,'0')+'-'+String(i%20+1).padStart(2,'0'),'1234'])
 const x=g.lotbBacktest_(h,1)
 eq(x.pairN,3)
 h[40][1]='00'+x.rows[0].picks[0]
 const y=g.lotbBacktest_(h,1)
 eq(y.rows[0].picks,x.rows[0].picks);eq(y.pairHits,1)
})
