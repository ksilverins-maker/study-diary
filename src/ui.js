/* ---------- 메인 ---------- */
function renderHome(){
  const t=today(),x=pd(t);
  $('#h-date').textContent=`${x.getMonth()+1}월 ${x.getDate()}일 ${WD[x.getDay()]}요일`;
  if(!prof)return;
  const dd=prof.dday?.date,tt=prof.dday?.title;
  if(dd){const n=Math.round((pd(dd)-pd(t))/864e5);$('#ddn').textContent=n===0?'D-DAY':n>0?'D-'+n:'D+'+(-n);
    $('#ddt').textContent=(tt||'디데이')+(n>0?'까지':'');$('#ddd').textContent=`${pd(dd).getFullYear()}년 ${fmtD(dd)}`}
  const r=rec(me,t)||blank(),j=judgeAll(me,t),g=goals(me),dn=r.plan.filter(p=>p.d).length;
  const pct=Math.min(100,Math.round((r.study||0)/(g.studyMin||1)*100));
  $('#rg').style.strokeDashoffset=201*(1-pct/100);$('#rgp').textContent=pct+'%';
  $('#tc-h').innerHTML=`오늘 공부 ${hm(r.study||0)} <span>/ ${hm(g.studyMin)}</span>`;
  $('#hres').textContent=j.pass?'오늘은 면제권을 썼어요':j.done?(j.f.length?`오늘 벌금 ${won(sum(j.f))}`:'오늘 목표 모두 달성!'):j.f.length?`늦잠 벌금 ${won(sum(j.f))}`:'';
  $('#hres').style.color=j.f.length?'var(--hot)':'var(--blue)';
  $('#h-go').textContent='기록하기';
  $('#h-fine').textContent=grpsOf(me).length?'누적 '+won(totalsAll(me).fine):'카테고리 만들기';
  const wg=(S.weeks[me]?.[wkStart(t)]?.goals)||[];
  $('#h-wk').textContent=wg.length?`${wg.filter(x=>x.d).length}/${wg.length} 달성`:'목표 세우기';
  const f=mates(),q=incoming().length;
  $('#h-frs').innerHTML=(f.length?`친구 ${f.length}명`:'친구 추가하기')+(q?`<span class="badge">${q}</span>`:'');
}

/* ---------- 통계 ---------- */
function statsHTML(uid){
  const T=totalsAll(uid),g=goals(uid),cats=Object.entries(T.cats);
  const pb=(p,on)=>on?`<div class="bar"><i style="width:${Math.min(100,Math.round(p.study/(p.tgt||1)*100))}%"></i></div><span class="note">목표 ${hm(p.tgt)}${p.sh>0?` · ${hm(p.sh)} 남음`:' · 달성!'}</span>`:'<span class="note">목표 미설정</span>';
  return `<div class="stat wide hero"><b>${esc(nameOf(uid))}의 누적 공부시간</b><div class="num" style="font-size:34px">${hm(T.study)}</div></div>
   <div class="stat"><b>이번 주 공부</b><div class="num">${hm(T.week.study)}</div>${pb(T.week,g.weekMin)}</div>
   <div class="stat"><b>이번 달 공부</b><div class="num">${hm(T.month.study)}</div>${pb(T.month,g.monthMin)}</div>
   <div class="stat fine wide"><b>누적 벌금</b><div class="num">${won(T.fine)}</div>${cats.length?`<p class="note" style="margin:6px 0 0">${cats.map(([k,a])=>`${k} ${won(a)}`).join(' · ')}</p>`:''}</div>
   <div class="stat"><b>연속 기록</b><div class="num">${T.streak}일</div></div>
   <div class="stat"><b>이번 달 면제권</b><div class="num">${T.passLeft}장 남음</div></div>
   <div class="stat wide"><b>목표</b><p style="margin:6px 0 0;font-weight:600">${esc(g.wakeBy||'—')} 기상 · 하루 ${hm(g.studyMin)}${g.weekMin?` · 주 ${hm(g.weekMin)}`:''}${g.monthMin?` · 월 ${hm(g.monthMin)}`:''}</p></div>`;
}

/* ---------- 하루 요약 (달력·친구용) ---------- */
function dayHTML(uid,d){
  const r=rec(uid,d),j=judgeAll(uid,d);
  if(!r)return `<p class="note">${j.f.length?`기록이 없어요 · 벌금 ${won(sum(j.f))}`:'이 날은 기록이 없어요'}</p>`;
  return `<dl class="kv"><dt>기상</dt><dd>${esc(r.wake||'—')}</dd><dt>공부</dt><dd>${r.study!=null?hm(r.study):'—'}</dd><dt>만족도</dt><dd>${r.sat!=null?r.sat+'%':'—'}</dd><dt>한 줄 후기</dt><dd>${esc(r.review||'—')}</dd><dt>벌금</dt><dd class="f">${j.pass?'면제권':j.done?won(sum(j.f)):'판정 전'}</dd></dl>
   ${r.plan.length?`<p style="margin:12px 0 0;font-weight:600">계획 ${r.plan.filter(p=>p.d).length}/${r.plan.length}</p><ul class="plist">${r.plan.map(p=>`<li class="${p.d?'d':''}"><i>${p.d?'✓':''}</i><span>${esc(p.t)}</span></li>`).join('')}</ul>`:''}
   ${ttCount(r)?`<p style="margin:12px 0 6px;font-weight:600">집중 시간표 · ${hm(ttCount(r)*10)}</p>${ttHTML(r,false)}`:''}
   ${r.photo?`<p style="margin:12px 0 0;font-weight:600">플래너 사진 ${night(r)?(r.photoOk?'· 다 지켰어요 ✓':'· 다 못 지켰어요'):''}</p>${photoBox(uid,d,false)}`:''}`;
}

/* ---------- 집중 시간표 (5시~새벽 2시, 한 칸 10분) ---------- */
const TT0=5,TTN=21;
const ttS=r=>!r?.tt?'':r.tt0===5?r.tt:'0'.repeat(12)+r.tt;  /* 예전 기록(7시 시작)은 두 줄 밀어서 */
const ttCount=r=>ttS(r).split('1').length-1;
function ttHTML(r,edit){
  const s=ttS(r);let a=0,b=TTN-1;
  if(!edit){while(a<b&&!s.slice(a*6,a*6+6).includes('1'))a++;while(b>a&&!s.slice(b*6,b*6+6).includes('1'))b--}
  let h='';
  for(let i=a;i<=b;i++){h+=`<b class="tth">${(TT0+i)%24}</b>`;for(let k=0;k<6;k++){const n=i*6+k;h+=`<i class="${s[n]==='1'?'on':''}" data-t="${n}"></i>`}}
  return `<div class="tt${edit?' ed':''}"${edit?' id="tt"':''}>${h}</div>`;
}

/* ---------- 플래너 사진 ---------- */
function photoBox(uid,d,edit){
  const r=rec(uid,d),ph=r?.photo?photoOf(uid,d):null;
  const img=ph&&ph!=='none'&&ph!=='loading'?`<button type="button" class="phwrap" data-zoom="1"><img class="ph" src="${ph}" alt="플래너 사진"></button>`:ph==='loading'?'<p class="note">사진 불러오는 중…</p>':'';
  if(!edit)return img;
  return `<div class="phbox">${img}<label class="phbtn">${r?.photo?'사진 바꾸기':'📷 플래너 사진 올리기'}<input type="file" id="phf" accept="image/*" hidden></label>${r?.photo?'<button type="button" id="phdel" class="phdel">사진 지우기</button>':''}<p class="note" id="phmsg" style="margin:6px 0 0"></p></div>`;
}

/* 결과: 핵심만 크게, 나머지는 눌러서 */
function resultHTML(d,r){
  const j=judgeAll(me,d),tot=sum(j.f),fk=k=>j.f.filter(x=>x.k===k),g=goals(me);
  const left=Math.max(0,R(me).passes-passesUsed(me,d.slice(0,7)));
  const tile=(step,lab,val,ks,ok)=>{const xs=ks.flatMap(fk),a=sum(xs);
    return `<button class="rt${xs.length?' bad':ok?' ok':''}" data-step="${step}"><small>${lab}</small><b>${val}</b><em>${xs.length?(a?'-'+won(a):esc(xs[0].w)):ok?'✓':'&nbsp;'}</em></button>`};
  const pl=r.plan.length,pd_=r.plan.filter(p=>p.d).length;
  const planVal=pl?`${pd_}/${pl}`:r.photo?(r.photoOk?'사진 ✓':'사진'):'—';
  let hero;
  if(r.pass)hero=`<div class="rhero"><small>${fmtD(d)}</small><b>쉬는 날</b><span>면제권을 써서 벌금이 없어요</span></div>`;
  else if(!j.done)hero=`<div class="rhero"><small>${fmtD(d)}</small><b>기록 중</b><span>공부 후 기록을 마치면 결과가 나와요</span></div>`;
  else if(j.f.length)hero=`<div class="rhero bad"><small>${fmtD(d)} 벌금</small><b>${tot?won(tot):'목표 미달'}</b><span>${tot?'아래에서 어디서 생겼는지 볼 수 있어요':grpsOf(me).length?'':'벌금 카테고리에 들어가면 벌금이 쌓여요'}</span></div>`;
  else hero=`<div class="rhero good"><small>${fmtD(d)}</small><b>목표 달성!</b><span>벌금 없음</span></div>`;
  return `${hero}
   ${r.pass?'':`<div class="rgrid">
     ${tile(0,'기상',esc(r.wake||'—'),['기상'],!!r.wake)}
     ${tile(3,'공부',r.study!=null?hm(r.study):'—',['공부시간'],r.study!=null&&r.study>=g.studyMin)}
     ${tile(4,'계획',planVal,['계획'],(pl||r.photo)&&night(r))}
     ${tile(5,'만족도 · 후기',r.sat!=null?r.sat+'%':'—',[],r.sat!=null||!!r.review)}
   </div><p class="note" style="text-align:center;margin:10px 0 0">칸을 누르면 고칠 수 있어요</p>`}
   <button class="go" data-go="home" style="width:100%;margin-top:18px">홈으로</button>
   <div class="psrow"><button id="ps" class="link">${r.pass?'면제권 취소하기':`이 날 면제권 쓰기 · 남은 ${left}장`}</button><span class="note"></span></div>`;
}
/* ---------- 기록 (한 단계씩) ---------- */
/* 0 기상 · 1 계획 세우기 · 2 공부 전 끝 · 3 공부 시간 · 4 계획 체크 · 5 한 줄 후기 · 6 결과 */
const STEPS=['기상','계획','','공부','체크','후기'];
function autoStep(r){return r.pass?6:!r.wake?0:!r.plan.length&&!r.photo&&!night(r)?1:!night(r)?2:6}
function resHTML(uid,d){
  const j=judgeAll(uid,d),r=rec(uid,d)||blank(),list=j.f.map(x=>`${x.k} ${esc(x.w)} ${won(x.a)}`).join(' · ');
  let h='';
  if(j.pass)h=`<div class="res good">면제권을 쓴 날이에요. 벌금 없음</div>`;
  else if(j.done)h=j.f.length?(sum(j.f)?`<div class="res bad">벌금 ${won(sum(j.f))} — ${list}</div>`:`<div class="res bad">목표를 다 못 채웠어요 — ${j.f.map(x=>`${x.k} ${esc(x.w)}`).join(' · ')}${grpsOf(uid).length?'':'<br><small>벌금 카테고리에 들어가면 벌금이 쌓여요</small>'}</div>`):`<div class="res good">목표 모두 달성! 벌금 없음</div>`;
  else if(j.pending&&j.f.length)h=`<div class="res bad">늦잠 벌금이 생겼어요: ${list}</div>`;
  if(uid===me&&d<=today()){const left=Math.max(0,R(me).passes-passesUsed(me,d.slice(0,7)));
    h+=`<div class="row" style="margin-top:12px"><button id="ps" style="${r.pass?'background:var(--btn);color:#fff':''}">${r.pass?'면제권 취소':'이 날 면제권 쓰기'}</button><span class="note">${+d.slice(5,7)}월 남은 면제권 ${left}장</span></div>`}
  return h;
}
function renderEd(){
  const uid=S.view||me,d=S.date,mine=!!me&&!!prof&&uid===me,r=rec(uid,d)||blank(),g=goals(uid),isT=d===today();
  const title=isT?(mine?'오늘의 기록':`${esc(nameOf(uid))}의 오늘`):fmtD(d)+' 기록';
  if(!mine){$('#ed').innerHTML=`<h2 style="font-size:22px">${title}</h2><p class="sub">${pd(d).getFullYear()}년 ${fmtD(d)} · ${esc(nameOf(uid))}</p>${dayHTML(uid,d)}${resHTML(uid,d)}`;return}
  if(S.step==null||S.stepDate!==d){S.step=autoStep(r);S.stepDate=d}
  const st=S.step,done=r.plan.filter(p=>p.d).length,sm=r.study==null?'':r.study;
  const bar=`<div class="sbar">${[0,1,3,4,5].map(k=>`<span class="${k<=st&&st!==6||st===6?'on':''}"><i>${STEPS[k]}</i></span>`).join('')}</div>`;
  const nav=(prev,next,label)=>`<div class="navb">${prev!=null?`<button data-step="${prev}">이전</button>`:'<span></span>'}<button class="go" data-step="${next}">${label||'다음'}</button></div>`;
  let body='';
  if(st===0)body=`<p class="kicker">공부 전</p><h2 class="q">몇 시에 일어났나요?</h2><p class="sub">목표 ${esc(g.wakeBy||'—')}까지 기상</p>
    <input type="time" id="wk" class="big" value="${esc(r.wake)}"><button id="now" style="width:100%;margin-top:10px">지금 일어났어요</button>
    ${r.wake&&g.wakeBy&&r.wake>g.wakeBy?`<p class="msg bad">목표보다 ${mins(r.wake)-mins(g.wakeBy)}분 늦었어요</p>`:''}${nav(null,1,r.wake?'다음':'건너뛰기')}`;
  else if(st===1)body=`<p class="kicker">공부 전</p><h2 class="q">오늘은 무엇을 공부할까요?</h2><p class="sub">직접 적거나, 플래너 사진을 올려요 (둘 다 해도 돼요)</p>
    <ul class="plan" id="pl">${r.plan.map((p,i)=>`<li><span class="no">${i+1}</span><input type="text" data-i="${i}" value="${esc(p.t)}" aria-label="계획 ${i+1}"><button class="x" data-del="${i}" aria-label="삭제">×</button></li>`).join('')}</ul>
    <div class="add"><input type="text" id="np" placeholder="예: 수학 기출 30문제" maxlength="60"><button class="go" id="ad">추가</button></div>
    ${photoBox(me,d,true)}${nav(0,night(r)?6:2,'공부 전 기록 끝')}`;
  else if(st===2)body=`<div style="text-align:center;padding:10px 0"><div class="big-ok">☀︎</div><h2 class="q">공부 전 기록 끝!</h2><p class="sub">${r.wake?`${esc(r.wake)} 기상 · `:''}계획 ${r.plan.length}개${r.photo?' · 플래너 사진':''}<br>공부를 마치면 다시 와서 이어서 기록해요</p></div>
    ${resHTML(me,d)}<div class="navb"><button data-step="1">계획 고치기</button><button class="go" data-step="3">기록 이어하기</button></div><button data-go="home" style="width:100%;margin-top:10px;background:transparent;color:var(--mut)">홈으로</button>`;
  else if(st===3)body=`<p class="kicker">공부 후</p><h2 class="q">오늘 몇 시간 공부했나요?</h2><p class="sub">목표 ${hm(g.studyMin)}</p>
    <div class="tm big2"><input type="number" id="sh" min="0" max="24" value="${sm===''?'':Math.floor(sm/60)}" aria-label="시간" inputmode="numeric"><span>시간</span><input type="number" id="smm" min="0" max="59" step="5" value="${sm===''?'':sm%60}" aria-label="분" inputmode="numeric"><span>분</span></div>
    ${r.study!=null?`<div class="bar" style="margin-top:16px"><i style="width:${Math.min(100,Math.round(r.study/(g.studyMin||1)*100))}%"></i></div><span class="note">목표의 ${Math.round(r.study/(g.studyMin||1)*100)}%</span>`:''}
    <div class="tthd"><b>집중 시간표</b>${ttCount(r)?'<button id="ttclr">다 지우기</button>':''}</div>
    <p class="note" style="margin:0 0 8px">집중한 시간을 칸에 칠해요 · 한 칸 10분 · 칠한 만큼 공부 시간이 자동으로 들어가요</p>
    ${ttHTML(r,true)}${nav(2,4)}`;
  else if(st===4)body=`<p class="kicker">공부 후</p><h2 class="q">계획은 다 지켰나요?</h2><p class="sub">${r.plan.length||r.photo?`지킨 것을 눌러 체크해요${r.plan.length?` · ${done}/${r.plan.length}`:''}`:'오늘 세운 계획이 없어요'}</p>
    <ul class="plan chk" id="pl">${r.plan.map((p,i)=>`<li class="${p.d?'done':''}"><label><input type="checkbox" data-i="${i}"${p.d?' checked':''}><span>${esc(p.t)}</span></label></li>`).join('')}</ul>
    ${r.photo?`${photoBox(me,d,false)}<ul class="plan chk"><li class="${r.photoOk?'done':''}"><label><input type="checkbox" id="pok"${r.photoOk?' checked':''}><span>플래너 사진의 계획을 다 지켰어요</span></label></li></ul>`:''}${nav(3,5)}`;
  else if(st===5)body=`<p class="kicker">공부 후</p><h2 class="q">오늘 하루는 어땠나요?</h2>
    <div class="sat"><div class="sath"><b>오늘의 만족도</b><span id="satv">${r.sat!=null?r.sat+'%':'—'}</span></div>
    <input type="range" id="sat" min="0" max="100" step="10" value="${r.sat??50}" aria-label="만족도" style="--p:${r.sat??50}%"${r.sat==null?' class="unset"':''}>
    <div class="satl"><span>0%</span><span>50%</span><span>100%</span></div></div>
    <p class="sub" style="margin-top:18px">한 줄 후기</p>
    <input type="text" id="rv" maxlength="80" value="${esc(r.review)}" placeholder="직접 쓰거나 아래에서 골라요">
    <div class="chips">${MOODS.map(m=>`<button data-mood="${esc(m)}" aria-pressed="${r.review===m}">${esc(m)}</button>`).join('')}</div>${nav(4,6,'기록 마치기')}`;
  else body=resultHTML(d,r);
  $('#ed').innerHTML=st===6?body:`<p class="note" style="margin:0 0 10px">${title} · ${fmtD(d)}</p>${st===2?'':bar}${body}`;
}
function myRec(){const d=S.date;S.days[me]=S.days[me]||{};const r=S.days[me][d]?structuredClone(S.days[me][d]):blank();S.days[me][d]=r;return r}
function changed(){queue(S.date);const el=document.activeElement,id=el?.id,di=el?.dataset?.i;renderEd();if(id)$('#'+id)?.focus();else if(di!=null)$(`#pl input[type=text][data-i="${di}"]`)?.focus()}
const editable=()=>!!me&&!!prof&&(S.view||me)===me;

const ed=$('#ed');
ed.addEventListener('input',e=>{
  if(!editable())return;const t=e.target,r=myRec();
  if(t.id==='sat'){$('#satv').textContent=t.value+'%';t.style.setProperty('--p',t.value+'%');t.classList.remove('unset')}
  else if(t.id==='rv'){r.review=t.value;queue(S.date)}
  else if(t.matches('#pl input[type=text]')){r.plan[+t.dataset.i].t=t.value;queue(S.date)}
});
ed.addEventListener('change',e=>{
  if(!editable())return;const t=e.target,r=myRec();
  if(t.id==='wk'){r.wake=t.value;changed()}
  else if(t.id==='sh'||t.id==='smm'){const h=$('#sh').value,m=$('#smm').value;r.study=h===''&&m===''?null:Math.max(0,(+h||0)*60+(+m||0));changed()}
  else if(t.matches('#pl input[type=checkbox]')){r.plan[+t.dataset.i].d=t.checked;changed()}
  else if(t.id==='pok'){r.photoOk=t.checked;changed()}
  else if(t.id==='sat'){r.sat=+t.value;changed()}
  else if(t.id==='phf'&&t.files[0]){savePhoto(t.files[0]);t.value=''}
  else if(t.id==='rv'||t.matches('#pl input[type=text]'))changed();
});
ed.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||!editable())return;
  if(b.dataset.step!=null){S.step=+b.dataset.step;renderEd();ed.scrollIntoView({block:'nearest'});const f=ed.querySelector('#wk,#np,#sh,#rv');if(f&&innerWidth>700)f.focus();return}
  const r=myRec();
  if(b.id==='ps'){if(!r.pass&&passesUsed(me,S.date.slice(0,7))>=R(me).passes){b.nextElementSibling.textContent='이번 달 면제권을 다 썼어요';return}r.pass=!r.pass;if(r.pass)S.step=6;changed()}
  else if(b.id==='now'){const n=new Date();r.wake=pad(n.getHours())+':'+pad(n.getMinutes());changed()}
  else if(b.id==='ad'){const v=$('#np').value.trim();if(!v)return;r.plan.push({t:v,d:false});changed();$('#np').focus()}
  else if(b.dataset.del!=null){r.plan.splice(+b.dataset.del,1);changed()}
  else if(b.dataset.add){r.study=(r.study||0)+ +b.dataset.add;changed()}
  else if(b.id==='ttclr'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='한 번 더 누르면 지워요';return}r.tt='';r.study=null;changed()}
  else if(b.dataset.mood){r.review=b.dataset.mood;changed()}
  else if(b.id==='phdel'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='한 번 더 누르면 지워요';return}delPhoto()}
});
/* 만족도: 처음 그대로(50%) 눌러도 저장되게 */
ed.addEventListener('pointerup',e=>{if(e.target.id==='sat'&&editable()&&rec(me,S.date)?.sat==null){setTimeout(()=>{const r=myRec();if(r.sat==null){r.sat=+e.target.value;changed()}},50)}});
/* 시간표 칠하기: 누르고 끌면 여러 칸을 한 번에 칠하거나 지워요 */
let paint=null;
ed.addEventListener('pointerdown',e=>{
  const c=e.target.closest('#tt i');if(!c||!editable())return;e.preventDefault();
  paint={on:!c.classList.contains('on'),moved:false};c.classList.toggle('on',paint.on);
});
addEventListener('pointermove',e=>{
  if(!paint)return;const c=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('#tt i');
  if(c){c.classList.toggle('on',paint.on);paint.moved=true}
});
function endPaint(){
  if(!paint)return;paint=null;const r=myRec(),cells=[...document.querySelectorAll('#tt i')];
  r.tt=cells.map(c=>c.classList.contains('on')?'1':'0').join('').replace(/0+$/,'');r.tt0=5;
  const n=ttCount(r);r.study=n?n*10:null;changed();
}
addEventListener('pointerup',endPaint);addEventListener('pointercancel',endPaint);
ed.addEventListener('keydown',e=>{if(e.target.id==='np'&&e.key==='Enter'){e.preventDefault();$('#ad').click()}});

/* ---------- 주간 목표 ---------- */
const wkGoals=(uid,wk)=>(S.weeks[uid]?.[wk]?.goals)||[];
const wkRange=wk=>`${fmtD(wk).replace(/ \(.\)/,'')} ~ ${fmtD(addD(wk,6)).replace(/ \(.\)/,'')}`;
function wkGoalsView(uid,wk){
  const gl=wkGoals(uid,wk);if(!gl.length)return '';
  return `<div class="card"><h2>이번 주 목표 <span class="note">${gl.filter(x=>x.d).length}/${gl.length}</span></h2><ul class="plist">${gl.map(x=>`<li class="${x.d?'d':''}"><i>${x.d?'✓':''}</i><span>${esc(x.t)}</span></li>`).join('')}</ul></div>`;
}
function weekDays(uid,wk){
  const g=goals(uid);let tot=0,ss=[];
  const cells=[0,1,2,3,4,5,6].map(i=>{const d=addD(wk,i),r=rec(uid,d);tot+=r?.study||0;if(r?.sat!=null)ss.push(r.sat);
    return `<button class="wd7${d===today()?' t':''}" data-wd="${d}"${d>today()?' disabled':''}><small>${WD[pd(d).getDay()]}</small><b>${r?.study?hShort(r.study):'—'}</b><em>${r?.sat!=null?r.sat+'%':''}</em></button>`}).join('');
  const avg=ss.length?Math.round(ss.reduce((a,b)=>a+b,0)/ss.length):null;
  return `<div class="card"><h2>이번 주 기록</h2>
   <div class="wk7">${cells}</div>
   <dl class="kv" style="margin-top:12px"><dt>공부</dt><dd>${hm(tot)}${g.weekMin?` / ${hm(g.weekMin)}`:''}</dd><dt>평균 만족도</dt><dd>${avg!=null?avg+'%':'—'}</dd></dl>
   ${g.weekMin?`<div class="bar" style="margin-top:8px"><i style="width:${Math.min(100,Math.round(tot/g.weekMin*100))}%"></i></div>`:''}
   <p class="note" style="margin:8px 0 0">위 숫자는 공부 시간, 아래는 만족도예요</p></div>`;
}
function renderWeek(){
  const wk=S.wk,gl=wkGoals(me,wk),isNow=wk===wkStart(today()),dn=gl.filter(x=>x.d).length;
  $('#wkbox').innerHTML=`<div class="card">
   <div class="calh"><button data-wkm="-7" aria-label="지난 주">‹</button><h2 style="font-size:17px">${isNow?'이번 주':wkRange(wk)}</h2><button data-wkm="7" aria-label="다음 주"${isNow?' disabled':''}>›</button></div>
   <p class="note" style="text-align:center;margin:-4px 0 12px">${wkRange(wk)}${gl.length?` · ${dn}/${gl.length} 달성`:''}</p>
   ${gl.length?`<div class="bar" style="margin-bottom:12px"><i style="width:${Math.round(dn/gl.length*100)}%"></i></div>`:''}
   <ul class="plan wkg" id="wgl">${gl.map((x,i)=>`<li class="${x.d?'done':''}"><input type="checkbox" data-wi="${i}"${x.d?' checked':''} aria-label="달성"><input type="text" data-wt="${i}" value="${esc(x.t)}" maxlength="60" aria-label="목표 ${i+1}"><button class="x" data-wdel="${i}" aria-label="삭제">×</button></li>`).join('')}</ul>
   ${gl.length<20?`<div class="add"><input type="text" id="nwg" placeholder="예: 수학 기출 100문제 풀기" maxlength="60"><button class="go" id="wad">추가</button></div>`:''}
   ${gl.length?'':'<p class="note" style="margin:10px 0 0">이번 주에 이루고 싶은 것을 적어요. 이루면 체크해요</p>'}
  </div>${weekDays(me,wk)}`;
}
function myWeek(){const wk=S.wk;S.weeks[me]=S.weeks[me]||{};S.weeks[me][wk]={goals:wkGoals(me,wk).map(x=>({...x}))};return S.weeks[me][wk]}
const wb=$('#wkbox');
wb.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||!me)return;
  if(b.dataset.wkm){S.wk=addD(S.wk,+b.dataset.wkm);renderWeek();return}
  if(b.dataset.wd){S.date=b.dataset.wd;S.view=me;go('record',true);return}
  const w=myWeek();
  if(b.id==='wad'){const v=$('#nwg').value.trim();if(!v)return;w.goals.push({t:v,d:false});saveWeek(S.wk);renderWeek();$('#nwg').focus()}
  else if(b.dataset.wdel!=null){w.goals.splice(+b.dataset.wdel,1);saveWeek(S.wk);renderWeek()}
});
wb.addEventListener('change',e=>{
  const t=e.target;if(!me)return;const w=myWeek();
  if(t.dataset.wi!=null){w.goals[+t.dataset.wi].d=t.checked;saveWeek(S.wk);renderWeek()}
  else if(t.dataset.wt!=null){const v=t.value.trim();if(v)w.goals[+t.dataset.wt].t=v;else w.goals.splice(+t.dataset.wt,1);saveWeek(S.wk);renderWeek()}
});
wb.addEventListener('keydown',e=>{if(e.target.id==='nwg'&&e.key==='Enter'){e.preventDefault();$('#wad').click()}});

/* ---------- 달력 ---------- */
function renderCal(box,uid){
  const m=S.month,y=m.getFullYear(),mo=m.getMonth(),first=new Date(y,mo,1).getDay(),n=new Date(y,mo+1,0).getDate(),t=today(),mine=uid===me;
  let h=WD.map(w=>`<div class="wd">${w}</div>`).join('')+'<div></div>'.repeat(first);
  for(let i=1;i<=n;i++){
    const d=`${y}-${pad(mo+1)}-${pad(i)}`,r=rec(uid,d),j=judgeAll(uid,d);
    const c=['day',r?'has':'',j.done&&!j.f.length?'ok':'',j.f.length?'fail':'',d===t?'today':'',d===S.date?'sel':''].join(' ');
    const lab=j.pass?'면제':j.f.length?(sum(j.f)?'-'+sum(j.f)+'원':'미달'):(r&&r.study?hShort(r.study):(r?'✓':''));
    h+=`<button class="${c}" data-d="${d}"${d>t?' disabled':''} aria-label="${mo+1}월 ${i}일"><span>${i}</span><small>${lab}</small></button>`;
  }
  box.innerHTML=`<div class="card"><div class="calh"><button data-m="-1" aria-label="이전 달">‹</button><h2>${y}년 ${mo+1}월</h2><button data-m="1" aria-label="다음 달">›</button></div>
   <div class="grid">${h}</div>
   <div class="legend"><span><i style="background:var(--sky)"></i>목표 달성</span><span><i style="background:var(--soft)"></i>기록함</span><span><i style="background:var(--hot)"></i>벌금</span></div></div>
   <div class="card"><h2>${fmtD(S.date)}</h2><p class="sub">${esc(nameOf(uid))}</p>${dayHTML(uid,S.date)}
   <button class="go" style="width:100%;margin-top:14px" data-go="record" data-date="${S.date}">${mine?'이 날 기록 쓰기 · 고치기':'이 날 기록 전체 보기'}</button></div>`;
}

