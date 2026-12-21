// Telegram adapter. No history writes. Polling already holds a script lock.
function ccbConfig_(k) {
  var prefix='CCB_1_'+k.toUpperCase();
  return {on:prop_(prefix+'_ON')!=='0',n:Number(prop_(prefix+'_N')||(k==='thai'?90:30))};
}
function ccbDay_(s){
  var p=s.split('-'), y=+p[0];
  if(y>2400)y-=543;
  var iso=y+'-'+p[1]+'-'+p[2];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||lotDateToISO_(lotISOToDate_(iso))!==iso)throw Error('date');
  return iso;
}
function ccbLabel_(iso){
  return iso.slice(8)+'/'+iso.slice(5,7)+'/'+(+iso.slice(0,4)+543);
}
function ccbRows_(k){
  var thai=k==='thai',sh=sheetIfExists_((thai?THAI_LOT:LAO).SHEET);
  if(!sh)throw Error('sheet');
  var map={},bad={};
  sh.getDataRange().getValues().slice(1).forEach(function(r){
    if(!r[0])return;
    var d=ccbDay_(lotIso_(r[0])), a=String(r[2]==null?'':r[2]).trim(), b=thai?String(r[4]==null?'':r[4]).trim():'';
    if(!a&&!b)return;
    // Only Sheets numeric cells may lose leading zeros. Short text is unconfirmed.
    var six=/^\d{6}$/.test(b)?b:typeof r[4]==='number' && /^\d{1,5}$/.test(b)?lotPad_(b,6):'';
    var four=!thai && /^\d{6}$/.test(a)?a.slice(-4):
      /^\d{1,4}$/.test(a)&&(thai||r[3]!==''&&r[3]!=null||a.length===4)?lotPad_(a,4):'';
    if(!a&&six)four=six.slice(-4);
    if(!four||(b&&!six)||(six&&six.slice(-4)!==four)){
      bad[d]=true;delete map[d];return;
    }
    // Same revision rule as lotResultRows_: last row wins.
    delete bad[d];map[d]={d:d,four:four,six:six};
  });
  return {rows:Object.keys(map).sort().map(function(d){return map[d];}),bad:Object.keys(bad).sort()};
}
function ccbHash_(s){
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s)).slice(0,22);
}
function ccbCached_(key,fn){
  var cache=CacheService.getScriptCache(), hit=cache.get(key);
  if(hit)return JSON.parse(hit);
  var v=fn();cache.put(key,JSON.stringify(v),21600);return v;
}
function ccbCalendar_(k){
  var skip=lotDrawList_(LOT_DUE.PROP_SKIP,k), extra=lotDrawList_(LOT_DUE.PROP_EXTRA,k);
  stCharts_().forEach(function(c){if(c.kind===k&&ST_TIME_OK_[c.time]===k)extra.push(c.date);});
  return function(d){
    if(skip.indexOf(d)>=0)return false;
    var moved=lotMovedDay_(k,d); if(moved!==null)return moved;
    if(extra.indexOf(d)>=0)return true;
    if(k==='lao')return isLaoDrawDay_(lotISOToDate_(d));
    var md=d.slice(5);
    return THAI_MOVED_ON.indexOf(md)>=0 || (THAI_MOVED_OFF.indexOf(md)<0 && /-(01|16)$/.test(d));
  };
}
function ccbFind_(valid,start,step){
  for(var i=1;i<=60;i++){var d=lotISOShift_(start,i*step);if(valid(d))return d;}
  throw Error('calendar');
}
function ccbClosed_(k,d){
  var now=Utilities.formatDate(new Date(),'Asia/Bangkok','yyyy-MM-dd HH:mm');
  return now>=d+(k==='thai'?' 15:30':' 20:30');
}
function ccbRecord_(k,d,first){
  var ps=PropertiesService.getScriptProperties(), key='CCB:'+CCB_VERSION+':'+k+':'+d;
  var old=ps.getProperty(key);
  if(old)return JSON.parse(old);
  if(!first||ccbClosed_(k,d))return null;
  first.at=new Date().toISOString();first.version=CCB_VERSION;
  ps.setProperty(key,JSON.stringify(first));return first;
}
function ccbReport_(k,d,action,arg,data,valid,n,today){
  var thai=k==='thai', rows=data.rows, last=rows[rows.length-1], count=thai?6:3;
  var head=(thai?'หวยไทยB':'หวยลาวB')+' · '+ccbLabel_(d)+' · ';
  function msg(status,body,used){
    return head+status+'\n'+body+'\nใช้ '+(used||0)+'/'+rows.length+' งวด · ล่าสุด '+(last?ccbLabel_(last.d):'–')+
      '\n'+(thai?'Thai_Lottery · ท้ายรางวัลที่ 1':'Lao_Lottery')+' · B '+CCB_VERSION+
      '\nคะแนนใช้จัดอันดับ ยังไม่ยืนยันว่าแม่นกว่าสุ่ม';
  }
  if(!(n>=3 && n%3===0))return msg('ตั้งค่าผิด','ช่วงต้องหาร 3 ลงตัว');
  if(action==='stats'){
    var lim=arg||n, a=rows.slice(-lim), freq={};
    a.forEach(function(r){var t=r.four.slice(-2);freq[t]=(freq[t]||0)+1;});
    return msg('สถิติย้อนหลัง','ท้าย 2 ที่พบบ่อย (เลข × ครั้ง)\n'+Object.keys(freq).sort(function(a,b){return freq[b]-freq[a]||a-b;}).slice(0,10).map(function(t){return t+' × '+freq[t];}).join(' · ')+(a.length<lim?'\nขาด '+(lim-a.length)+' งวด':''),a.length);
  }
  var fingerprint=ccbHash_(JSON.stringify([CCB_VERSION,k,d,n,rows]));
  if(action==='back'){
    if(rows.length<=n)return msg('จำลอง','ขาด '+(n+1-rows.length)+' งวด');
    var walk=ccbCached_('walk:'+fingerprint,function(){return ccbWalk_(rows,n,thai);});
    return msg('จำลองย้อนหลัง','ฝึกทีละ '+n+' งวด · เข้า/ทดสอบ · สุ่มเฉลี่ยต่องวด\n'+Object.keys(walk).map(function(d){
      var x=walk[d];return d+' ตัว '+x.hits+'/'+x.n+' · '+(x.k/x.n).toFixed(2)+'/10^'+d;
    }).join('\n')+'\nแยกระดับ ไม่บวกรวม · ไม่มีประวัติการแก้ไขย้อนหลัง'+(data.bad.length?'\nเว้นข้อมูลไม่ครบ '+data.bad.length+' งวด':''),rows.length);
  }
  var actual=rows.find(function(r){return r.d===d;});
  if(actual){
    var rec=ccbRecord_(k,d);
    var nums=rec?rec.nums:[];
    var hits=[2,3,4,6].filter(function(l){return (l!==6||actual.six)&&nums.some(function(v){return v.length>=l&&v.slice(-l)===(actual.six||actual.four).slice(-l);});});
    return msg('ออกแล้ว','ผลจริง '+(actual.six||actual.four)+(thai&&!actual.six?' (ขาด 2 หลักหน้า)':'')+
      (rec?'\nคัดครั้งแรก '+Utilities.formatDate(new Date(rec.at),'Asia/Bangkok','dd/MM HH:mm')+'\n'+nums.join(' ')+'\nตรง '+(hits.join(', ')||'ไม่มี'):'\nไม่มีผลคัดก่อนออก'),rec&&rec.n);
  }
  if(!valid(d))return msg('ไม่มีงวด','กดงวดถัดไป');
  if(ccbClosed_(k,d))return msg('ปิดคัดแล้ว','ยังไม่มีผลยืนยัน ไม่คัดย้อนหลัง');
  var prev=ccbFind_(valid,d,-1);
  if(data.bad.indexOf(d)>=0||data.bad.indexOf(prev)>=0)return msg('ข้อมูลขัดแย้ง','ตรวจงวด '+ccbLabel_(data.bad.indexOf(d)>=0?d:prev));
  if(!last||last.d!==prev||last.d>today)return msg('พักคัด','ต้องมีผลยืนยันงวด '+ccbLabel_(prev));
  if(rows.length<n)return msg('ข้อมูลไม่พอ','ขาด '+(n-rows.length)+' งวด');
  var train=rows.slice(-n), bad=data.bad.filter(function(t){return t>=train[0].d&&t<d;});
  if(bad.length)return msg('พักคัด','ตรวจงวด '+ccbLabel_(bad[0]));
  var why=action==='why'&&arg?String(arg).slice(-4):'';
  var rank=ccbCached_('rank:'+fingerprint+':'+why,function(){return ccbRank_(train,thai,why);});
  var top=rank.top, final=top.slice(0,count);
  if(thai&&rank.full)final=final.filter(function(x){return x.six;});
  if(ccbClosed_(k,d))return msg('ปิดคัดแล้ว','รอผลยืนยัน');
  var first=ccbRecord_(k,d,{n:n,hash:fingerprint,nums:final.map(function(x){return x.six||x.four;})});
  if(!first)return msg('ปิดคัดแล้ว','รอผลยืนยัน');
  var list=action==='top'?top:action==='two'?final.slice(0,2):final;
  var label=action==='top'?'10 อันดับ':'เลขคัด B · '+list.length+' ชุด';
  var body='<b>'+label+'</b> · เรียงตามคะแนน\n'+list.map(function(x,i){
    return (i+1)+'. <code>'+(x.six||x.four)+'</code> · '+x.score.toFixed(2)+'/90';
  }).join('\n');
  if(action!=='top'){
    body+='\nท้าย 3  <code>'+list.map(function(x){return x.four.slice(-3);}).join(' ')+'</code>'+
      '\nท้าย 2  <code>'+list.map(function(x){return x.four.slice(-2);}).join(' ')+'</code>';
  }
  if(thai)body+=rank.full?'\nจับคู่หน้าตามอันดับ (ทดลอง) · คะแนนท้าย 4 เท่านั้น'+(rank.heads<10?'\nคู่หน้ามี '+rank.heads+' คู่':''):'\nขาด 2 หลักหน้า '+train.filter(function(r){return !r.six;}).length+' งวด · แสดงท้าย 4 เท่านั้น';
  body+='\nท้าย 4 เคยออกแล้ว '+top.filter(function(x){return x.seen;}).length+'/10';
  if(action==='why'){
    var z=rank.detail;
    body+='\n'+rank.why+' '+rank.reason+' '+z.score.toFixed(2)+'/90\n'+['F','P','G','S','T','C'].map(function(a,i){return a+' '+z.parts[i].toFixed(2);}).join(' · ')+
      '\nความถี่ A B C D = '+z.freq.slice(0,4).join(' ')+' · กลุ่ม '+z.freq[10]+' · ท้าย 3/2 '+z.freq[11]+'/'+z.freq[12]+'\nไม่ซ้ำกลุ่มหรือท้าย 2';
    if(String(arg).length===6)body+='\n'+arg+(top.some(function(x){return x.six===arg;})?' อยู่ในสิบอันดับ':' ไม่พบคู่ตรงในสิบอันดับ');
  }
  body+='\n'+ccbOddsText_(rows,n,list);
  if(first.hash!==fingerprint)body+='\nข้อมูลเปลี่ยน วัดผลจากชุดแรกเท่านั้น';
  return msg('ก่อนออก',body,n);
}
function ccbRoute_(chat,user,text,cb){
  var m=cb?/^ccb:(thai|lao):([a-z]+):(\d{4}-\d\d-\d\d):(\d+)$/.exec(cb.data||''):
    /^หวย\s*(ไทย|ลาว)\s*b(?=\s|$)(.*)$/i.exec(text);
  if(!m)return false;
  if(!user||(+chat>0 && String(chat)!==user)||String(chat)!==String(tgChat_())||(cb&&m[4]!==user))return true;
  var k=cb?m[1]:m[1]==='ไทย'?'thai':'lao';
  try{
    if(cb)tgApi_('answerCallbackQuery',{callback_query_id:cb.id});
    var cfg=ccbConfig_(k), a=cb?m[2]:'final',arg='', rest=cb?'':m[2].trim();
    if(a==='home'){tgSend_(chat,TG_MENU_);return true;}
    if(!cfg.on){tgSend_(chat,'เมนูนี้ปิดอยู่');return true;}
    var stats=/ย้อนหลัง\s*(\d+)/.exec(rest),num=/(\d{6}|\d{4})$/.exec(rest);
    if(/ทดสอบย้อนหลัง/.test(rest))a='back';
    else if(/ย้อนหลัง/.test(rest)){a='stats';arg=stats?+stats[1]:0;}
    else if(/เหตุผล|ทำไม/.test(rest)){a='why';arg=num?num[1]:'';}
    else if(/งวดก่อน/.test(rest))a='prev';
    else if(/10\s*อันดับ/.test(rest))a='top';
    else if(/2\s*ชุด/.test(rest))a='two';
    var today=lotTodayISO_(), valid=ccbCalendar_(k), data=ccbRows_(k);
    var d=cb?ccbDay_(m[3]):today;
    var pick=['final','top','two','why'].indexOf(a)>=0;
    if(!cb && pick && !/วันนี้/.test(rest)){
      if(/งวดหน้า|งวดถัดไป/.test(rest)||!valid(today)||ccbClosed_(k,today)||
         data.rows.some(function(r){return r.d===today;}))d=ccbFind_(valid,today,1);
    }
    if(a==='prev'&&!cb)d=ccbFind_(valid,today,-1);
    var next=ccbFind_(valid,d,1), prev=ccbFind_(valid,d,-1);
    function btn(label,action,date){return {text:label,callback_data:['ccb',k,action,date||d,user].join(':')};}
    var body=ccbReport_(k,d,a,arg,data,valid,cfg.n,today);
    var target=d;
    if(!valid(d)||ccbClosed_(k,d)||data.rows.some(function(r){return r.d===d;}))target=next;
    var buttons=[[btn('เลขคัด B · '+ccbLabel_(target).slice(0,5),'final',target),btn('เน้น 2 ชุด','two',target)],
      [btn('ดู 10 อันดับ','top',target),btn('ทำไมเลือกชุดนี้','why',target)],
      [btn('สถิติย้อนหลัง','stats'),btn('ทดสอบย้อนหลัง','back')],
      [btn('ตรวจผลงวดก่อน','prev',prev),btn('กลับเมนูหลัก','home')]];
    if(target===d && d<=today)buttons.push([btn('งวดถัดไป','final',next)]);
    var res=tgApi_('sendMessage',{chat_id:chat,text:body,parse_mode:'HTML',reply_markup:{inline_keyboard:buttons}});
    if(!res.ok)tgSend_(chat,body.replace(/<\/?code>/g,''));
  }catch(e){tgSend_(chat,'CC Lottery B ตรวจวันที่หรือข้อมูลไม่สำเร็จ พักคัดก่อนครับ');}
  return true;
}
