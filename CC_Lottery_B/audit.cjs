'use strict'
process.env.TZ='Asia/Bangkok'
const {loadGas}=require('../_tests/gasEnv'),fs=require('fs'),C=require('../web/js/star-calc')
async function snapshot(){
 if(process.argv[2])return JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
 const read=p=>fs.readFileSync(p,'utf8').trim()
 const url=new URL('https://script.google.com/macros/s/'+read(__dirname+'/../gas/.deployId')+'/exec')
 url.searchParams.set('p','star')
 url.searchParams.set('k',read('D:/Projects/.gas-creds/kaedao-star-key.txt'))
 const r=await (await fetch(url)).json()
 if(!r.ok)throw Error('Results unavailable')
 return r
}
async function audit(){
const data=await snapshot()
const g=loadGas(['LotCore.gs','LotCal.gs','LotPredict.gs','LotBase.gs','CCBCore.gs','CCBProbability.gs'].map(f=>'gas/'+f))
for(const kind of ['lao','thai']){
 const thai=kind==='thai',n=thai?90:30,a=data[kind].slice().sort((x,y)=>x[0].localeCompare(y[0]))
 if(a.some(([d,f,b,s],i)=>!/^\d{4}$/.test(f)||d===a[i-1]?.[0]||thai&&(!/^\d{2}$/.test(b)||s&&(!/^\d{6}$/.test(s)||!s.endsWith(f)))))throw Error('Invalid or conflicting results')
 const rows=a.map(([d,f,b,s])=>({d,four:f,six:s||''}))
 console.log(kind,a.length,a[0][0],a.at(-1)[0],thai?a.filter(x=>!x[3]).length:0)
 const stats={}
 function score(key,ls,goal){
 const set=new Set(ls),v=stats[key]??=[0,0,0];v[0]+=Number(set.has(goal));v[1]++;v[2]+=set.size/10**goal.length
 }
 for(let i=n;i<a.length;i++){
 const [d,f,b]=a[i],h=a.slice(0,i),dt=g.lotbDateOf_(d),p=g.lotPredFromCalc_(g.lotteryFromCalendar_(dt))
 for(const k of ['hot','t1','t2','t3','dbl'])score(k,p[k],thai?b:f.slice(-2))
 const pos=g.lotbPosScore_(h),base=g.lotbBase_(h,dt,6),seq=g.lotbSeq_(pos,base)
 const picks=g.lotbShortlist_(pos,base,seq)
 score('baseUp',picks,f.slice(-2))
 // Hold the number of picks constant. Compare a digit model allowing doubles
 // with the deployed ranking on the final third only.
 if(i>=n+Math.floor(2*(a.length-n)/3)){
 const ranked=g.ccbFinal_(g.ccbRank_(rows.slice(i-n,i),thai),thai).map(x=>x.four.slice(-2))
 const pool=Array.from({length:100},(_,x)=>String(x).padStart(2,'0'))
 const weight=x=>pos[2][+x[0]]+pos[3][+x[1]]
 pool.sort((x,y)=>weight(y)-weight(x)||+x- +y)
 score('recentB',ranked,f.slice(-2))
 score('recentPosition',pool.slice(0,ranked.length),f.slice(-2))
 const vote=x=>Number(ranked.includes(x))+Number(picks.includes(x))+Number(pool.slice(0,ranked.length).includes(x))
 score('recentVote',pool.slice().sort((x,y)=>vote(y)-vote(x)).slice(0,ranked.length),f.slice(-2))
 }
 if(!thai)score('baseDown',[seq.slice(0,2),...g.lotbPairs_(pos,base,0,1,3)].filter((x,i,l)=>l.indexOf(x)===i).slice(0,3),f.slice(0,2))
 }
 const eligible=C.scBeforeClose_(kind,data.charts)
 const stars=C.scBacktest_(kind,eligible,C.scResultMap_(kind,a))
 console.log('stars',stars.rows.length,stars.top1,stars.top3,stars.n)
 for(const r of stars.rows)for(const s of r.sets)score(s.name,r.pr.sets.find(z=>z.name===s.name).list,s.want)
 console.log(JSON.stringify(stats,(k,x)=>typeof x==='number'?+x.toFixed(3):x))
 console.log(g.ccbEvidence_(rows,n))
 console.log(g.ccbWalk_(rows,n,thai))
}
}
audit().catch(e=>{console.error('Audit failed:',e.name);process.exitCode=1})
