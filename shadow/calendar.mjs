// Exact-year TWSE official calendar. No inferred holiday calendar or quant access.
export function validateCalendar(raw,year,{source,obtainedAt,sha256}={}){
 if(raw.stat!=='ok'||Number(raw.queryYear)!==year||!raw.title?.includes(String(year-1911))||JSON.stringify(raw.fields)!==JSON.stringify(['日期','名稱','說明'])||!Array.isArray(raw.data)||raw.data.length<10)throw Error('official-calendar-schema-or-year');
 const closure=new Set(),open=new Set();for(const r of raw.data){const d=r[0];if(!/^20\d\d-\d\d-\d\d$/.test(d)||!d.startsWith(year+'-'))throw Error('calendar-date');const text=r[1]+' '+r[2];if(/開始交易|最後交易/.test(r[1]))open.add(d);else if(/放假|補假|無交易/.test(text))closure.add(d);else throw Error('unknown-calendar-event');}
 const dates=[];for(let n=Date.UTC(year,0,1);n<Date.UTC(year+1,0,1);n+=86400000){const t=new Date(n),d=t.toISOString().slice(0,10);if(open.has(d)||(![0,6].includes(t.getUTCDay())&&!closure.has(d)))dates.push(d);}
 if(!source?.startsWith('https://www.twse.com.tw/holidaySchedule/holidaySchedule?')||!Number.isFinite(Date.parse(obtainedAt))||!sha256?.match(/^[a-f0-9]{64}$/))throw Error('calendar-provenance');
 return {status:'official-verified',source,obtainedAt,sha256,year,validThrough:year+'-12-31',dates,closures:[...closure],emergencyClosureCheckRequired:true};
}
export function calendarDay(calendar,date){if(calendar?.status!=='official-verified'||!date.startsWith(calendar.year+'-')||date>calendar.validThrough)throw Error('calendar-unavailable');return {tradingDate:date,isTradingDay:calendar.dates.includes(date),basis:calendar.sha256};}
