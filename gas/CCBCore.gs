// CC Lottery B 1.0 — pure scoring and walk-forward evaluation.
var CCB_VERSION = '1.0', ccbFeatures_;
function ccbFeatures() {
  if (ccbFeatures_) return ccbFeatures_;
  var groups = {}, count = 0;
  return ccbFeatures_ = Array.from({length:10000}, function(_,i) {
    var s = ('0000'+i).slice(-4), a=+s[0], b=+s[1], c=+s[2], d=+s[3];
    var key = s.split('').sort().join('');
    if (groups[key] === undefined) groups[key] = count++;
    return {s:s, key:key, x:[a,b,c,d,a*10+b,a*10+c,a*10+d,b*10+c,b*10+d,c*10+d,
      groups[key],i%1000,i%100,a+b+c+d]};
  });
}
function ccbModel_(rows) {
  var pool=ccbFeatures(), counts=[], max=[], fronts={}, seen={};
  for(var j=0;j<26;j++){ counts.push(new Uint32Array(1000)); max.push(0); }
  rows.forEach(function(r,i){
    var x=pool[+r.four].x;
    seen[r.four]=true;
    if(r.six){var p=r.six.slice(0,2); fronts[p]=(fronts[p]||0)+1;}
    for(var j=0;j<18;j++){
      var k=j<14?j:j+4*Math.floor(3*i/rows.length);
      var n=++counts[k][x[j<14?j:j-14]];
      if(n>max[k]) max[k]=n;
    }
  });
  var t=counts.map(function(a,k){return Float64Array.from(a,function(n){return n/max[k];});});
  function score(f,detail){
    var x=f.x;
    function pos(j){return (t[j][x[0]]+t[j+1][x[1]]+t[j+2][x[2]]+t[j+3][x[3]])/4;}
    var F=pos(0), P=0;
    for(var j=4;j<10;j++) P+=t[j][x[j]];
    P/=6;
    var G=t[10][x[10]], S=(t[11][x[11]]+t[12][x[12]])/2, T=t[13][x[13]], C=Math.min(pos(14),pos(18),pos(22));
    var total=15*F+20*P+20*G+15*S+10*T+10*C;
    if(!detail) return total;
    return {parts:[15*F,20*P,20*G,15*S,10*T,10*C],freq:x.map(function(v,j){return counts[j][v];}),score:total};
  }
  return {score:score,seen:seen,heads:Object.keys(fronts).sort(function(a,b){return fronts[b]-fronts[a]||a-b;})};
}
function ccbRank_(rows,thai,why) {
  if(!rows.length || rows.length%3) throw Error('window');
  var m=ccbModel_(rows), pool=ccbFeatures(), scores=new Float64Array(10000), order=[];
  for(var i=0;i<10000;i++){scores[i]=m.score(pool[i]);order.push(i);}
  order.sort(function(a,b){return scores[b]-scores[a]||a-b;});
  var full=thai && rows.every(function(r){return !!r.six;}), groups={}, tails={}, top=[], reason='';
  for(var j=0;j<order.length;j++){
    var f=pool[order[j]], cd=f.s.slice(-2);
    var skip=groups[f.key]?'กลุ่มซ้ำ':tails[cd]?'ท้าย 2 ซ้ำ':top.length===10?'เกิน 10 อันดับ':'ผ่าน';
    if(skip==='ผ่าน'){
      var head=full?m.heads[top.length]:'';
      top.push({four:f.s,six:head?head+f.s:'',score:scores[order[j]],seen:!!m.seen[f.s]});
      groups[f.key]=tails[cd]=true;
    }
    if(f.s===why) reason=skip;
    if(top.length===10 && (!why||reason)) break;
  }
  var target=why||top[0].four;
  return {top:top,full:full,heads:m.heads.length,why:target,reason:reason||'ผ่าน',detail:m.score(pool[+target],true)};
}
function ccbFinal_(rank,thai){
  var list=rank.top.slice(0,thai?6:3);
  return thai&&rank.full?list.filter(function(x){return x.six;}):list;
}
function ccbWalk_(rows,n,thai) {
  var result={};
  for(var i=n;i<rows.length;i++){
    var top=ccbFinal_(ccbRank_(rows.slice(i-n,i),thai),thai);
    (thai?[2,3,4,6]:[2,3,4]).forEach(function(d){
      var field=d===6?'six':'four', actual=rows[i][field];
      if(!actual)return;
      var nums=new Set(top.filter(function(r){return r[field];}).map(function(r){return r[field].slice(-d);}));
      if(!nums.size)return;
      var z=result[d]||(result[d]={hits:0,n:0,k:0});
      z.n++; z.k+=nums.size; if(nums.has(actual.slice(-d)))z.hits++;
    });
  }
  return result;
}
