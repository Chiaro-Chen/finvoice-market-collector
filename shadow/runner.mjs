// GitHub runner: fixed official endpoints, bounded downloads, no AI or publishing.
import {taipei,taipeiMinute} from './core.mjs';
const max=1048576;
export function officialUrl(source,date){const d=date.replaceAll('-','');const map={index:'https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?response=json&date='+d+'&type=ALLBUT0999',check:'https://www.twse.com.tw/exchangeReport/MI_INDEX?response=json&date='+d+'&type=ALLBUT0999',ohlc:'https://www.twse.com.tw/indicesReport/MI_5MINS_HIST?response=json&date='+d,volume:'https://www.twse.com.tw/exchangeReport/FMTQIK?response=json&date='+d,institutions:'https://www.twse.com.tw/fund/BFI82U?response=json&dayDate='+d+'&type=day',margin:'https://www.twse.com.tw/exchangeReport/MI_MARGN?response=json&selectType=MS&date='+d};if(!map[source])throw Error('source');return map[source];}
export async function bounded(r,limit=max){if(!r.ok)throw Error('HTTP-'+r.status);const reader=r.body.getReader();let n=0,parts=[];for(;;){const x=await reader.read();if(x.done)break;n+=x.value.length;if(n>limit){await reader.cancel();throw Error('size');}parts.push(x.value);}const out=new Uint8Array(n);let at=0;for(const x of parts){out.set(x,at);at+=x.length;}return new TextDecoder().decode(out);}
async function main(){
 const time=new Date();let date=taipei(time);if(taipeiMinute(time)<840||taipeiMinute(time)>1439){console.log(JSON.stringify({status:'outside-window',officialRequests:0}));return;}
 const origin=process.env.SHADOW_ORIGIN,audience=process.env.SHADOW_AUDIENCE;
 if(!origin||!audience){console.log(JSON.stringify({status:'not-configured',officialRequests:0}));return;}
 const target=new URL(origin);if(target.protocol!=='https:'||target.username||target.password||target.pathname!=='/'||target.search||target.hash)throw Error('origin');
 if(!process.env.ACTIONS_ID_TOKEN_REQUEST_URL||!process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)throw Error('github-oidc-unavailable');
 async function api(action,body,method='POST'){
  const url=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);if(url.protocol!=='https:'||!url.hostname.endsWith('.actions.githubusercontent.com'))throw Error('oidc-request-host');url.searchParams.set('audience',audience);
  const id=await fetch(url,{headers:{authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error',signal:AbortSignal.timeout(10000)}).then(r=>r.json());if(!id.value)throw Error('oidc-token');
  const r=await fetch(new URL('/api/market-shadow/v1/'+action+(method==='GET'?'?date='+date:''),target),{method,headers:{authorization:'Bearer '+id.value,'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify({date,...body})}),redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('service-'+r.status);return r.json();
 }
 const pending=await api('pending',{},'GET');let requests=0;const dates=[...new Set([date,...pending.dates])];for(const targetDate of dates){date=targetDate;const state=await api('state',{},'GET');
 for(const source of ['index','check','ohlc','volume','institutions','margin']){
  const prev=state.sources?.[source];if((prev?.attempts||0)>=8)continue;if(state.snapshot?.coreStatus==='verified'&&['index','check','ohlc'].includes(source))continue;if(source==='volume'&&state.snapshot?.facts?.volumeCrosscheck==='matched')continue;if(['institutions','margin'].includes(source)&&state.snapshot?.supplemental?.[source]?.status==='verified')continue;if(date===taipei(time)&&((source==='institutions'&&taipeiMinute(time)<900)||(source==='margin'&&taipeiMinute(time)<1140)))continue;if(prev?.nextDueAt&&Date.parse(prev.nextDueAt)>time.getTime())continue;
  // A ticket is required for EACH external request; no retry inside a ticket.
  const requestId=date+'-'+source+'-'+(process.env.GITHUB_RUN_ATTEMPT||'1');let ticket;
  try{ticket=await api('reserve',{source,requestId});}catch{continue;}
  if(ticket.used)continue;let raw=null,error=null;
  try{requests++;raw=await bounded(await fetch(officialUrl(source,date),{redirect:'error',headers:{'User-Agent':'FinanceVoice/1.0 public official market collector'},signal:AbortSignal.timeout(10000)}));JSON.parse(raw);}catch(e){raw=null;error=String(e.message).slice(0,80);}
  await api('source',{source,ticket:ticket.id,raw,error});
 }
 const result=await api('verify',{});const comparison=await api('compare',{});
 console.log(JSON.stringify({runId:process.env.GITHUB_RUN_ID,status:result.status,eligibleSchedule:result.eligibleSchedule,readback:result.readback,comparison:comparison.status,officialRequests:requests,publicWrites:0}));}
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)main().catch(()=>{console.log(JSON.stringify({status:'failed-check-private-service-log',publicWrites:0}));process.exitCode=1;});
