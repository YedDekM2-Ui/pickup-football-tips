// V2 uses the same prediction and result map as the position cards.
function v2History(results, iso) {
  return Object.keys(results).filter(d=>d<iso).sort().reverse().slice(0,2)
    .map(date=>({date,value:results[date].join('')}));
}
function v2Degree(s) {
  return /^\d{1,2}(\.\d+)?$/.test(s) && +s<30 ? +s : null;
}
function v2Rank(pos) {
  const a=Array.from({length:10},(_,i)=>({d:String(i),s:0}));
  pos.forEach(p=>p.rank.forEach(r=>a[+r.d].s+=r.s));
  a.sort((x,y)=>y.s-x.s || x.d-y.d);
  const low=a[9].s, range=a[0].s-low;
  a.forEach(r=>r.score=range ? Math.round(100*(r.s-low)/range) : 50);
  return a;
}
const v2Colors=['#56e5aa','#ff707d','#53dcff','#d69bff','#ffda68','#dde1ec'];
const v2On=[true,true,true,true,true];

function v2Wheel(m,values) {
  const points={}, nodes=[], paths=[];
  const grid=chartSvg_({rasi:[]}).replace('</svg>','').replace('#c9ccd6','#f2d899');
  for(const cell of m.chart.rasi) {
    const ds=cell.map(String).filter(d=>/^\d$/.test(d));
    ds.forEach((d,i)=>{
      const deg=values[d];
      const offset=deg ? +deg[0]+Number(deg[1])/60 : (i+1)*30/(ds.length+1);
      const angle=(-90-30*m.loc[d]+15-offset)*Math.PI/180;
      let x,y;
      for(let r=88;r>=16;r-=18) {
        x=r*Math.cos(angle); y=r*Math.sin(angle);
        if(Object.values(points).every(p=>Math.hypot(p.x-x,p.y-y)>17))break;
      }
      points[d]={x,y};
      nodes.push(`<g transform="translate(${x} ${y})"><circle r="7.8" fill="#0b101e" stroke="#838ba1" stroke-width=".7"/>
        <text y="4.3" text-anchor="middle" fill="white" font-size="12" font-weight="700">${d}</text></g>`);
    });
  }
  function connect(a,b,k) {
    const p=points[a], q=points[b];
    if(!p||!q)return;
    if(a===b){
      const r=10+(k%3)*2;
      paths.push(`<g data-layer="${k}" transform="translate(${p.x} ${p.y}) rotate(${Math.atan2(-p.y,-p.x)*180/Math.PI})" stroke="${v2Colors[k]}" stroke-width="1.4" fill="none">
        <path d="M5 -5 C${2*r} -16 ${2*r} 16 5 5"/><path d="M10 4L6 5L8 9"/></g>`);
      return;
    }
    const len=Math.hypot(q.x-p.x,q.y-p.y);
    const bend=(k===2?-4:k===3?4:0)*(a<b?1:-1);
    paths.push(`<g data-layer="${k}" transform="translate(${p.x} ${p.y}) rotate(${Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI})" opacity="${k<2 ? .52:.94}">
      <path d="M0 0Q${len/2} ${bend*2} ${len} 0" fill="none" stroke="${v2Colors[k]}" stroke-width="${k<2 ? .8:2}" stroke-dasharray="${k===3?'5 3':k===1?'2 2':'none'}"/>
      ${k>1?`<path d="M${len/2+3} ${bend}l-6 -3v6Z" fill="${v2Colors[k]}" stroke="#171727" stroke-width=".35"/>`:''}</g>`);
  }
  scStatRel_(m.chart,m.pr.dayStar).links.forEach(l=>connect(l.a,l.b,0));
  SC_ENEMY.forEach(p=>connect(p[0],p[1],1));
  const marks=[];
  [m.history[0]?.value,m.history[1]?.value,m.pick].forEach((s,i)=>{
    if(!s)return;
    const digits=s.split('');
    digits.slice(1).forEach((d,j)=>connect(digits[j],d,i+2));
    if(i===2)return;
    new Set(digits).forEach(d=>{
      const p=points[d];
      if(p)marks.push(`<g data-layer="${i+2}" transform="translate(${p.x} ${p.y})" fill="none" stroke="${v2Colors[i+2]}" stroke-width="1">${i?'<rect x="-10" y="-10" width="20" height="20" rx="3"/>':'<circle r="9"/>'}</g>`);
    });
  });
  return grid+paths.join('')+nodes.join('')+marks.join('')+'</svg>';
}
function v2Card(chart,pr,res,iso) {
  const rank=v2Rank(pr.pos), history=v2History(res,iso), loc=scLoc_(chart);
  const values=chart.degrees||{};
  const pick=pr.pos.map(p=>p.top[0].d).join('');
  const m={chart,pr,loc,history,pick,values};
  const group=i=>i<4?0:i<8?4:1;
  const date=d=>d.slice(5).split('-').reverse().join('/');
  return `<section id="sv2" class="card">
    <header><strong>แกะดาว V2</strong><span>${date(chart.date)}/${String(+chart.date.slice(0,4)+543).slice(-2)} · ${esc(chartTime_(chart))} น.</span></header>
    <div class="vgrid">${['ล่าสุด','ย้อนหลัง','ภาพซ้อน'].map((label,i)=>{
      const h=history[i];
      return `<div style="color:${v2Colors[i+2]}">${label} ${h?date(h.date):''}<b>${i===2?'<span id="vcount">5/5</span>':esc(h?.value||'—')}</b></div>`;
    }).join('')}</div>
    <div id="vwheel">${v2Wheel(m,values)}</div>
    <div class="vgrid">${['เส้นดี','เส้นเสีย','ล่าสุด','ย้อนหลัง','คาดการณ์','ทั้งหมด'].map((s,i)=>`<button type="button" style="color:${v2Colors[i]}" data-switch="${i}">${s} ${['━','┄','→','⇢','→',''][i]}</button>`).join('')}</div>
    <p>กำลังดาว /100</p>
    <div class="vbars">${rank.map((r,i)=>`<div>${r.score}<i style="height:${Math.max(2,r.score*.72)}px;background:${v2Colors[group(i)]}"></i><b>${r.d}</b></div>`).join('')}</div>
    <div class="vgrid">${['เด่น','กลาง','อ่อน'].map((s,i)=>`<div style="color:${v2Colors[group(i*4)]}">${s} ${rank.slice(i*4,i*4+4).map(r=>r.d).join(' ')}</div>`).join('')}</div>
    <details><summary>ข้อมูลดาว · ${Object.keys(values).length}/11 องศา</summary>
    ${Object.keys(values).map(d=>esc((d==='L'?'ลัคนา':SC_PL[d])+' '+values[d][0]+'° '+(values[d][1]||0)+'′')).join(' · ')}
    <p>ตำแหน่งพิเศษ · ${esc(v2SpecialText(chart))}</p>มาตรฐานดาว · ${esc(chart.special||'—')}<p>ดาวย้าย · ${esc(chart.moved||'—')}</p>แก้ดวงเดิมที่แท็บกรอกผล</details>
    <details><summary>วิธีอ่านภาพซ้อน</summary>ฟ้าและม่วงเชื่อมผลสองงวดก่อนตามลำดับหลัก สีทองเชื่อมเลขอันดับแรกแต่ละหลัก ${pick} สีเขียวคือคู่สัมพันธ์จากมาตรฐานดาว สีแดงคือคู่ศัตรู ช่องภาพซ้อนนับชั้นที่เปิดแม้ไม่มีเส้น คะแนนรวมทุกหลักปรับต่ำสุดเป็น 0 สูงสุดเป็น 100 ไม่ใช่โอกาสถูกรางวัล องศาใช้จัดตำแหน่งในภาพเท่านั้น</details>
  </section>`;
}
function v2Fields(draft) {
  const loc=scLoc_(draft), values=draft.degrees||{};
  loc.L=draft.lagna;
  return `<section data-pane="0"><details id="vdegrees" open><summary>องศาดาว · ตรวจผลจากรูป</summary>
    <small>ในราศี 0–29° และ 0–59′ หรือกรอกองศาทศนิยมช่องแรก</small>
    ${["L",...PL_ORDER].map(d=>`<div data-digit="${d}">${d==="L"?"ลัคนา":d+" "+SC_PL[d]} · ${SC_RASI[loc[d]]||"—"}
      <input aria-label="องศาดาว ${d}" type="number" inputmode="decimal" min="0" max="29.999999" step="any" value="${esc(values[d]?.[0]??'')}">°
      <input aria-label="ลิปดาดาว ${d}" type="number" inputmode="numeric" min="0" max="59" value="${esc(values[d]?.[1]??'')}">′</div>`).join('')}
      </details></section>
    <section data-pane="1">${v2SpecialFields(draft)}</section>`;
}
function v2Read(draft) {
  const box=$('vdegrees');
  const picks=Array.from(document.querySelectorAll('[data-spot-type]'))
  if(picks.length)draft.extra=picks.map((el,i)=>el.value+' · '+v2Signs(draft.spots[i])).join(' / ')
  draft.degrees={};
  let valid=true;
  box.querySelectorAll('[data-digit]').forEach(row=>{
    const [a,b]=row.querySelectorAll('input');
    a.setCustomValidity('');b.setCustomValidity('');
    if(!a.value&&!b.value&&a.validity.valid&&b.validity.valid)return;
    if(!/^\d{0,2}$/.test(b.value))b.setCustomValidity("ลิปดา 0–59");
    if(v2Degree(a.value)===null || (+b.value && !Number.isInteger(+a.value)))
      a.setCustomValidity('ระบุองศา 0 ถึงก่อน 30 หากมีลิปดาให้ใส่องศาเป็นจำนวนเต็ม');
    draft.degrees[row.dataset.digit]=[a.value,b.value];
    if(!a.validity.valid||!b.validity.valid)valid=false;
  });
  return valid;
}
function v2Bind() {
  const root=$('sv2');
  if(!root)return;
  const buttons=root.querySelectorAll('[data-switch]');
  function update(){
    const n=v2On.filter(Boolean).length;
    $('vcount').textContent=n+'/5';
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===5?(n===5?'true':n?'mixed':'false'):String(v2On[i])));
    root.querySelectorAll('[data-layer]').forEach(g=>g.style.display=v2On[g.dataset.layer]?'':'none');
  }
  buttons.forEach((b,i)=>b.onclick=()=>{
    if(i===5)v2On.fill(!v2On.every(Boolean));
    else v2On[i]=!v2On[i];
    update();
  });
  update();
}

function v2Tools(){
  const star='<path d="M24 5l5 10 11 1-8 8 2 11-10-5-10 5 2-11-8-8 11-1Z"/>';
  const icons=[
    star+'<path d="M8 27C-1 33 9 40 23 40M40 27C49 33 40 38 33 39M19 36l5 4-5 4" fill="none" stroke="currentColor" stroke-width="3"/>',
    '<path d="M12 29V17a12 12 0 0 1 24 0v12H12ZM8 31h32v5h-3v7h-5v-7H16v7h-5v-7H8Z"/><path d="M6 32V20m36 12V20" stroke="currentColor" stroke-width="4"/><circle cx="6" cy="20" r="4"/><circle cx="42" cy="20" r="4"/>',
    '<path d="M5 15Q16 28 24 10Q32 28 43 15l-5 17H10Zm5 20h28v5H10Z"/><circle cx="5" cy="14" r="4"/><circle cx="24" cy="9" r="5"/><circle cx="43" cy="14" r="4"/>',
    '<g transform="translate(-3 -1) scale(1.13)">'+star+'</g>'
  ];
  return '<div class="vtools">'+['องศาดาว','ตำแหน่งพิเศษ','มาตรฐานดาว','ดาวย้าย'].map((t,i)=>
    `<button type="button" data-panel="${i}"><svg viewBox="0 0 48 48" aria-hidden="true" style="background:${['#b8e92e','#ff666e','#75c8f8','#ffdf39'][i]}">${icons[i]}</svg>${t}</button>`).join('')+'</div>';
}
function v2ShowPanel(n){
  S.draft.panel=Number(n);
  document.querySelectorAll('[data-pane]').forEach(p=>p.hidden=Number(p.dataset.pane)!==S.draft.panel);
  document.querySelectorAll('[data-panel]').forEach(b=>{
    b.setAttribute('aria-pressed',String(Number(b.dataset.panel)===S.draft.panel));
    b.onclick=()=>v2ShowPanel(b.dataset.panel);
  });
}
function v2ImportTable(src){
  if(src.w<300||src.h<src.w||src.h>src.w*4)return false;
  const img=drawAt_(src.el,src.w,src.h,591/src.w).img;
  const table=v2Table(img.data,img.height);
  if(!table)return false;
  if(S.draft&&!confirm('แทนที่ข้อมูลที่กำลังกรอกด้วยตารางองศาใหม่หรือไม่?'))return true;
  const d=blankDraft_(defaultChartDate_());
  Object.assign(d,table,{fromTable:true,panel:0,photos:{chart:v2Jpeg(src.el)}});
  S.draft=d;
  render_();
  return true;
}
function v2Jpeg(source,limit=185000){
  const c=document.createElement('canvas'),w=source.naturalWidth||source.width,h=source.naturalHeight||source.height
  for(const width of [1000,800,591,480,360]){
    c.width=Math.min(w,width);c.height=Math.round(h*c.width/w)
    c.getContext('2d').drawImage(source,0,0,c.width,c.height)
    for(const q of [.88,.72,.55]){
      const url=c.toDataURL('image/jpeg',q)
      if(url.length<=limit)return url
    }
  }
  throw Error('รูปใหญ่เกินไป กรุณาครอปรูป')
}
function v2Pictures(photos){
  return Object.entries(photos||{}).filter(([k,v])=>/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(v)).map(([k,v])=>
    '<details class="starPhoto"><summary>'+(k==='chart'?'รูปดวง / องศาดาว':'ตำแหน่งพิเศษ '+(k.slice(5)||1))+'</summary><img alt="รูปจากอัลบั้ม" src="'+v+'"></details>').join('')
}
function v2Attachments(d){
  return '<section class="card"><label class="drop"><input id="extraPic" type="file" accept="image/*" multiple><b>แนบรูปตำแหน่งพิเศษ</b><span class="muted">เฉพาะงวดที่มีจุดแดง · เลือกพร้อมกันได้ 6 รูป</span></label>'+
    '<div role="status" id="picStatus">'+esc(d.photoStatus||'')+'</div>'+v2Pictures(d.photos)+'</section>'
}
const v2Types=['ตรีโกณ','จตุศดัย','เสี้ยวจันทร์','ดอกพิกุล']
function v2Signs(signs){return signs.map(i=>SC_RASI[i]).join(' ')}
function v2SpotName(signs,extra=''){
  const suffix=' · '+v2Signs(signs)
  const saved=v2Types.find(t=>String(extra).split(' / ').includes(t+suffix))
  const evenly=n=>signs.length===n&&signs.every((r,i)=>r===signs[0]+i*12/n)
  return (saved||(evenly(3)?'ตรีโกณ':evenly(4)?'จตุศดัย':'รอระบุ'))+suffix
}
function v2Special(c){
  const labels=c.spots?.length?c.spots.map(a=>v2SpotName(a,c.extra)):String(c.extra||'').split(' / ')
  return [...new Set(labels.filter(s=>v2Types.includes(s.split(' · ')[0])))]
}
function v2SpecialText(c){
  return c.spots?.length?c.spots.map(a=>v2SpotName(a,c.extra)).join(' / '):c.extra||'ไม่มี'
}
function v2SpecialFields(d){
  if(!d.spots?.length)return '<p>ตำแหน่งพิเศษ · '+esc(d.extra||'ไม่มี')+'</p>'
  return d.spots.map((a,i)=>{
    const type=v2SpotName(a,d.extra).split(' · ')[0]
    return '<label class="fld">รูปที่ '+(i+1)+' · '+esc(v2Signs(a))+'<select data-spot-type>'+['รอระบุ',...v2Types].map(t=>'<option'+(t===type?' selected':'')+'>'+t+'</option>').join('')+'</select></label>'
  }).join('')
}
function v2BindExtra(){
  const input=$('extraPic')
  input.onchange=async()=>{
    const d=S.draft,files=Array.from(input.files)
    if(!files.length||d.readingExtra)return
    if(files.length>6)return toast('เลือกได้ครั้งละไม่เกิน 6 รูป')
    syncFields_()
    if((d.extra||d.photos?.extra||d.editOf)&&!confirm('ใช้รูปชุดนี้แทนตำแหน่งพิเศษเดิมของงวดนี้?'))return
    d.readingExtra=true;input.disabled=true
    $('picStatus').textContent='กำลังอ่านจุดแดง…'
    const photos={},labels=[],spots=[]
    try{
      for(const file of files){
        const im=new Image(),url=URL.createObjectURL(file)
        try{
          im.src=url;await im.decode()
          const frame=drawAt_(im,im.naturalWidth,im.naturalHeight,591/im.naturalWidth).img
          const marks=v2Spots(frame.data,frame.height)
          if(!marks.length)throw Error('ไม่พบจุดแดงในรูปที่ '+(labels.length+1)+' กรุณาเลือกภาพเต็มหน้าตำแหน่งพิเศษ')
          photos['extra'+(labels.length?labels.length+1:'')]=v2Jpeg(im,85000)
          spots.push(marks)
          labels.push(v2SpotName(marks))
        }finally{URL.revokeObjectURL(url)}
      }
      if(S.draft!==d)return
      syncFields_()
      d.spots=spots
      d.photos={...(d.photos?.chart?{chart:d.photos.chart}:{}),...photos}
      d.extra=[...new Set(labels)].join(' / ');d.panel=1;d.photoStatus='อ่านแล้ว '+labels.length+' รูป · ตรวจให้ตรงงวดก่อนเก็บ'
    }catch(e){d.photoStatus=e.message||'เปิดรูปไม่ได้'}
    finally{d.readingExtra=false;if(S.draft===d)render_()}
  }
}
function v2Matches(chart,charts,res){
  const loc=c=>({...scLoc_(c),L:c.lagna})
  const parts=v2Special
  const windowDates=new Set(Object.keys(res).filter(d=>d<chart.date).sort().slice(-14))
  const base=loc(chart),labels=parts(chart),hits=[]
  const minutes=p=>Math.round(Number(p[0])*60+Number(p[1]||0))
  for(const c of charts){
    if(!chart.kind||c.kind!==chart.kind||!windowDates.has(c.date))continue
    const other=loc(c),delta={},special=parts(c).filter(s=>labels.includes(s))
    for(const [d,p] of Object.entries(chart.degrees||{})){
      if(!(base[d]>=0)||base[d]!==other[d]||!c.degrees?.[d])continue
      const diff=Math.abs(minutes(p)-minutes(c.degrees[d]))
      if(diff<=60)delta[d]=diff
    }
    if(special.length||Object.keys(delta).length)hits.push({date:c.date,actual:res[c.date].join(''),special,delta})
  }
  return hits.sort((a,b)=>b.date.localeCompare(a.date))
}
function v2Compare(chart,charts,res,kind){
  if(chart.kind!==kind)return ''
  const hits=v2Matches(chart,charts,res)
  const n=hits.filter(x=>x.special.length).length,m=hits.filter(x=>Object.keys(x.delta).length).length
  return '<details class="card fold"><summary>เทียบ 14 งวดย้อนหลัง · พบตรง '+hits.length+' งวด</summary>'+
    '<p>ตำแหน่งพิเศษ · '+esc(v2SpecialText(chart))+'</p>'+
    '<p>เทียบกับ '+esc(thDate(chart.date))+' · ตำแหน่งตรง '+n+' งวด · องศาใกล้ '+m+' งวด</p>'+
    '<p class="muted">ดาวดวงเดียวกัน ราศีเดียวกัน ห่างไม่เกิน 1° (60′) · ใช้เฉพาะงวดก่อนที่มีผลและข้อมูลตรงกัน อาจมีผังที่บันทึกหลังออกรางวัล</p>'+
    (hits.length?hits.map(x=>'<p><b>'+esc(thDate(x.date))+' · '+esc(x.actual)+'</b><br>'+esc(x.special.concat(Object.entries(x.delta).map(([d,v])=>(d==='L'?'ลัคนา':SC_PL[d])+(v?' ห่าง '+v+'′':' ตรงองศาและลิปดา'))).join(' · '))+'</p>').join(''):'ยังไม่พบงวดที่เทียบตรงกัน')+'</details>'
}
function v2Prior(results,day){
  const out={}
  for(const d of Object.keys(results))if(d<day)out[d]=results[d]
  return out
}
function v2Archive(kind,target,charts,results){
  const early=new Map(scBeforeClose_(kind,charts).map(c=>[c.date,c]))
  const byDate=new Map(charts.filter(c=>scFits_(c,kind)).map(c=>[c.date,c]))
  return Object.keys(results).filter(d=>d<target).sort().reverse().map(date=>({
    date,actual:results[date].join(''),chart:early.get(date)||byDate.get(date),before:early.has(date)
  }))
}
const v2Offset={thai:0,lao:0}
function v2OpenPhotos(chart){
  return chart?.hasPhotos&&!ro_()?'<button type="button" id="pastPhoto" data-date="'+esc(chart.date)+'" data-kind="'+esc(chart.kind)+'">ดูรูปที่เก็บไว้</button><div id="storedPics" aria-live="polite"></div>':''
}
function v2Browse(kind,iso,charts,res){
  const list=v2Archive(kind,iso,charts,res)
  const end=Math.max(0,list.map((r,i)=>r.chart?i+1:0).reduce((a,b)=>Math.max(a,b),0))
  if(!end)return ''
  const n=Math.min(v2Offset[kind],end),row=list[n-1]
  const shortDate=d=>d.slice(5).split('-').reverse().join('/')+'/'+String(+d.slice(0,4)+543).slice(-2)
  const opts=list.slice(0,end).map((r,i)=>'<option value="'+(i+1)+'" '+(n===i+1?'selected':'')+'>−'+(i+1)+' · '+esc(shortDate(r.date))+(!r.chart?' · ไม่มีผัง':r.chart.hasPhotos&&!ro_()?' · มีรูป':' · ผังดาว')+'</option>')
  let h='<section id="pastStars" class="card"><div class="pastHead"><strong>ผังดาวย้อนหลัง</strong><button data-past="0" '+(!n?'disabled':'')+'>งวดถัดไป</button></div>'+
    '<div class="pastControls"><button aria-label="งวดเก่ากว่า" data-past="'+(n+1)+'" '+(n>=end?'disabled':'')+'>‹</button><select aria-label="เลือกงวด" id="pastDate"><option value="0">งวดถัดไป</option>'+opts.join('')+'</select>'+
    '<button aria-label="งวดใหม่กว่า" data-past="'+(n-1)+'" '+(!n?'disabled':'')+'>›</button></div>'
  if(!row)return h+'</section>'
  if(!row.chart)return h+'<p>ผลจริง '+esc(row.actual)+' · ไม่มีผังตรงงวดนี้</p></section>'
  h+=v2OpenPhotos(row.chart)
  const prior=v2Prior(res,row.date),past=charts.filter(c=>c.date<row.date)
  const w=scWeights_(kind,past,prior,row.date),pr=scPredict_(kind,row.chart,row.date,prior,w)
  const pick=pr.pos.map(p=>p.top[0].d).join('')
  h+='<div class="pastPair"><span>คำนวณย้อนหลัง<b>'+pick+'</b></span><span>ผลจริง<b>'+esc(row.actual)+'</b></span></div>'+
    '<div class="muted">'+(row.before?'บันทึกผังก่อนปิดรับ':'ไม่พบหลักฐานว่าบันทึกผังก่อนปิดรับ')+' · คำนวณใหม่จากงวดก่อนหน้า ไม่ใช่คำทำนายที่เก็บไว้</div></section>'
  const trial=scTrialWeights_(kind,past,prior,row.date)
  const second=scPredict_(kind,row.chart,row.date,prior,trial).pos.map(p=>p.top[0].d).join('')
  return h+v2Card(row.chart,pr,prior,row.date)+v2Compare(row.chart,charts,res,kind)+
    '<details class="card fold"><summary>เทียบสูตรทดลอง</summary><p>สูตรเดิม '+pick+' · สูตรทดลอง '+second+' · ผลจริง '+esc(row.actual)+'</p>'+
    '<p class="muted">ใช้ผังก่อนปิดรับ '+trial.n+' งวดก่อนหน้านี้ ลดน้ำหนักวิธีที่มีตัวอย่างน้อย ยังไม่พบว่าแม่นกว่าสูตรเดิม</p></details>'
}
function v2BrowseBind(){
  const btn=$('pastPhoto')
  if(btn)btn.onclick=async()=>{
    const box=$('storedPics')
    btn.disabled=true
    box.textContent='กำลังเปิดรูป…'
    const r=await starPost_('starphotos',{date:btn.dataset.date,kind:btn.dataset.kind})
    if(!btn.isConnected)return
    btn.disabled=false
    box.innerHTML=r.ok&&r.photos?v2Pictures(r.photos):''
    if(!box.children.length)box.textContent='เปิดรูปไม่ได้ ลองอีกครั้งด้วยลิงก์เจ้าของ'
    else btn.hidden=true
  }
  const menu=$('pastDate')
  if(!menu)return
  function go(n){
    const top=$('pastStars').getBoundingClientRect().top
    v2Offset[S.kind]=Number(n);S.sel=-1;render_()
    window.scrollBy(0,$('pastStars').getBoundingClientRect().top-top)
  }
  menu.onchange=()=>go(menu.value)
  document.querySelectorAll('[data-past]').forEach(b=>b.onclick=()=>go(b.dataset.past))
}
