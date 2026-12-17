/* ---------- 벌금 계산 ---------- */
function judge(uid,d){
  const r=rec(uid,d),g=goals(uid),t=today(),F=R(uid),f=[];
  if(d>t)return{done:false,f};
  if(r?.pass)return{done:true,f,pass:true};
  const late=r&&g.wakeBy&&r.wake&&r.wake>g.wakeBy?mins(r.wake)-mins(g.wakeBy):0;
  if(!r||(!r.wake&&!r.plan?.length&&!night(r))){
    if(d<t&&g.missFine&&d>=joined(uid))f.push({k:'미기록',a:F.fMiss,w:'기록 없음'});
    return{done:f.length>0,f,empty:true};
  }
  if(late>0)f.push({k:'기상',a:r10(F.fWake+Math.floor(late/10)*F.fWake10),w:`${late}분 늦음`});
  if(d===t&&!night(r))return{done:false,f,pending:true};
  const sh=g.studyMin-(r.study||0);if(sh>0)f.push({k:'공부시간',a:r10(sh/60*F.fStudy),w:`${hm(sh)} 부족`});
  const miss=r.plan?.filter(p=>!p.d).length||0;if(g.planAll&&miss)f.push({k:'계획',a:miss*F.fPlan,w:`${miss}개 못 지킴`});
  return{done:true,f};
}
/* 주간·월간: 기록 시작 전 날과 면제권 쓴 날만큼 목표를 줄여 계산 */
function period(uid,a,b,target,rate){
  const t=today(),j=joined(uid);let len=0,act=0,study=0;
  for(let d=a;d<=b;d=addD(d,1)){len++;if(d<j)continue;const r=rec(uid,d);if(!r?.pass)act++;if(d<=t)study+=r?.study||0}
  const tgt=Math.round(target*act/len),over=b<t,sh=tgt-study;
  return{study,tgt,over,a:target&&over&&sh>0?r10(sh/60*rate):0,sh};
}
const passesUsed=(uid,ym)=>Object.entries(S.days[uid]||{}).filter(([d,r])=>r.pass&&d.startsWith(ym)).length;
function totals(uid){
  const t=today(),g=goals(uid),F=R(uid),j=joined(uid);let study=0,streak=0;const cats={};
  const add=(k,a)=>{if(a)cats[k]=(cats[k]||0)+a};
  for(const[d,r]of Object.entries(S.days[uid]||{}))if(d<=t)study+=r.study||0;
  for(let d=j;d<=t;d=addD(d,1))for(const x of judge(uid,d).f)add(x.k,x.a);
  for(let w=wkStart(j);w<=t;w=addD(w,7))add('주간 목표',period(uid,w,addD(w,6),g.weekMin,F.fWeek).a);
  for(let m=j.slice(0,8)+'01';m<=t;m=addD(monthEnd(m),1))add('월간 목표',period(uid,m,monthEnd(m),g.monthMin,F.fMonth).a);
  let d=rec(uid,t)?t:addD(t,-1);while(rec(uid,d)){streak++;d=addD(d,-1)}
  const ws=wkStart(t),ms=t.slice(0,8)+'01';
  return{study,streak,cats,fine:Object.values(cats).reduce((a,b)=>a+b,0),
    week:period(uid,ws,addD(ws,6),g.weekMin,F.fWeek),month:period(uid,ms,monthEnd(ms),g.monthMin,F.fMonth),
    passLeft:Math.max(0,F.passes-passesUsed(uid,t.slice(0,7)))};
}

