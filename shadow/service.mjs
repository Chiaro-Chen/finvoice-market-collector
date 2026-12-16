import {day,taipei,taipeiMinute,verifyBundle,previewHtml,compareArticle} from './core.mjs';
export const PREFIX='private/market-shadow-v1/';
export const SOURCES=['index','check','ohlc','volume','institutions','margin'];
export const ISSUER='https://token.actions.githubusercontent.com';
const enc=new TextEncoder();
export const digest=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');
function decode(s){if(!/^[A-Za-z0-9_-]+$/.test(s))throw Error('jwt-encoding');return Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));}
export async function oidc(token,grant,{now=Date.now(),jwks}={}){
 if(!grant?.enabled||grant.scope!=='tw-shadow-private'||grant.revokedAt||!Number.isFinite(Date.parse(grant.expiresAt))||Date.parse(grant.expiresAt)<=now)throw Error('grant-disabled');
 for(const k of ['audience','subject','repositoryId','repository','ref','workflowRef','commit'])if(typeof grant[k]!=='string'||!grant[k])throw Error('grant-config');
 if(typeof token!=='string'||token.length>16000)throw Error('jwt');const parts=token.split('.');if(parts.length!==3)throw Error('jwt');
 const h=JSON.parse(new TextDecoder().decode(decode(parts[0]))),c=JSON.parse(new TextDecoder().decode(decode(parts[1])));
 if(h.alg!=='RS256'||typeof h.kid!=='string'||h.jku||h.x5u)throw Error('jwt-header');
 const sec=now/1000;
 for(const [field,expected]of Object.entries({iss:ISSUER,aud:grant.audience,sub:grant.subject,repository_id:grant.repositoryId,repository:grant.repository,ref:grant.ref,workflow_ref:grant.workflowRef,sha:grant.commit}))if(String(c[field])!==expected)throw Error('claims-'+field);
 if(!['schedule','workflow_dispatch'].includes(c.event_name)||!/^\d+$/.test(c.run_id||''))throw Error('event');
 if(![c.exp,c.iat,c.nbf].every(Number.isFinite)||c.exp<=sec||c.iat>sec+30||c.nbf>sec+30||c.iat<sec-600||c.exp-c.iat>600||c.exp<c.iat||typeof c.jti!=='string')throw Error('jwt-time');
 const keys=await jwks(h.kid),j=keys.keys?.find(k=>k.kid===h.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256'));if(!j)throw Error('kid');
 const key=await crypto.subtle.importKey('jwk',j,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),enc.encode(parts[0]+'.'+parts[1])))throw Error('signature');
 return {runId:c.run_id,event:c.event_name,sha:c.sha,eligibleSchedule:c.event_name==='schedule'};
}
export function createService({bucket,grant,now=()=>new Date(),jwks,loadGrant=async()=>grant,isOwner=()=>false,resolveArticle=async()=>null,getRunInfo=async()=>null,revokeGrant,reserveSharedBudget,termsConfirmed=false,budgetCoordinatorReady=false}={}){
 const headers={'cache-control':'private, no-store','x-robots-tag':'noindex, nofollow','content-type':'application/json;charset=utf-8'};
 const reply=(x,status=200)=>new Response(JSON.stringify(x),{status,headers});
 const read=async k=>{const o=await bucket.get(PREFIX+k);return o?{data:await o.json(),etag:o.etag}:null;};
 async function cas(k,fn){for(let i=0;i<5;i++){const old=await read(k),data=await fn(old?.data);const p=await bucket.put(PREFIX+k,JSON.stringify(data),{onlyIf:old?{etagMatches:old.etag}:{etagDoesNotMatch:'*'}});if(p)return data;}throw Error('cas-conflict');}
 async function payload(r){const reader=r.body?.getReader();if(!reader)throw Error('body');let n=0,chunks=[];for(;;){const q=await reader.read();if(q.done)break;n+=q.value.length;if(n>2200000){await reader.cancel();throw Error('body-limit');}chunks.push(q.value);}const out=new Uint8Array(n);let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}return JSON.parse(new TextDecoder().decode(out));}
 return async function handle(r){
  const u=new URL(r.url),time=now();
  if(u.pathname==='/admin/market-shadow'){
   if(!await isOwner(r))return reply({error:'owner-only'},403);
   try{const date=day(u.searchParams.get('date')||taipei(time)),s=await read('days/'+date+'.json');return new Response(s?.data.snapshot?previewHtml(s.data.snapshot,s.data.status==='verified-core-latest-attempt-failed'?'最新來源核對失敗，以下保留前次已核對快照':'私有影子預覽'):'<meta charset="utf-8"><p>尚無私有影子快照。</p>',{headers:{...headers,'content-type':'text/html;charset=utf-8'}});}catch{return reply({error:'invalid-date'},400);}
  }
  if(!u.pathname.startsWith('/api/market-shadow/v1/'))return reply({error:'no-route'},404);
  let currentGrant;try{currentGrant=await loadGrant();}catch{return reply({error:'grant-unavailable'},503);}if(!currentGrant?.enabled)return reply({error:'shadow-not-enabled'},currentGrant?.revokedAt?403:503);
  let claims;try{const token=(r.headers.get('x-market-oidc')||r.headers.get('authorization'))?.match(/^Bearer (.+)$/)?.[1];claims=await oidc(token,currentGrant,{now:time.getTime(),jwks});}catch(e){const reason=/^(jwt|claims|grant|kid|signature|jwks)/.test(e.message||'')?e.message:/Invalid redirect/i.test(e.message||'')?'fetch-redirect-runtime':'verification-failed';console.error('market-shadow-oidc-denied:'+reason);return reply({error:'unauthorized'},403);}
  try{
   const action=u.pathname.slice('/api/market-shadow/v1/'.length);if(!['probe','revoke-self','state','pending','reserve','source','verify','compare'].includes(action))return reply({error:'scope'},403);
   if(currentGrant.probeOnly&&!['probe','revoke-self'].includes(action))return reply({error:'probe-only-scope'},403);
   if(action==='revoke-self'&&r.method==='POST'){
    if(!currentGrant.probeOnly||typeof revokeGrant!=='function')return reply({error:'scope'},403);
    const g=await revokeGrant(currentGrant,time);return reply({revoked:!g.enabled&&!!g.revokedAt,publicWrites:0});
   }
   if(action==='probe'&&['GET','POST'].includes(r.method)){
    const input=r.method==='POST'?await payload(r):{},started=performance.now(),v=await getRunInfo(claims.runId,currentGrant,input.githubReadToken);
    if(!v||String(v.id)!==claims.runId||v.event!==claims.event||v.head_sha!==claims.sha)throw Error('run-metadata-unavailable');
    const record={runId:claims.runId,event:claims.event,workflowCreatedAt:v.created_at,workflowStartedAt:v.run_started_at,observedAt:time.toISOString(),scope:'tw-shadow-private',probeOnly:!!currentGrant.probeOnly,eligibleSchedule:false,officialMarketRequests:0,publicWrites:0};
    const key=PREFIX+'probe/'+claims.runId+'.json',text=JSON.stringify(record);await bucket.put(key,text,{onlyIf:{etagDoesNotMatch:'*'}});const back=await bucket.get(key);if(!back||await back.text()!==text)throw Error('probe-readback');
    return reply({authorized:true,runId:claims.runId,event:claims.event,probeOnly:!!currentGrant.probeOnly,readback:true,elapsedMs:performance.now()-started,storedBytes:enc.encode(text).length,eligibleSchedule:false,publicWrites:0});
   }
   if(action==='pending'&&r.method==='GET'){const page=await bucket.list({prefix:PREFIX+'days/',limit:100});if(page.truncated)throw Error('pending-pagination-required');const dates=[];for(const o of page.objects){const x=await bucket.get(o.key),s=await x.json();if(Date.parse(s.date+'T00:00:00Z')>=Date.parse(taipei(time)+'T00:00:00Z')-7*86400000&&(s.snapshot?.coreStatus!=='verified'||['institutions','margin'].some(k=>s.snapshot?.supplemental?.[k]?.status!=='verified')))dates.push(s.date);}return reply({dates});}
   const input=r.method==='GET'?{date:u.searchParams.get('date')}:await payload(r),date=day(input.date),k='days/'+date+'.json';
   if(date>taipei(time))return reply({error:'future'},400);
   if(action==='state'&&r.method==='GET')return reply((await read(k))?.data||{date,status:'not-started'});
   if(r.method!=='POST')return reply({error:'method'},405);
   if(Date.parse(date+'T00:00:00Z')<Date.parse(taipei(time)+'T00:00:00Z')-7*86400000||(date===taipei(time)&&taipeiMinute(time)<840))return reply({error:'outside-current-afterclose'},409);
   const initial=()=>({date,status:'waiting',sources:{},reservations:{},runRecords:{},snapshot:null,comparison:null});
   async function runStamp(){const k='runs/'+claims.runId+'.json',old=await read(k);let x=old?.data;if(!x){const v=await getRunInfo(claims.runId,currentGrant,input.githubReadToken);if(!v||String(v.id)!==claims.runId||v.event!==claims.event||v.head_sha!==claims.sha||!Number.isFinite(Date.parse(v.created_at))||!Number.isFinite(Date.parse(v.run_started_at))||Date.parse(v.run_started_at)>time.getTime()+30000||Date.parse(v.created_at)>time.getTime()+30000)throw Error('run-metadata-unavailable');x={runId:claims.runId,event:claims.event,sha:claims.sha,workflowCreatedAt:v.created_at,workflowStartedAt:v.run_started_at};await bucket.put(PREFIX+k,JSON.stringify(x),{onlyIf:{etagDoesNotMatch:'*'}});}return {...claims,...x,nominalWindowStart:date+'T14:00:00+08:00',nominalBasis:'configured-daily-window-not-GitHub-enqueue-proof',seenAt:time.toISOString()};}
   if(action==='reserve'){
    if(!termsConfirmed||!budgetCoordinatorReady||typeof reserveSharedBudget!=='function')return reply({error:'terms-and-shared-budget-not-approved'},503);
    if(!SOURCES.includes(input.source)||!/^[-a-zA-Z0-9]{8,100}$/.test(input.requestId||''))throw Error('source-or-request');const stamp=await runStamp();
    const id=claims.runId+'-'+input.requestId,existing=(await read(k))?.data.reservations?.[id];
    if(existing){if(existing.source!==input.source)throw Error('idempotency-conflict');return reply(existing);}
    // Adapter MUST atomically enforce the existing combined 64-request daily cap.
    // It must be idempotent on this key. No private-ledger-only quota is accepted.
    const budget=await reserveSharedBudget({date:taipei(time),tradingDate:date,id:'tw-shadow:'+id,limit:64,bytes:1048576});if(!budget?.reserved)return reply({error:'shared-budget-denied'},429);
    const value=await cas(k,old=>{const s=old||initial(),prior=s.reservations[id];if(prior){if(prior.source!==input.source)throw Error('idempotency-conflict');return s;}
     const prev=s.sources[input.source];if(prev?.nextDueAt&&Date.parse(prev.nextDueAt)>time.getTime())throw Error('not-due');if((prev?.attempts||0)>=8)throw Error('attempts-exhausted');
     const ticket={source:input.source,runId:claims.runId,id,issuedAt:time.toISOString(),expiresAt:new Date(time.getTime()+120000).toISOString(),used:false};s.reservations[id]=ticket;s.sources[input.source]={...prev,status:'leased',attempts:(prev?.attempts||0)+1,nextDueAt:new Date(time.getTime()+Math.min(120,15*2**(prev?.attempts||0))*60000).toISOString()};s.runRecords[claims.runId]=stamp;return s;});
    return reply(value.reservations[id]);
   }
   if(action==='source'){
    if(typeof input.ticket!=='string'||!SOURCES.includes(input.source))throw Error('source');
    const state=(await read(k))?.data,t=state?.reservations[input.ticket];if(!t||t.source!==input.source||t.runId!==claims.runId)throw Error('ticket');
    const raw=input.raw??null;if(raw!==null&&(typeof raw!=='string'||enc.encode(raw).length>1048576))throw Error('raw-limit');
    const hash=await digest(JSON.stringify({source:input.source,raw,error:input.error||null}));
    if(t.used){if(t.hash!==hash)throw Error('idempotency-conflict');return reply({duplicate:true,hash});}
    if(Date.parse(t.expiresAt)<time.getTime())throw Error('ticket-expired');
    let rawKey=null;if(raw!==null){JSON.parse(raw);rawKey='raw/'+date+'/'+input.source+'/'+hash+'.json';await bucket.put(PREFIX+rawKey,raw,{onlyIf:{etagDoesNotMatch:'*'}});const o=await bucket.get(PREFIX+rawKey);if(!o||await o.text()!==raw)throw Error('raw-readback');}
    await cas(k,s=>{const t=s.reservations[input.ticket];if(t.used){if(t.hash!==hash)throw Error('idempotency-conflict');return s;}t.used=true;t.hash=hash;s.sources[input.source]={...s.sources[input.source],status:raw?'received-unverified':'waiting-source',rawKey,hash,runId:claims.runId,event:claims.event,obtainedAt:time.toISOString(),error:raw?null:String(input.error||'unavailable').slice(0,100)};return s;});return reply({stored:true,hash});
   }
   if(action==='verify'){
    const state=(await read(k))?.data;if(!state)return reply({error:'not-started'},409);const raw={},obs={},stamp=await runStamp();
    for(const [source,s]of Object.entries(state.sources)){if(s.rawKey){const o=await bucket.get(PREFIX+s.rawKey);if(o){raw[source]=await o.json();obs[source]={hash:s.hash,obtainedAt:s.obtainedAt,runId:s.runId,event:s.event};}}}
    const snapshot=verifyBundle(raw,date,{now:time,observations:obs,run:stamp}),hash=await digest(JSON.stringify(snapshot));
    await bucket.put(PREFIX+'snapshots/'+date+'/'+hash+'.json',JSON.stringify(snapshot),{onlyIf:{etagDoesNotMatch:'*'}});
    const reread=await bucket.get(PREFIX+'snapshots/'+date+'/'+hash+'.json');if(!reread||await digest(await reread.text())!==hash)throw Error('snapshot-readback');
    const state2=await cas(k,s=>{s.lastVerification={hash,status:snapshot.coreStatus,at:time.toISOString(),errors:snapshot.errors};if(['verified','partially-verified'].includes(snapshot.coreStatus)||!['verified','partially-verified'].includes(s.snapshot?.coreStatus)){s.snapshot=snapshot;s.snapshotHash=hash;s.status=snapshot.coreStatus;s.completedAt=snapshot.coreStatus==='verified'?time.toISOString():null;}else s.status='verified-core-latest-attempt-failed';s.runRecords[claims.runId]=stamp;return s;});
    return reply({status:state2.status,hash,readback:true,eligibleSchedule:claims.eligibleSchedule,publicWrites:0});
   }
   if(action==='compare'){
    const s=(await read(k))?.data;if(!s?.snapshot)throw Error('snapshot');const stamp=await runStamp(),a=await resolveArticle(date),comparison=compareArticle(s.snapshot,a);await cas(k,s=>({...s,comparison:{...comparison,snapshotHash:s.snapshotHash,checkedAt:time.toISOString(),event:claims.event,runId:claims.runId,workflowStartedAt:stamp.workflowStartedAt}}));return reply(comparison);
   }
  }catch(e){return reply({error:String(e.message).slice(0,100)},409);}
 };
}
let keyCache=null,keyCacheUntil=0;
export async function githubJwks(kid){if(keyCache&&Date.now()<keyCacheUntil&&(!kid||keyCache.keys?.some(k=>k.kid===kid)))return keyCache;const r=await fetch(ISSUER+'/.well-known/jwks',{redirect:'manual',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('jwks');const t=await r.text();if(t.length>65536)throw Error('jwks-size');keyCache=JSON.parse(t);keyCacheUntil=Date.now()+300000;return keyCache;}
export async function githubRunInfo(id,grant,readToken){if(!/^\d+$/.test(id)||!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(grant.repository))throw Error('run-id');const r=await fetch('https://api.github.com/repos/'+grant.repository+'/actions/runs/'+id,{headers:{accept:'application/vnd.github+json','User-Agent':'FinanceVoice-market-shadow',...(typeof readToken==='string'&&/^[A-Za-z0-9_]{20,512}$/.test(readToken)?{authorization:'Bearer '+readToken}:{})},redirect:'manual',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('run-api-'+r.status);const t=await r.text();if(t.length>131072)throw Error('run-size');return JSON.parse(t);}
