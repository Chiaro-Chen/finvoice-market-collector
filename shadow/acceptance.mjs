import {taipei} from './core.mjs';
// Only real official calendar dates and entirely scheduled provenance may count.
export function acceptance(records,calendar){
 if(calendar?.status!=='official-verified'||!calendar.source||!calendar.sha256||!Array.isArray(calendar.completedTradingDays))return {passed:false,validDays:0,reason:'official-calendar-not-verified',days:[]};
 const expected=[...new Set(calendar.completedTradingDays)].sort().slice(-5),days=[];
 for(const date of expected){const r=records.find(x=>x.date===date),s=r?.snapshot,core=['index','check','ohlc'];const checks={latestAttempt:r?.status==='verified'&&r?.lastVerification?.status==='verified',snapshot:s?.coreStatus==='verified',comparison:r?.comparison?.status==='matched',scheduled:s?.run?.event==='schedule'&&r?.comparison?.event==='schedule',sourceProvenance:core.every(k=>s?.observations?.[k]?.event==='schedule'&&s.observations[k].runId&&taipei(new Date(s.observations[k].obtainedAt))===date),sameDay:!!s?.verifiedAt&&taipei(new Date(s.verifiedAt))===date,realRunMetadata:!!s?.run?.workflowStartedAt&&!!s?.run?.workflowCreatedAt};days.push({date,checks,passed:Object.values(checks).every(Boolean)});}
 return {passed:expected.length===5&&days.every(x=>x.passed),validDays:days.filter(x=>x.passed).length,required:5,days};
}
