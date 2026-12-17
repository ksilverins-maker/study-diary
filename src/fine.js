/* ---------- 벌금 계산 ---------- */
function judge(uid,d,F=ZR,start=joined(uid)){
  const r=rec(uid,d),g=goals(uid),t=today(),f=[];
  if(d>t)return{done:false,f};
  if(r?.pass)return{done:true,f,pass:true};
  const late=r&&g.wakeBy&&r.wake&&r.wake>g.wakeBy?mins(r.wake)-mins(g.wakeBy):0;
  if(!r||(!r.wake&&!r.plan?.length&&!r.photo&&!night(r))){
    if(d<t&&g.missFine&&d>=start)f.push({k:'미기록',a:F.fMiss,w:'기록 없음'});
    return{done:f.length>0,f,empty:true};
  }
  if(late>0)f.push({k:'기상',a:r10(F.fWake+Math.floor(late/10)*F.fWake10),w:`${late}분 늦음`});
  if(d===t&&!night(r))return{done:false,f,pending:true};
  const sh=g.studyMin-(r.study||0);if(sh>0)f.push({k:'공부시간',a:r10(sh/60*F.fStudy),w:`${hm(sh)} 부족`});
  const miss=(r.plan?.filter(p=>!p.d).length||0)+(r.photo&&!r.photoOk?1:0);if(g.planAll&&miss)f.push({k:'계획',a:miss*F.fPlan,w:`${miss}개 못 지킴`});
  return{done:true,f};
}
/* 주간·월간: 기록 시작 전 날과 면제권 쓴 날만큼 목표를 줄여 계산 */
function period(uid,a,b,target,rate,j=joined(uid)){
  const t=today();let len=0,act=0,study=0;
  for(let d=a;d<=b;d=addD(d,1)){len++;if(d<j)continue;const r=rec(uid,d);if(!r?.pass)act++;if(d<=t)study+=r?.study||0}
  const tgt=Math.round(target*act/len),over=b<t,sh=tgt-study;
  return{study,tgt,over,a:target&&over&&sh>0?r10(sh/60*rate):0,sh};
}
const passesUsed=(uid,ym)=>Object.entries(S.days[uid]||{}).filter(([d,r])=>r.pass&&d.startsWith(ym)).length;
function totals(uid,F=ZR,j=joined(uid)){
  const t=today(),g=goals(uid);let study=0,streak=0;const cats={};
  const add=(k,a)=>{if(a)cats[k]=(cats[k]||0)+a};
  for(const[d,r]of Object.entries(S.days[uid]||{}))if(d<=t)study+=r.study||0;
  for(let d=j;d<=t;d=addD(d,1))for(const x of judge(uid,d,F,j).f)add(x.k,x.a);
  for(let w=wkStart(j);w<=t;w=addD(w,7))add('주간 목표',period(uid,w,addD(w,6),g.weekMin,F.fWeek,j).a);
  for(let m=j.slice(0,8)+'01';m<=t;m=addD(monthEnd(m),1))add('월간 목표',period(uid,m,monthEnd(m),g.monthMin,F.fMonth,j).a);
  let d=rec(uid,t)?t:addD(t,-1);while(rec(uid,d)){streak++;d=addD(d,-1)}
  const ws=wkStart(t),ms=t.slice(0,8)+'01';
  return{study,streak,cats,fine:Object.values(cats).reduce((a,b)=>a+b,0),
    week:period(uid,ws,addD(ws,6),g.weekMin,F.fWeek),month:period(uid,ms,monthEnd(ms),g.monthMin,F.fMonth),
    passLeft:Math.max(0,R(uid).passes-passesUsed(uid,t.slice(0,7)))};
}
/* ---------- 벌금 카테고리 ---------- */
const AMT=['fWake','fWake10','fStudy','fPlan','fMiss','fWeek','fMonth'];
const ZR=Object.fromEntries(AMT.map(k=>[k,0]));
const gOn=(g,k)=>!g.items||g.items.includes(k)||(k==='fWake10'&&g.items.includes('fWake'));
const gRules=g=>Object.fromEntries(AMT.map(k=>[k,gOn(g,k)?Math.max(0,+(g.rules?.[k]??RDEF[k])||0):0]));
const gStart=(g,uid)=>{const j=joined(uid),s=g.since?.[uid]||j;return s>j?s:j};
const grpsOf=uid=>Object.entries(S.groups).filter(([,g])=>g.members?.includes(uid)).map(([id,g])=>({id,...g}));
/* 내가 볼 수 있는 모든 카테고리의 벌금을 합쳐서 하루 판정 */
function judgeAll(uid,d){
  const base=judge(uid,d),m={};
  for(const x of base.f)m[x.k]={...x,a:0};
  for(const g of grpsOf(uid)){const st=gStart(g,uid);if(d<st)continue;for(const x of judge(uid,d,gRules(g),st).f)if(m[x.k])m[x.k].a+=x.a}
  return{...base,f:Object.values(m)};
}
function totalsAll(uid){
  const T=totals(uid);T.cats={};T.fine=0;
  for(const g of grpsOf(uid)){const x=totals(uid,gRules(g),gStart(g,uid));for(const[k,a]of Object.entries(x.cats))T.cats[k]=(T.cats[k]||0)+a;T.fine+=x.fine}
  return T;
}

