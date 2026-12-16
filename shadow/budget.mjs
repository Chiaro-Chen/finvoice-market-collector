import {PREFIX} from './service.mjs';
// Host must route ALL existing and shadow source reservations through this ledger.
// Approval is required before replacing the existing bgReserve adapter.
export function sharedBudget({bucket,allParticipantsRouted=false,readExistingUsage=async()=>null}={}){
 return async({date,id,bytes})=>{
  if(!allParticipantsRouted)return {reserved:false,reason:'coordinator-not-integrated'};
  if(!/^20\d\d-\d\d-\d\d$/.test(date)||typeof id!=='string'||id.length>160||bytes!==1048576)throw Error('budget-input');
  const k=PREFIX+'budget/'+date+'.json';
  for(let i=0;i<8;i++){
   const o=await bucket.get(k);let s=o?await o.json():null;
   if(!s){const legacy=await readExistingUsage(date);if(legacy&&legacy.day!==date)throw Error('legacy-budget-date');s={day:date,requests:legacy?.requests||0,reservedBytes:legacy?.reservedBytes||0,ids:{},migration:'host-approved-all-participants'};}
   if(s.ids[id])return {reserved:true,duplicate:true,requests:s.requests};
   if(!Number.isInteger(s.requests)||s.requests<0||s.requests>=64||s.reservedBytes+bytes>67108864)return {reserved:false,reason:'daily-cap'};
   s.requests++;s.reservedBytes+=bytes;s.ids[id]=true;
   const put=await bucket.put(k,JSON.stringify(s),{onlyIf:o?{etagMatches:o.etag}:{etagDoesNotMatch:'*'}});if(put)return {reserved:true,requests:s.requests};
  }
  throw Error('budget-concurrent');
 };
}
