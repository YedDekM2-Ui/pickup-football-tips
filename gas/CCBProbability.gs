// Combinatorial Condensation: prequential evaluation of exact four-digit probabilities.
// Ratios relative to 1/10000. Each component is normalized on the full space.
function ccbDistributions_(train) {
  var n=train.length;
  if(!n)throw Error('empty sample');
  var digits=[{},{},{},{}], pairs=[{},{},{}], group={};
  function inc(t,s){t[s]=(t[s]||0)+1;}
  function key(s){return s.split('').sort().join('');}
  function size(s){
    var seen={}, v=24;
    for(var i=0;i<4;i++){inc(seen,s[i]);v/=seen[s[i]];}
    return v;
  }
  train.forEach(function(r){
    var s=r.four;
    if(!/^\d{4}$/.test(s))throw Error('width');
    for(var j=0;j<4;j++)inc(digits[j],s[j]);
    for(var h=0;h<3;h++)inc(pairs[h],s[h]+s[3]);
    inc(group,key(s));
  });
  return function(s){
    var pos=1,pair=0;
    for(var i=0;i<4;i++)pos*=10*((digits[i][s[i]]||0)+10)/(n+100);
    for(var h=0;h<3;h++)pair+=100*((pairs[h][s[h]+s[3]]||0)+3)/(n+300)/3;
    // Each unordered group gets prior mass proportional to its permutation count.
    var g=(10000*(group[key(s)]||0)/size(s)+1000)/(n+1000);
    return [pos,pair,g,(pos+pair+g+3)/6];
  };
}
function ccbEvidence_(rows,n){
  var names=['ตำแหน่ง','คู่กับหลักหน่วย','กลุ่มเลข','ผสม'], sums=[0,0,0,0];
  if(rows.length-n<60)return {model:-1,tested:0};
  var split=n+Math.floor((rows.length-n)*2/3),chosen=-1, log=0;
  for(var i=n;i<rows.length;i++){
    if(i===split)chosen=sums.indexOf(Math.max.apply(null,sums));
    var ratios=ccbDistributions_(rows.slice(i-n,i))(rows[i].four);
    if(i<split)ratios.forEach(function(x,j){sums[j]+=Math.log(x);});
    else log+=Math.log(ratios[chosen]);
  }
  // A fixed one-time holdout gate, not a guarantee of future performance.
  return {model:log>=Math.log(20)?chosen:-1,name:names[chosen],tested:rows.length-split,
    gain:log/(rows.length-split),split:split,validation:sums};
}
function ccbOddsText_(rows,n,list){
  var result=ccbEvidence_(rows,n), k=new Set(list.map(function(x){return x.four;})).size;
  var text='ท้าย 4 ตรง '+k+' ชุด · ถ้าสุ่มเท่า ๆ กัน '+(k/100).toFixed(2)+'%';
  if(!result.tested)return text+'\nประวัติยังไม่พอทดสอบแบบแยกงวด';
  if(result.model<0)return text+'\nทดสอบ '+result.tested+' งวด · ยังไม่พบความได้เปรียบชัดเจน';
  var predict=ccbDistributions_(rows.slice(-n));
  var mass=list.reduce(function(sum,x){return sum+predict(x.four)[result.model];},0);
  return text+'\nประมาณจากโมเดล'+result.name+' '+(mass/100).toFixed(3)+'% · ทดสอบ '+result.tested+' งวด';
}
