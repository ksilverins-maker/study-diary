/*
  저장 구조 (Firestore)
  directory/<uid>        { nick, code, key }   로그인한 사람 누구나 읽음 — 친구 찾기용 (이름·코드만)
  users/<uid>            { nick, code, friends:[uid], goals, rules, dday, joined }
                         나, 그리고 내가 friends에 넣은 사람만 읽음
  users/<uid>/days/<날짜> 하루 기록 — 위와 같은 사람만 읽음
  이메일과 비밀번호는 Firebase 로그인에만 있고, 데이터베이스에는 저장하지 않아요.
*/
import {initializeApp} from 'firebase/app';
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,sendPasswordResetEmail,connectAuthEmulator} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,setDoc,getDoc,getDocs,addDoc,deleteDoc,updateDoc,collection,query,where,onSnapshot,writeBatch} from 'firebase/firestore';

/*__HELPERS__*/

const PAGES=['home','record','calendar','stats','friends','friend','goals','fines','fgroup','week','join','auth'];
let me=null,prof=null,profLoaded=false,fs=null,auth=null,signingUp=false;
const S={dir:{},days:{},fp:{},shares:{},view:null,friend:null,date:today(),month:null,page:'home',from:'home',reqs:[],groups:{},gf:{},grp:null,weeks:{},wk:null};
S.month=pd(S.date.slice(0,8)+'01');
const dirty=new Set(),tmr={},unsub={};
const stat=t=>{const e=$('#st');if(e)e.textContent=t};
const tagHTML=id=>{const d=dirOf(id);return `<b>${esc(d?.nick||nameOf(id))}</b><small>${esc(d?.code||'')}</small>`};
const keyOf=(nick,code)=>nick.replace(/\s+/g,'')+code;

/* ---------- 누구의 정보 ---------- */
const P=uid=>uid===me?prof:S.fp[uid];
const goals=uid=>({...DEF,...(P(uid)?.goals||{})});
const R=uid=>{const o={...RDEF,...(P(uid)?.rules||{})};for(const k in RDEF)o[k]=+o[k]||0;return o};
const dirOf=uid=>uid===me?prof:(S.fp[uid]||S.dir[uid]);
const nameOf=uid=>dirOf(uid)?.nick||'친구';
const tagOf=uid=>{const v=dirOf(uid);return v?(v.nick||'')+(v.code||''):''};
const friends=()=>(prof?.friends||[]).filter(i=>i!==me);
const blank=()=>({wake:'',plan:[],study:null,review:''});
const rec=(uid,d)=>S.days[uid]?.[d];
const night=r=>r&&(r.study!=null||!!r.review);
const joined=uid=>{const j=P(uid)?.joined;const ks=Object.keys(S.days[uid]||{}).sort();return [j,ks[0]].filter(Boolean).sort()[0]||today()};

/*__FINE__*/

/* ---------- 화면 이동 ---------- */
function go(p,push){
  if(!PAGES.includes(p))p='home';
  if(!me)p='auth';
  else if(profLoaded&&!prof)p='join';
  else if(p==='auth'||p==='join')p='home';
  if(p==='friend'&&!friends().includes(S.friend))p='friends';
  if(p==='fgroup'&&!S.groups[S.grp])p='fines';
  if(p==='record'){if(S.page!=='record')S.from=S.page;S.step=null}
  if(p==='goals'&&S.page!=='goals')S.gsec=null;
  if(p==='week'&&S.page!=='week')S.wk=wkStart(today());
  if(p==='calendar'||p==='stats')S.view=me;
  if(p==='friend')S.view=S.friend;
  if(p==='record'&&S.from==='home')S.view=me;
  S.page=p;
  document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+p));
  if(push&&location.hash!=='#'+p)history.pushState(null,'','#'+p);
  renderPage();scrollTo(0,0);
}
addEventListener('popstate',()=>go(location.hash.slice(1)||'home'));
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.back){go(S.from==='record'?'home':S.from,true);return}
  if(b.dataset.u){S.friend=b.dataset.u;go('friend',true);return}
  if(b.dataset.go){if(b.dataset.today){S.date=today();S.month=pd(S.date.slice(0,8)+'01')}if(b.dataset.date)S.date=b.dataset.date;go(b.dataset.go,true);return}
  if(b.dataset.d){S.date=b.dataset.d;renderPage();return}
  if(b.dataset.m){S.month=new Date(S.month.getFullYear(),S.month.getMonth()+ +b.dataset.m,1);renderPage()}
});

/* ---------- 로그인 · 가입 ---------- */
let mode='in';
function setMode(m){mode=m;$('#t-in').setAttribute('aria-selected',m==='in');$('#t-up').setAttribute('aria-selected',m==='up');
  $('#l-nick').hidden=m!=='up';$('#a-go').textContent=m==='up'?'가입하기':'로그인';$('#a-reset').hidden=m==='up';
  $('#a-pw').autocomplete=m==='up'?'new-password':'current-password';$('#a-msg').textContent=''}
$('#t-in').onclick=()=>setMode('in');$('#t-up').onclick=()=>setMode('up');
const AUTHMSG={'auth/invalid-email':'이메일 형식을 확인해 주세요','auth/email-already-in-use':'이미 가입된 이메일이에요. 로그인해 주세요','auth/weak-password':'비밀번호는 6자 이상으로 해 주세요',
  'auth/invalid-credential':'이메일이나 비밀번호가 맞지 않아요','auth/wrong-password':'이메일이나 비밀번호가 맞지 않아요','auth/user-not-found':'가입되지 않은 이메일이에요',
  'auth/too-many-requests':'시도가 너무 많아요. 잠시 뒤 다시 해 주세요','auth/network-request-failed':'인터넷 연결을 확인해 주세요'};
const amsg=(e)=>AUTHMSG[e?.code]||'문제가 생겼어요. 잠시 뒤 다시 해 주세요';
async function newCode(nick){
  const s=await getDocs(query(collection(fs,'directory'),where('nick','==',nick)));
  const used=new Set(s.docs.filter(d=>d.id!==me).map(d=>d.data().code));
  let c;do{c=String(Math.floor(Math.random()*10000)).padStart(4,'0')}while(used.has(c));return c;
}
async function createProfile(nick){
  const code=await newCode(nick);
  const p={nick,code,friends:[],goals:{...DEF},rules:{...RDEF},dday:{title:'',date:''},joined:today()};
  const b=writeBatch(fs);
  b.set(doc(fs,'directory',me),{nick,code,key:keyOf(nick,code)});
  b.set(doc(fs,'users',me),p);
  await b.commit();prof=p;
}
/* 잠깐 4자 비밀번호를 허용했던 버전에서 가입한 계정도 로그인되도록, 실패하면 예전 방식으로 한 번 더 시도해요. */
const padPw=pw=>'sd·'+pw+'·d';
$('#authf').addEventListener('submit',async e=>{
  e.preventDefault();const m=$('#a-msg'),btn=$('#a-go');
  const mail=$('#a-mail').value.trim(),pw=$('#a-pw').value,nick=$('#a-nick').value.trim();
  if(mode==='up'&&!nick){m.textContent='이름을 적어 주세요';return}
  if(!mail||!pw){m.textContent='이메일과 비밀번호를 넣어 주세요';return}
  if(pw.length<6){m.textContent='비밀번호는 6자 이상으로 해 주세요';return}
  btn.disabled=true;m.textContent='';
  try{
    if(mode==='up'){signingUp=true;const c=await createUserWithEmailAndPassword(auth,mail,pw);me=c.user.uid;await createProfile(nick);signingUp=false;startData()}
    else{try{await signInWithEmailAndPassword(auth,mail,pw)}catch(e1){if(/credential|wrong-password/.test(e1.code||''))await signInWithEmailAndPassword(auth,mail,padPw(pw)).catch(()=>{throw e1});else throw e1}}
    $('#a-pw').value='';
  }catch(err){signingUp=false;m.textContent=amsg(err)}
  btn.disabled=false;
});
$('#a-reset').onclick=async()=>{
  const m=$('#a-msg'),mail=$('#a-mail').value.trim();
  if(!mail){m.className='msg bad';m.textContent='이메일을 먼저 넣고 눌러 주세요';return}
  try{await sendPasswordResetEmail(auth,mail);m.className='msg ok';m.textContent='비밀번호를 바꾸는 메일을 보냈어요. 메일함을 확인해 주세요'}
  catch(err){m.className='msg bad';m.textContent=amsg(err)}
};
$('#joinf').addEventListener('submit',async e=>{
  e.preventDefault();const nick=$('#j-nick').value.trim(),m=$('#j-msg');
  if(!nick){m.textContent='이름을 적어 주세요';return}
  try{await createProfile(nick);go('home',true)}catch(err){m.textContent='저장하지 못했어요. 잠시 뒤 다시 해 주세요'}
});
$('#logout').onclick=async()=>{await signOut(auth)};

/*__UI__*/

/* ---------- 친구 ---------- */
const av=uid=>`<span class="av">${esc([...nameOf(uid)][0]||'?')}</span>`;
async function loadDir(ids){
  await Promise.all(ids.filter(i=>!S.dir[i]&&!S.fp[i]).map(async i=>{try{const s=await getDoc(doc(fs,'directory',i));if(s.exists())S.dir[i]=s.data()}catch(e){}}));
}
const declined=()=>prof?.declined||[];
const mates=()=>friends().filter(i=>S.shares[i]);
const incoming=()=>S.reqs.filter(i=>!friends().includes(i)&&!declined().includes(i));
function renderFriends(){
  $('#myh').innerHTML=tagHTML(me);
  const q=incoming(),out=friends().filter(i=>!S.shares[i]),f=mates();
  $('#reqs').innerHTML=(q.length?`<div class="card"><p style="margin:0 0 4px;font-weight:700">친구 요청 <span class="badge">${q.length}</span></p>`+q.map(id=>`<div class="req">${av(id)}<div><b>${esc(nameOf(id))}</b><span class="note">${esc(tagOf(id))}</span></div><div class="rqb"><button class="go" data-addu="${esc(id)}">수락</button><button data-dec="${esc(id)}">거절</button></div></div>`).join('')+'</div>':'')
    +(out.length?`<h2 class="flh">보낸 요청 ${out.length}개</h2><div class="flist">`+out.map(id=>`<div class="fname mrow"><span><b>${esc(nameOf(id))}</b><small>상대가 수락하면 친구가 돼요</small></span><button class="rqx" data-cancel="${esc(id)}">취소</button></div>`).join('')+'</div>':'');
  $('#board').innerHTML=`<h2 class="flh">친구 ${f.length}명</h2>`+(f.length?`<div class="flist">`+f.map(id=>`<button class="fname" data-u="${esc(id)}">${esc(nameOf(id))}<svg class="ico" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>`).join('')+'</div>'
    :`<p class="note" style="text-align:center;margin:18px 0">아직 친구가 없어요</p>`);
}
async function saveDeclined(list){prof={...prof,declined:list};await setDoc(doc(fs,'users',me),{declined:list,friends:friends()},{merge:true})}
async function saveFriends(list){prof={...prof,friends:list};await setDoc(doc(fs,'users',me),{friends:list},{merge:true})}
$('#addf').addEventListener('submit',async e=>{
  e.preventDefault();if(!prof)return;
  const raw=$('#fid').value.replace(/\s+/g,'').replace('#',''),m=$('#addmsg');if(!raw)return;
  if(!/^.+\d{4}$/.test(raw)){m.className='msg bad';m.textContent='이름 뒤에 4자리 코드를 붙여 주세요 (예: 김경은1231)';return}
  let id;
  try{const s=await getDocs(query(collection(fs,'directory'),where('key','==',raw)));if(s.docs[0]){id=s.docs[0].id;S.dir[id]=s.docs[0].data()}}catch(err){}
  if(!id){m.className='msg bad';m.textContent=`'${raw}'을(를) 찾지 못했어요. 이름과 코드를 다시 확인해 주세요`;return}
  if(id===me){m.className='msg bad';m.textContent='나예요';return}
  if(friends().includes(id)){m.className='msg ok';m.textContent=S.shares[id]?`${nameOf(id)}님은 이미 친구예요`:`${nameOf(id)}님에게 이미 요청을 보냈어요`;return}
  await addFriend(id);$('#fid').value='';
});
async function addFriend(id){
  const m=$('#addmsg');
  try{await saveFriends([...friends(),id]);if(declined().includes(id))await saveDeclined(declined().filter(i=>i!==id));m.className='msg ok';m.textContent=S.shares[id]?`${nameOf(id)}님과 친구가 됐어요!`:`${nameOf(id)}님에게 친구 요청을 보냈어요. 수락하면 서로 기록이 보여요`;syncFriendDays();renderPage()}
  catch(err){m.className='msg bad';m.textContent='저장하지 못했어요. 잠시 뒤 다시 해 주세요'}
}
$('#v-friends').addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.addu){b.disabled=true;addFriend(b.dataset.addu)}
  if(b.dataset.dec){b.disabled=true;try{await saveDeclined([...declined(),b.dataset.dec]);renderPage()}catch(err){b.disabled=false}}
  if(b.dataset.cancel){b.disabled=true;try{await saveFriends(friends().filter(i=>i!==b.dataset.cancel));syncFriendDays();renderPage()}catch(err){b.disabled=false}}
  if(b.id==='openadd'){const bx=$('#addbox');bx.hidden=!bx.hidden;b.setAttribute('aria-expanded',!bx.hidden);if(!bx.hidden)$('#fid').focus();return}
  if(b.id==='cp'){try{await navigator.clipboard.writeText(tagOf(me));b.textContent='복사됨!'}catch(err){b.textContent='길게 눌러 복사'}setTimeout(()=>b.textContent='복사',2000)}
});
let unfArm=0;
$('#unf').addEventListener('click',async()=>{
  const b=$('#unf'),fid=S.friend;
  if(!unfArm){unfArm=1;b.textContent=`${nameOf(fid)}님을 친구에서 뺄까요? 한 번 더 누르면 삭제돼요`;setTimeout(()=>{unfArm=0;b.textContent='친구 삭제'},4000);return}
  unfArm=0;try{await saveFriends(friends().filter(i=>i!==fid));b.textContent='친구 삭제';syncFriendDays();go('friends',true)}catch(err){b.textContent='삭제하지 못했어요'}
});
function renderFriend(){
  const uid=S.friend,t=today();
  $('#f-name').textContent=nameOf(uid);
  if(!S.shares[uid]){$('#f-body').innerHTML=`<div class="card" style="text-align:center">${av(uid).replace('class="av"','class="av" style="margin:0 auto 10px"')}<h2>${esc(nameOf(uid))}</h2><p class="note">${esc(tagOf(uid))}</p><p style="margin:12px 0 0">아직 ${esc(nameOf(uid))}님이 나를 친구로 추가하지 않았어요.<br>친구가 <b>${esc(tagOf(me))}</b>로 나를 추가하면 기록이 보여요.</p></div>`;return}
  const dd=S.fp[uid]?.dday;
  $('#f-body').innerHTML=`<div class="card"><div style="display:flex;gap:12px;align-items:center;margin-bottom:14px">${av(uid)}<div><h2>${esc(nameOf(uid))}의 오늘</h2><p class="note" style="margin:0">${esc(tagOf(uid))} · ${fmtD(t)}${dd?.date?` · ${esc(dd.title||'디데이')} D-${Math.round((pd(dd.date)-pd(t))/864e5)}`:''}</p></div></div>${dayHTML(uid,t)}</div>
   ${wkGoalsView(uid,wkStart(t))}<div class="stats">${statsHTML(uid)}</div><div class="calbox"></div>`;
  renderCal($('#f-body .calbox'),uid);
}

/* ---------- 설정 ---------- */
function fillGoals(){
  if(!prof||$('#gform').contains(document.activeElement))return;
  const g=goals(me),F=R(me);
  $('#g-nick').value=prof.nick||'';$('#g-tag').value=tagOf(me);$('#g-id').value=auth.currentUser?.email||'';
  $('#g-wake').value=g.wakeBy||'';$('#g-study').value=g.studyMin/60;
  $('#g-week').value=g.weekMin/60;$('#g-month').value=g.monthMin/60;
  $('#g-plan').checked=!!g.planAll;$('#g-miss').checked=!!g.missFine;$('#g-ddt').value=prof.dday?.title||'';$('#g-ddd').value=prof.dday?.date||'';
  for(const[id,k]of FM)$('#'+id).value=F[k];
  $('#sm-info').textContent=tagOf(me);
  $('#sm-goal').textContent=`${g.wakeBy||'—'} 기상 · 하루 ${hm(g.studyMin)}`+(g.weekMin?` · 주 ${hm(g.weekMin)}`:'')+(g.monthMin?` · 월 ${hm(g.monthMin)}`:'');
  $('#sm-dday').textContent=prof.dday?.date?`${prof.dday.title||'디데이'} · ${prof.dday.date}`:'아직 안 정했어요';
}
const GT={info:'내 정보',goal:'내 목표',dday:'디데이'};
function openSec(k,quiet){
  S.gsec=k;if(!quiet)$('#gmsg').textContent='';
  if(k){document.activeElement?.blur();fillGoals()}
  $('#gmenu').hidden=!!k;$('#gform').hidden=!k;$('#g-title').textContent=k?GT[k]:'설정';
  document.querySelectorAll('.gsec').forEach(x=>x.hidden=x.dataset.sec!==k);if(!quiet)scrollTo(0,0);
}
$('#v-goals').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.sec)openSec(b.dataset.sec);
  else if(b.id==='gback'){if(S.gsec)openSec(null);else go('home',true)}
});
$('#gform').addEventListener('submit',async e=>{
  e.preventDefault();if(!prof)return;
  const rules={};for(const[id,k]of FM)rules[k]=Math.max(0,+$('#'+id).value||0);
  const nick=$('#g-nick').value.trim()||prof.nick,nickCh=nick!==prof.nick;
  try{
    let code=prof.code;
    if(nickCh){const s=await getDocs(query(collection(fs,'directory'),where('key','==',keyOf(nick,code))));if(s.docs.some(d=>d.id!==me))code=await newCode(nick)}
    const p={...prof,nick,code,rules,dday:{title:$('#g-ddt').value.trim(),date:$('#g-ddd').value},
      goals:{wakeBy:$('#g-wake').value,studyMin:Math.round((+$('#g-study').value||0)*60),weekMin:Math.round((+$('#g-week').value||0)*60),monthMin:Math.round((+$('#g-month').value||0)*60),planAll:$('#g-plan').checked,missFine:$('#g-miss').checked}};
    const b=writeBatch(fs);b.set(doc(fs,'users',me),p);if(nickCh)b.set(doc(fs,'directory',me),{nick,code,key:keyOf(nick,code)});await b.commit();
    prof=p;document.activeElement?.blur();fillGoals();$('#gmsg').textContent='저장했어요!'}
  catch(err){$('#gmsg').textContent='저장하지 못했어요. 잠시 뒤 다시 해 주세요.'}
});

/* ---------- 주간 목표 저장 ---------- */
let wkDirty=null,wkT=0;
function saveWeek(wk){wkDirty=wk;clearTimeout(wkT);wkT=setTimeout(async()=>{
  try{await setDoc(doc(fs,'users',me,'weeks',wk),{goals:S.weeks[me][wk].goals,at:Date.now()});wkDirty=null;stat('')}
  catch(e){stat('저장하지 못했어요 — 인터넷 연결을 확인해 주세요')}},500)}

/* ---------- 기록 저장 ---------- */
function queue(d){dirty.add(d);pubSoon();clearTimeout(tmr[d]);tmr[d]=setTimeout(()=>flush(d),700)}
async function flush(d){
  dirty.delete(d);
  try{await setDoc(doc(fs,'users',me,'days',d),{...S.days[me][d],at:Date.now()});stat('')}
  catch(e){dirty.add(d);stat('저장하지 못했어요 — 인터넷 연결을 확인해 주세요')}
}

/* ---------- 실시간 데이터 ---------- */
function renderPage(){
  const p=S.page;
  if(p==='home')renderHome();else if(p==='record')renderEd();
  else if(p==='calendar'){if(prof)renderCal($('#v-calendar .calbox'),me)}
  else if(p==='stats'){if(prof)$('#mystats').innerHTML=statsHTML(me)}
  else if(p==='friends'){if(prof)renderFriends()}
  else if(p==='friend'){if(friends().includes(S.friend))renderFriend();else go('friends')}
  else if(p==='fines'){if(prof)renderFines()}
  else if(p==='fgroup'){if(S.groups[S.grp])renderGroup();else go('fines')}
  else if(p==='week'){if(prof)renderWeek()}
  else if(p==='goals'){if(!S.gsec)openSec(null,true);fillGoals()}
}
const typing=()=>{const a=document.activeElement;return a&&a.tagName==='INPUT'&&a.type!=='checkbox'&&!!a.closest('.view.on')};
const rerender=()=>{pubSoon();if(!typing())renderPage()};
function stopAll(){for(const k in unsub){unsub[k]();delete unsub[k]}}
/* 친구가 막 수락한 순간엔 서버가 아직 몰라서 거절될 수 있어요 → 잠시 뒤 몇 번 다시 */
const retries={};
function retryLater(k){delete unsub[k];if((retries[k]=(retries[k]||0)+1)<=4)setTimeout(()=>{if(me)syncFriendDays()},1500*retries[k])}
/* 친구 기록: 내가 추가했고 + 나를 추가한 사람만 구독 */
function syncFriendDays(){
  const want=new Set(friends().filter(i=>S.shares[i]));
  for(const k of Object.keys(unsub))if((k.startsWith('d:')||k.startsWith('w:'))&&!want.has(k.slice(2))){unsub[k]();delete unsub[k];delete S.days[k.slice(2)];delete S.weeks[k.slice(2)]}
  for(const f of want)if(!unsub['w:'+f])unsub['w:'+f]=onSnapshot(collection(fs,'users',f,'weeks'),s=>{
    const m={};for(const x of s.docs)m[x.id]=x.data();S.weeks[f]=m;rerender()},()=>retryLater('w:'+f));
  for(const f of want)if(!unsub['d:'+f])unsub['d:'+f]=onSnapshot(collection(fs,'users',f,'days'),s=>{
    const m={};for(const x of s.docs)m[x.id]=x.data();S.days[f]=m;rerender()},()=>retryLater('d:'+f));
  loadDir(friends()).then(rerender);
}
function startData(){
  if(unsub.me)return;
  unsub.me=onSnapshot(doc(fs,'users',me),s=>{
    if(s.exists()&&!s.metadata.hasPendingWrites)prof=s.data();
    const was=profLoaded;if(!s.metadata.fromCache)profLoaded=true;
    if(!s.exists()&&signingUp)return;
    syncFriendDays();
    if(!was&&profLoaded)go(location.hash.slice(1)&&!['friend','record','auth','join'].includes(location.hash.slice(1))?location.hash.slice(1):'home');else rerender();
  },()=>stat('정보를 불러오지 못했어요'));
  unsub.weeks=onSnapshot(collection(fs,'users',me,'weeks'),s=>{
    const m={};for(const x of s.docs)m[x.id]=x.data();
    if(wkDirty)m[wkDirty]=S.weeks[me]?.[wkDirty];S.weeks[me]=m;rerender();
  },()=>{});
  unsub.days=onSnapshot(collection(fs,'users',me,'days'),s=>{
    const m={};for(const x of s.docs)m[x.id]=x.data();
    for(const d of dirty)if(S.days[me]?.[d])m[d]=S.days[me][d];
    S.days[me]=m;rerender();
  },()=>{});
  unsub.req=onSnapshot(query(collection(fs,'users'),where('friends','array-contains',me)),s=>{
    const fp={};for(const x of s.docs)fp[x.id]=x.data();
    S.fp=fp;S.shares=Object.fromEntries(Object.keys(fp).map(k=>[k,true]));S.reqs=Object.keys(fp);
    syncFriendDays();rerender();
  },()=>{});
  unsub.grp=onSnapshot(query(collection(fs,'groups'),where('members','array-contains',me)),s=>{
    const m={};for(const x of s.docs)m[x.id]=x.data();S.groups=m;
    for(const k of Object.keys(unsub))if(k.startsWith('g:')&&!m[k.slice(2)]){unsub[k]();delete unsub[k];delete S.gf[k.slice(2)]}
    for(const id in m)if(!unsub['g:'+id])unsub['g:'+id]=onSnapshot(collection(fs,'groups',id,'fines'),s2=>{S.gf[id]={};for(const d of s2.docs)S.gf[id][d.id]=d.data();rerender()},()=>{});
    loadDir([...new Set(Object.values(m).flatMap(g=>g.members||[]))].filter(i=>i!==me)).then(rerender);
    rerender();pubSoon();
  },()=>{});
}



/* ---------- 플래너 사진: 작게 줄여서 Firestore에 저장 ---------- */
const photos={};
function photoOf(uid,d){
  const k=uid+'|'+d;
  if(photos[k]===undefined){photos[k]='loading';getDoc(doc(fs,'users',uid,'photos',d)).then(s=>{photos[k]=s.exists()?s.data().img:'none';rerender()}).catch(()=>{photos[k]='none';rerender()})}
  return photos[k];
}
async function shrink(file){
  const url=URL.createObjectURL(file);
  const im=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=url});
  let side=1400,q=.72,out='';
  for(let n=0;n<6;n++){
    const k=Math.min(1,side/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');
    c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);out=c.toDataURL('image/jpeg',q);
    if(out.length<850000)break;side*=.8;q=Math.max(.5,q-.06);
  }
  URL.revokeObjectURL(url);return out;
}
async function savePhoto(file){
  const m=()=>$('#phmsg'),d=S.date;if(m())m().textContent='사진 올리는 중…';
  try{const img=await shrink(file);await setDoc(doc(fs,'users',me,'photos',d),{img});photos[me+'|'+d]=img;
    const r=myRec();r.photo=true;changed()}
  catch(err){if(m())m().textContent='사진을 올리지 못했어요. 다른 사진으로 해 주세요'}
}
async function delPhoto(){
  const d=S.date;try{await deleteDoc(doc(fs,'users',me,'photos',d))}catch(err){}
  photos[me+'|'+d]='none';const r=myRec();r.photo=false;r.photoOk=false;changed();
}
document.addEventListener('click',e=>{
  const z=e.target.closest('[data-zoom]');if(z){const o=$('#zoom');o.querySelector('img').src=z.querySelector('img').src;o.hidden=false;return}
  if(e.target.closest('#zoom'))$('#zoom').hidden=true;
});
/* ---------- 벌금 카테고리 ---------- */
const GL=[['fWake','늦잠 기본 벌금'],['fWake10','늦잠 10분마다 추가'],['fStudy','하루 공부 부족 1시간당'],['fPlan','못 지킨 계획 1개당'],['fMiss','기록 안 한 날'],['fWeek','주간 목표 부족 1시간당'],['fMonth','월간 목표 부족 1시간당']];
/* 고를 수 있는 벌금 항목 (늦잠 10분 추가는 늦잠에 딸려 있어요) */
const ITEMS=[['fWake','늦잠'],['fStudy','하루 공부 부족'],['fPlan','계획 못 지킴'],['fMiss','기록 안 함'],['fWeek','주간 목표 부족'],['fMonth','월간 목표 부족']];
let newItems=new Set(['fWake','fStudy','fPlan']);
const itemsOf=g=>g.items||ITEMS.map(x=>x[0]);
const itemPick=sel=>`<div class="chips pick">${ITEMS.map(([k,l])=>`<button type="button" data-item="${k}" aria-pressed="${sel.has(k)}">${l}</button>`).join('')}</div>`;
const pub={};let pubT;
function pubSoon(){clearTimeout(pubT);pubT=setTimeout(publishFines,1200)}
/* 내 벌금 합계만 카테고리에 올려요(기록 내용은 올리지 않아요) */
function publishFines(){
  if(!me||!profLoaded||!S.days[me])return;
  for(const g of grpsOf(me)){
    const x=totals(me,gRules(g),gStart(g,me)),v={total:x.fine,cats:x.cats},js=JSON.stringify(v);
    if(pub[g.id]===js||JSON.stringify({total:S.gf[g.id]?.[me]?.total,cats:S.gf[g.id]?.[me]?.cats})===js){pub[g.id]=js;continue}
    pub[g.id]=js;setDoc(doc(fs,'groups',g.id,'fines',me),{...v,at:today()}).catch(()=>{delete pub[g.id]});
  }
}
const fineOf=(gid,uid)=>{const g=S.groups[gid];if(uid===me)return totals(me,gRules(g),gStart(g,me)).fine;return S.gf[gid]?.[uid]?.total||0};
const mutual=()=>mates();
function pickHTML(ids,sel){return ids.length?`<div class="chips pick">${ids.map(i=>`<button type="button" data-pick="${esc(i)}" aria-pressed="${sel.has(i)}">${esc(nameOf(i))}</button>`).join('')}</div>`:'<p class="note" style="margin:6px 0 0">서로 친구인 사람이 없어요. 친구를 먼저 추가해 주세요</p>'}
let newSel=new Set(),addSel=new Set();
function renderFines(){
  const gs=grpsOf(me),mine=gs.reduce((a,g)=>a+fineOf(g.id,me),0);
  $('#fn-total').textContent=won(mine);
  $('#fn-list').innerHTML=gs.length?`<div class="flist">`+gs.map(g=>{const pot=g.members.reduce((a,u)=>a+fineOf(g.id,u),0);
    return `<button class="fname gitem" data-grp="${esc(g.id)}"><span><b>${esc(g.name)}</b><small>${g.members.map(u=>esc(u===me?'나':nameOf(u))).join(', ')}</small></span><span class="gr"><b>${won(pot)}</b><small>내 벌금 ${won(fineOf(g.id,me))}</small></span></button>`}).join('')+'</div>'
    :`<div class="card" style="text-align:center"><p style="margin:0;font-weight:700">아직 벌금 카테고리가 없어요</p><p class="note" style="margin:4px 0 0">카테고리를 만들어야 벌금이 쌓여요</p></div>`;
  if(!$('#fn-new').hidden){$('#fn-pick').innerHTML=pickHTML(mutual(),newSel);$('#fn-items').innerHTML=itemPick(newItems)}
}
function renderGroup(){
  const id=S.grp,g={id,...S.groups[id]},own=g.owner===me,F=gRules(g);
  $('#fg-name').textContent=g.name;
  const rows=g.members.map(u=>[u,fineOf(id,u)]).sort((a,b)=>b[1]-a[1]),pot=rows.reduce((a,x)=>a+x[1],0);
  $('#fg-pot').textContent=won(pot);
  $('#fg-mem').innerHTML=`<h3 class="gh">들어 있는 사람 ${rows.length}명</h3><div class="flist">`+rows.map(([u,a])=>`<div class="fname mrow"><span><b>${esc(u===me?nameOf(me)+' (나)':nameOf(u))}</b>${u===g.owner?'<small>만든 사람</small>':''}</span><b class="fa">${won(a)}</b></div>`).join('')+'</div>';
  const fm=$('#fg-form');
  if(!fm.contains(document.activeElement)){
    $('#fg-rn').value=g.name;$('#fg-rn').disabled=!own;
    const on=new Set(itemsOf(g)),raw=k=>Math.max(0,+(g.rules?.[k]??RDEF[k])||0);
    $('#fg-amt').innerHTML=(own?`<p class="fl" style="grid-column:1/-1;margin:0">벌금을 매길 항목 (여러 개 고를 수 있어요)</p><div style="grid-column:1/-1" id="fg-items">${itemPick(on)}</div>`:`<p class="note" style="grid-column:1/-1;margin:0">이 카테고리의 벌금 항목: ${ITEMS.filter(([k])=>on.has(k)).map(x=>x[1]).join(', ')||'없음'}</p>`)
      +GL.filter(([k])=>on.has(k)||(k==='fWake10'&&on.has('fWake'))).map(([k,l])=>`<label>${l} (원)<input type="number" min="0" step="100" data-amt="${k}" value="${raw(k)}"${own?'':' disabled'}></label>`).join('');
  }
  $('#fg-save').hidden=!own;$('#fg-note').textContent=own?'':'금액은 카테고리를 만든 사람이 정해요';
  const cand=mutual().filter(i=>!g.members.includes(i));
  $('#fg-add').hidden=!own;if(own&&!$('#fg-add').contains(document.activeElement))$('#fg-pick').innerHTML=cand.length?pickHTML(cand,addSel)+'<button class="go" id="fg-addgo" style="width:100%;margin-top:12px">선택한 친구 넣기</button>':'<p class="note" style="margin:6px 0 0">더 넣을 수 있는 친구가 없어요 (서로 친구인 사람만 넣을 수 있어요)</p>';
  $('#fg-leave').textContent=own?(g.members.length>1?'카테고리 나가기 (다른 사람에게 넘겨요)':'카테고리 삭제'):'카테고리 나가기';
}
$('#v-fines').addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.grp){S.grp=b.dataset.grp;go('fgroup',true)}
  else if(b.id==='fn-open'){const n=$('#fn-new');n.hidden=!n.hidden;newSel=new Set();newItems=new Set(['fWake','fStudy','fPlan']);$('#fn-msg').textContent='';renderFines();if(!n.hidden)$('#fn-name').focus()}
  else if(b.dataset.pick){const i=b.dataset.pick;newSel.has(i)?newSel.delete(i):newSel.add(i);b.setAttribute('aria-pressed',newSel.has(i))}
  else if(b.dataset.item){const i=b.dataset.item;newItems.has(i)?newItems.delete(i):newItems.add(i);b.setAttribute('aria-pressed',newItems.has(i))}
  else if(b.id==='fn-make'){
    const name=$('#fn-name').value.trim(),m=$('#fn-msg');if(!name){m.textContent='카테고리 이름을 적어 주세요';return}
    if(!newItems.size){m.textContent='벌금 항목을 하나 이상 골라 주세요';return}
    const mem=[me,...newSel],t=today();b.disabled=true;
    try{const ref=await addDoc(collection(fs,'groups'),{name,owner:me,members:mem,since:Object.fromEntries(mem.map(u=>[u,t])),rules:Object.fromEntries(AMT.map(k=>[k,RDEF[k]])),items:[...newItems],created:t});
      $('#fn-name').value='';$('#fn-new').hidden=true;S.grp=ref.id;S.groups[ref.id]={name,owner:me,members:mem,since:Object.fromEntries(mem.map(u=>[u,t])),rules:Object.fromEntries(AMT.map(k=>[k,RDEF[k]])),items:[...newItems]};go('fgroup',true)}
    catch(err){m.textContent='만들지 못했어요. 잠시 뒤 다시 해 주세요'}
    b.disabled=false;
  }
});
$('#v-fgroup').addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;const id=S.grp,g=S.groups[id];if(!g)return;
  if(b.dataset.pick){const i=b.dataset.pick;addSel.has(i)?addSel.delete(i):addSel.add(i);b.setAttribute('aria-pressed',addSel.has(i))}
  else if(b.dataset.item&&g.owner===me){document.activeElement?.blur();const on=new Set(itemsOf(g)),i=b.dataset.item;on.has(i)?on.delete(i):on.add(i);
    try{await updateDoc(doc(fs,'groups',id),{items:ITEMS.map(x=>x[0]).filter(k=>on.has(k))});$('#fg-msg').textContent=''}catch(err){$('#fg-msg').textContent='바꾸지 못했어요'}}
  else if(b.id==='fg-addgo'){if(!addSel.size)return;const t=today(),since={...(g.since||{})};for(const u of addSel)since[u]=t;
    try{await updateDoc(doc(fs,'groups',id),{members:[...g.members,...addSel],since});addSel=new Set();$('#fg-msg').textContent='넣었어요!'}catch(err){$('#fg-msg').textContent='넣지 못했어요'}}
  else if(b.id==='fg-leave'){
    if(b.dataset.sure!=='1'){b.dataset.sure='1';const o=b.textContent;b.textContent='정말요? 한 번 더 누르면 진행해요';setTimeout(()=>{b.dataset.sure='';b.textContent=o},3000);return}
    const rest=g.members.filter(u=>u!==me);
    try{
      if(g.owner===me&&!rest.length)await deleteDoc(doc(fs,'groups',id));
      else if(g.owner===me)await updateDoc(doc(fs,'groups',id),{members:rest,owner:rest[0]});
      else await updateDoc(doc(fs,'groups',id),{members:rest});
      delete S.groups[id];go('fines',true)}
    catch(err){$('#fg-msg').textContent='처리하지 못했어요. 잠시 뒤 다시 해 주세요'}
  }
});
$('#fg-form').addEventListener('submit',async e=>{
  e.preventDefault();const id=S.grp,g=S.groups[id];if(!g||g.owner!==me)return;
  const rules={...(g.rules||{})};for(const x of document.querySelectorAll('[data-amt]'))rules[x.dataset.amt]=Math.max(0,Math.round(+x.value||0));
  const name=$('#fg-rn').value.trim()||g.name;
  try{await updateDoc(doc(fs,'groups',id),{rules,name});document.activeElement?.blur();$('#fg-msg').textContent='저장했어요!'}catch(err){$('#fg-msg').textContent='저장하지 못했어요'}
});

/* ---------- 시작 ---------- */
const cfg=window.FIREBASE_CONFIG;
if(!cfg?.apiKey){$('#v-load').textContent='설정이 아직 없어요. config.js에 Firebase 정보를 넣어 주세요.'}
else{
  const app=initializeApp(cfg);auth=getAuth(app);fs=getFirestore(app);
  if(window.USE_EMULATOR){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(fs,'127.0.0.1',8080)}
  onAuthStateChanged(auth,u=>{
    if(u){me=u.uid;S.view=me;if(!signingUp)startData()}
    else{stopAll();me=null;prof=null;profLoaded=false;S.days={};S.fp={};S.dir={};S.shares={};S.reqs=[];S.groups={};S.gf={};S.weeks={};for(const k in pub)delete pub[k];S.page='home';S.date=today();for(const k in photos)delete photos[k];if(location.hash)history.replaceState(null,'',location.pathname);go('auth')}
  });
}
