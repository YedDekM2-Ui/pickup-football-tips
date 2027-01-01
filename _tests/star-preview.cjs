const {launch,sleep}=require('../../pixtax/test/cdp.cjs'),fs=require('fs'),path=require('path'),assert=require('assert/strict')
const server=require('http').createServer((req,r)=>{
 const file=req.url.slice(1)
 if(!/^(star.html|img\/star-logo\.svg|css\/star\.css|js\/(star-[\w-]+|api)\.js)$/.test(file)){r.writeHead(404);return r.end()}
 r.setHeader('Content-Type',({'js':'application/javascript','css':'text/css','html':'text/html','svg':'image/svg+xml'})[file.split('.').at(-1)]+';charset=utf-8')
 r.end(fs.readFileSync(path.join(__dirname,'../web',file)))
})
server.listen(0,'127.0.0.1',async()=>{
 let b,n=0
 try{
 b=await launch(9567)
 await b.goto('http://127.0.0.1:'+server.address().port+'/star.html')
 await sleep(300)
 const check=async e=>{assert.equal(await b.eval(e),true,e);n++}
 await b.eval(`S.src='demo';S.data={ok:true,thai:[],lao:[],charts:[]};for(let kind of ['thai','lao'])for(let i=1;i<=18;i++){let date='2026-10-'+String(i).padStart(2,'0');S.data[kind].push([date,'0102','03']);S.data.charts.push({date,kind,rasi:Array.from({length:12},(_,j)=>j<10?[String((i+j)%10)]:[]),lagna:1,center:'',special:'',lunar:'',saved:date+'T01:00:00Z'})}render_()`)
 for(const k of ['thai','lao']){
 await b.eval("S.kind='"+k+"';render_()")
 await check('!!$("pastDate")')
 for(const w of [320,390,768]){
 await b.viewport(w,844,true)
 await b.eval('$("pastDate").value="14";$("pastDate").onchange()')
 await check('!!document.querySelector("#sv2 svg")&&$("pastDate").value==="14"&&document.documentElement.scrollWidth<=innerWidth')
 await b.eval("document.querySelector('[data-past=\"15\"]').click()")
 await check('$("pastDate").value==="15"')
 if(w===320&&k==='thai'){await b.eval('$("pastStars").scrollIntoView()');await sleep(250);await b.shot(path.join(require('os').tmpdir(),'star-preview-2570.png'),false)}
 await b.eval("document.querySelector('[data-past=\"0\"]').click()")
 await check('$("pastDate").value==="0"')
 }
 }
 await b.eval("S.data.charts.forEach(c=>{c.hasPhotos=true;c.degrees={L:['01','02']}});starPost_=async()=>({ok:true,photos:{chart:document.createElement('canvas').toDataURL('image/jpeg')}});v2Offset.lao=1;render_()")
 await check('!!$("pastPhoto")')
 await b.eval('$("pastPhoto").click()');await sleep(120)
 await check('document.querySelector("#storedPics img").naturalWidth>0')
 await b.eval("S.tab='upload';S.draft=blankDraft_('2026-10-10');render_()")
 await check('!!$("extraPic")')
 await check('v2SpecialText(S.draft)==="ไม่มี"&&!document.querySelector("[data-spot-type]")')
 await check(`(()=>{const c=document.createElement('canvas');c.width=591;c.height=1280;const x=c.getContext('2d');x.fillStyle='white';for(const y of [660,740])x.fillRect(120,y,351,2);x.fillStyle='#d05050';for(const r of [1,5,9]){x.beginPath();x.arc(295-128*Math.sin(r*Math.PI/6),700-128*Math.cos(r*Math.PI/6),15,0,2*Math.PI);x.fill()}return v2Spots(x.getImageData(0,0,591,1280).data,1280).join(',')==='1,5,9'})()`)
 await b.eval("S.draft=null;S.kind='lao';render_()")
 await check('document.querySelectorAll("[data-draw-date]").length===3')
 await b.eval('document.querySelectorAll("[data-draw-date]")[2].click();$("manual").click()')
 await check('S.draft.date===upcomingCharts_("lao")[2]&&$("f_time").value==="20:25"')
 await b.eval('$("cancel").click()')
 if(process.env.STAR_IMAGES){
   const pics=JSON.parse(process.env.STAR_IMAGES).map(f=>fs.readFileSync(f).toString('base64'))
   await b.eval(`window.sample=${JSON.stringify(pics)}`)
   await b.eval(`(async()=>{const imgs=await Promise.all(sample.map(async s=>{const im=new Image();im.src='data:image/jpeg;base64,'+s;await im.decode();return im}));S.draft=null;const el=imgs[2];v2ImportTable({el,w:el.width,h:el.height});const dt=new DataTransfer();for(const s of sample.slice(0,2))dt.items.add(new File([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],'sample.jpg',{type:'image/jpeg'}));$('extraPic').files=dt.files;await $('extraPic').onchange()})()`)
   await sleep(500)
   await check('S.draft.known===11&&S.draft.rasi[7][0]==="6"&&S.draft.lagna===6')
   await check('S.draft.spots.map(x=>x.join(",")).join(";")==="1,5,9;2,5,8,11"')
   await b.viewport(320,844,true)
   await check('Array.from(document.querySelectorAll("[data-spot-type]")).map(x=>x.value).join(",")==="ตรีโกณ,จตุศดัย"')
   await check('document.documentElement.scrollWidth<=innerWidth')
   await check('(()=>{document.querySelector("[data-spot-type]").value="ดอกพิกุล";syncFields_();return v2Special(S.draft)[0].startsWith("ดอกพิกุล")})()')
   await check('Object.keys(S.draft.photos).length===3&&JSON.stringify(S.draft.photos).length<720000')
 }
 await b.eval("window.confirm=()=>true;window.sent=[];window.alerts=[];sendAlert_=c=>alerts.push(c.date);refresh_=()=>Promise.resolve();starPost_=async(p,b)=>{sent.push(b.chart);return {ok:true}};S.draft=null;S.uploadDate=null;render_()")
 await b.viewport(320,844,true)
 await b.shot(path.join(require('os').tmpdir(),'star-three-2570.png'),false)
 for(const k of ['lao','thai']){
   await b.eval("S.kind='"+k+"';S.tab='upload';S.uploadDate=null;sent=[];alerts=[];render_()")
   for(let i=0;i<3;i++){
     await check('S.uploadDate===upcomingCharts_(S.kind)['+i+']&&!S.draft&&document.documentElement.scrollWidth<=innerWidth')
     await b.eval('$("manual").click();S.draft.rasi=S.data.charts[0].rasi;S.draft.lagna=1;render_();S.draft.photos={chart:"sample"+sent.length};$("save").click()')
     await sleep(100)
   }
   await check('sent.length===3&&sent.every((c,i)=>c.kind===S.kind&&c.time===ST_TIME[S.kind]&&c.date===upcomingCharts_(S.kind)[i]&&c.photos.chart==="sample"+i)')
   await check('alerts.length===1&&alerts[0]===sent[0].date&&S.tab==="predict"')
 }
 console.log(n+' passed')
 }finally{if(b)await b.close();server.close()}
})

