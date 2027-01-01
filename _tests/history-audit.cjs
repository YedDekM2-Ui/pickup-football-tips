// Offline chronological replay. Input is private and never bundled with the site.
const fs=require('fs'),vm=require('vm'),path=require('path'),c={}
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../web/js/star-calc.js'),'utf8'),c)
const d=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
for(const k of ['thai','lao']){
 const res=c.scResultMap_(k,d[k]),charts=c.scBeforeClose_(k,d.charts),rows=c.scGraded_(k,charts,res)
 const cutoff=Math.floor(rows.length*.7)
 const evals=rows.map(chart=>{
  const day=chart.date,prior=Object.fromEntries(Object.entries(res).filter(([date])=>date<day))
  const w=c.scWeights_(k,d.charts,prior,day)
  const adjusted=c.scTrialWeights_(k,charts,prior,day)
  return [w,adjusted].map(weights=>{
   const ranks=c.scPredict_(k,chart,day,prior,weights).pos.map((p,i)=>p.rank.findIndex(r=>r.d===res[day][i]))
   return [ranks.filter(i=>i===0).length,ranks.filter(i=>i<3).length,ranks.length]
  })
 })
 console.log(k,rows.length,'before-close dates',new Set(rows.map(x=>x.date)).size)
 for(const part of [evals.slice(0,cutoff),evals.slice(cutoff)])console.log([0,1].map(i=>part.reduce((s,r)=>s.map((v,j)=>v+r[i][j]),[0,0,0])))
}
