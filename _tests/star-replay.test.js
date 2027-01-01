const ctxReplay={},vmReplay=require('vm')
for(const f of ['star-calc','star-v2','star-app'])vmReplay.runInNewContext(require('fs').readFileSync(__dirname+'/../web/js/'+f+'.js','utf8'),ctxReplay)
test('compare same kind past results using identical special signs and actual arcminutes',()=>{
 const make=(day,min,kind='lao')=>({...chartReplay(days[day],kind),lagna:6,degrees:{L:['5',String(min)]},extra:'ตรีโกณ · พฤษภ กันย์ มังกร'})
 const a=make(5,0),other=make(2,0);other.lagna=4;other.extra=''
 const hits=ctxReplay.v2Matches(a,[a,make(1,12),other,make(3,0,'thai'),make(7,4),make(4,0)],resReplay)
 eq(hits.map(x=>[x.date,x.actual,x.delta.L,x.special.length]),[[days[4],'0203',0,1],[days[1],'0203',12,1]])
})
const days=Array.from({length:19},(_,i)=>'2026-12-'+String(i+1).padStart(2,'0'))
const resReplay=Object.fromEntries(days.map(d=>[d,['0','2','0','3']]))
const chartReplay=(date,kind='lao',time='10:00')=>({kind,date,saved:date+'T'+time+':00+07:00',rasi:Array.from({length:12},()=>[])})
test('only previous fourteen results can match, even when charts are missing',()=>{
 const make=i=>({...chartReplay(days[i]),extra:'ตรีโกณ · พฤษภ กันย์ มังกร'})
 eq(ctxReplay.v2Matches(make(18),[make(3),make(4)],resReplay).map(x=>x.date),[days[4]])
})
test('special positions use four names, never count absent or unclassified photos',()=>{
 const c={spots:[[1,5,9],[2,5,8,11]]}
 eq(ctxReplay.v2Special(c),['ตรีโกณ · พฤษภ กันย์ มังกร','จตุศดัย · เมถุน กันย์ ธนู มีน'])
 for(const name of ['เสี้ยวจันทร์','ดอกพิกุล'])eq(ctxReplay.v2Special({spots:[[0,1]],extra:name+' · เมษ พฤษภ'}),[name+' · เมษ พฤษภ'])
 for(const extra of ['', 'ไม่มี','—','จุดแดง · เมษ พฤษภ'])eq(ctxReplay.v2Special({extra}),[])
 eq(ctxReplay.v2Special({spots:[[0,1]]}),[])
})
test('three upload slots follow moved dates, weekends and Bangkok close',()=>{
 const now=new Date('2027-01-01T02:00Z')
 eq(ctxReplay.upcomingCharts_('thai',now),['2027-01-02','2027-01-16','2027-02-01'])
 eq(ctxReplay.upcomingCharts_('lao',now),['2027-01-04','2027-01-05','2027-01-06'])
 eq(ctxReplay.upcomingCharts_('lao',new Date('2027-01-08T13:30Z')),['2027-01-11','2027-01-12','2027-01-13'])
})
const datesReplay=ctxReplay
test('archive covers at least -14 without treating missing charts as other draws',()=>{
 const list=datesReplay.v2Archive('lao','2026-12-19',[chartReplay(days[4],'thai')],resReplay)
 eq(list.length,18);eq(list[13].date,days[4]);ok(!list[13].chart);eq(list[13].actual,'0203')
})
test('archive chooses earliest eligible chart, flags later reconstruction',()=>{
 const list=datesReplay.v2Archive('lao','2026-12-19',[chartReplay(days[17],'lao','21:00'),chartReplay(days[17]),chartReplay(days[16],'lao','22:00')],resReplay)
 ok(list[0].before);ok(!list[1].before);ok(list[1].chart)
})
test('archive never passes the current result or future records into prediction',()=>{
 const prior=datesReplay.v2Prior(resReplay,days[5]);eq(Object.keys(prior),days.slice(0,5))
})
test('experimental weight shrinks sparse outcomes toward one within original caps',()=>{
 eq(ctxReplay.scTrialWeight_(0,0),1);eq(ctxReplay.scTrialWeight_(3,5),0.8)
 eq(ctxReplay.scTrialWeight_(200,1),3);eq(ctxReplay.scTrialWeight_(1,200),0.3)
})
