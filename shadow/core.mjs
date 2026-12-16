// Non-AI market arithmetic only. No trading, publishing, broker, or model access.
export const VERSION='tw-shadow-v1';
export const MAJORS=['2330','2317','2454','2308'];
export function day(s){if(!/^20\d\d-\d\d-\d\d$/.test(s)||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)throw Error('date');return s;}
export function taipei(now=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(now);}
export function taipeiMinute(now){const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));return +p.hour*60+(+p.minute);}
export function num(v){if(!/^[+-]?\d[\d,]*(\.\d+)?$/.test(String(v).trim()))throw Error('number');const n=Number(String(v).replaceAll(',',''));if(!Number.isFinite(n))throw Error('number');return n;}
export function roc(s){const m=String(s).match(/^(\d{3})\/(\d{2})\/(\d{2})$/);return m?day((+m[1]+1911)+'-'+m[2]+'-'+m[3]):null;}
const table=(d,col)=>d.tables?.find(t=>t.fields?.includes(col));
const cell=(t,r,n)=>r[t.fields.indexOf(n)];
function primary(d,date){
 if(d.stat!=='OK'||d.date!==date.replaceAll('-',''))throw Error('date-or-status');
 const t=table(d,'指數'),r=t?.data?.find(r=>r[0]==='發行量加權股價指數');if(!r)throw Error('index');
 const close=num(cell(t,r,'收盤指數')),change=num(cell(t,r,'漲跌點數'))*(String(cell(t,r,'漲跌(+/-)')).includes('-')?-1:1),percent=num(cell(t,r,'漲跌百分比(%)'));
 if(close<=0||close-change<=0||Math.abs(change/(close-change)*100-percent)>.015)throw Error('change-math');
 const v=table(d,'成交金額(元)'),vr=v?.data?.find(r=>/^總計/.test(r[0]));if(!vr)throw Error('volume');
 const turnover=num(cell(v,vr,'成交金額(元)')),trades=num(cell(v,vr,'成交筆數'));if(!Number.isSafeInteger(turnover)||turnover<=0||!Number.isSafeInteger(trades)||trades<=0)throw Error('volume');
 const b=table(d,'股票');if(!b)throw Error('breadth');const breadth={};
 for(const [key,label]of Object.entries({up:'上漲',down:'下跌',flat:'持平'})){const row=b.data.find(r=>String(r[0]).startsWith(label)),m=String(row?.[b.fields.indexOf('股票')]).match(/^(\d[\d,]*)(?:\((\d[\d,]*)\))?$/);if(!m)throw Error('breadth');breadth[key]=num(m[1]);}
 const st=table(d,'證券代號'),stocks={};if(!st)throw Error('stocks');
 for(const symbol of MAJORS){const r=st.data.find(r=>r[0]===symbol);if(!r)throw Error('major-stock-'+symbol);const close=num(cell(st,r,'收盤價')),change=num(cell(st,r,'漲跌價差'))*(String(cell(st,r,'漲跌(+/-)')).includes('-')?-1:1);if(close<=0||close-change<=0)throw Error('stock');stocks[symbol]={symbol,name:String(r[1]),close,change,percent:change/(close-change)*100};}
 return {close,change,percent,previousClose:close-change,turnover,trades,volumeBasis:'MI_INDEX-total',breadth,stocks};
}
function auxValue(code,d,date){
 if(d?.stat!=='OK'||d.date!==date.replaceAll('-',''))return {status:'waiting',dataDate:d?.date||null,value:null};
 if(code==='institutions'){if(!Array.isArray(d.data)||!d.data.length)return {status:'waiting',value:null};const fields=d.fields||[];if(JSON.stringify(fields)!==JSON.stringify(['單位名稱','買進金額','賣出金額','買賣差額']))throw Error('institution-schema');const values=d.data.map(r=>({name:String(r[0]),buy:num(r[1]),sell:num(r[2]),net:num(r[3])}));if(values.some(r=>r.buy-r.sell!==r.net))throw Error('institution-math');return {status:'verified',dataDate:date,fields,values};}
 const t=d.tables?.find(t=>t.fields?.includes('項目'));if(!t?.data?.length)return {status:'waiting',value:null};
 const values={};for(const [key,label,multiplier]of [['finance','融資金額(仟元)',1000],['short','融券(交易單位)',1]]){const row=t.data.find(r=>r[0]===label);if(!row)throw Error('margin-row');const previous=num(cell(t,row,'前日餘額'))*multiplier,current=num(cell(t,row,'今日餘額'))*multiplier;if(!Number.isSafeInteger(previous)||!Number.isSafeInteger(current)||previous<0||current<0)throw Error('margin-number');values[key]={previous,current,change:current-previous,unit:key==='finance'?'TWD':'trading-unit'};}return {status:'verified',dataDate:date,values};
}
export function verifyBundle(raw,date,{now=new Date(),observations={},run={}}={}){
 day(date);if(date>taipei(now))throw Error('future-date');
 if(date===taipei(now)&&taipeiMinute(now)<840)throw Error('before-1400');
 const errors=[],auxErrors=[];let facts=null;
 try{
  const a=primary(raw.index,date),b=primary(raw.check,date),fieldErrors={};
  const f=structuredClone(a);
  for(const key of Object.keys(a))if(JSON.stringify(a[key])!==JSON.stringify(b[key])){fieldErrors[key]='official-interface-conflict';f[key]=null;}
  const o=raw.ohlc;if(o?.stat!=='OK')throw Error('ohlc');const row=o.data?.find(r=>roc(r[0])===date);if(!row)throw Error('ohlc-date');
  const [open,high,low,close]=row.slice(1,5).map(num);if(low>Math.min(open,close)||high<Math.max(open,close)||low>high||low<=0)throw Error('ohlc-conflict');
  if(f.close!==null&&close!==f.close){fieldErrors.close='ohlc-conflict';f.close=null;}
  facts={...f,open,high,low,range:Number((high-low).toFixed(2)),fieldErrors};
  const v=raw.volume?.stat==='OK'?raw.volume.data?.find(r=>roc(r[0])===date):null;
  if(v)for(const [key,value]of [['turnover',num(v[2])],['trades',num(v[3])],['close',num(v[4])]])if(facts[key]!==null&&value!==facts[key]){facts.fieldErrors[key]='FMTQIK-conflict';facts[key]=null;}
  facts.volumeCrosscheck=v&&!facts.fieldErrors.turnover&&!facts.fieldErrors.trades?'matched':v?'conflict':'awaiting-FMTQIK';
 }catch(e){errors.push(e.message);facts=null;}
 const supplemental={};for(const k of ['institutions','margin'])try{supplemental[k]=auxValue(k,raw[k],date);}catch(e){supplemental[k]={status:'conflict',value:null};auxErrors.push(k+':'+e.message);}
 return {schema:VERSION,market:'TW',tradingDate:date,coreStatus:errors.length?'waiting-or-conflict':Object.keys(facts.fieldErrors).length?'partially-verified':'verified',facts,supplemental,errors,auxErrors,observations,run,verifiedAt:now.toISOString(),analysis:{status:'not-generated',snapshotHash:null,text:null},publication:{mode:'private-shadow',publicWrites:0}};
}
export function formatFacts(s){
 if(!['verified','partially-verified'].includes(s.coreStatus)||!s.facts)throw Error('unverified');return formatMarket(s.facts,s.tradingDate);
}
export function formatMarket(f,tradingDate){const n=(v,d=2)=>v===null||v===undefined?'待核實':v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}),chg=v=>v===null?'待核實':(v>=0?'+':'−')+n(Math.abs(v)),arrow=v=>v===null?'':v>=0?'↑':'↓';
 return `台股核心行情｜${tradingDate} 正式日盤收盤\n\n🔳 大盤收盤\n▫️ 加權指數${chg(f.change)}${arrow(f.change)}${n(f.percent===null?null:Math.abs(f.percent))}%＝${n(f.close)}點\n▫️ 開盤${n(f.open)}點｜最高${n(f.high)}點｜最低${n(f.low)}點\n▫️ 高低差${n(f.range)}點\n▫️ 成交金額${n(f.turnover===null?null:f.turnover/1e8)}億元｜成交筆數${n(f.trades,0)}筆\n▫️ 上漲${n(f.breadth?.up,0)}家、下跌${n(f.breadth?.down,0)}家、持平${n(f.breadth?.flat,0)}家\n\n🔳 主要權值股\n`+MAJORS.map(k=>{const x=f.stocks?.[k];if(!x)return `▫️ ${k}：來源衝突，待核實`;return `▫️ ${x.name}（${k}）${chg(x.change)}${arrow(x.change)}${n(Math.abs(x.percent))}%＝${n(x.close)}元`;}).join('\n');
}
export function compareArticle(s,a){
 if(!['verified','partially-verified'].includes(s.coreStatus))return {status:'not-comparable',reason:'unverified'};
 return compareFacts(s.facts,s.tradingDate,a);
}
export function compareFacts(facts,tradingDate,a){
 const s={facts,tradingDate};
 if(!a||a.dataDate!==s.tradingDate)return {status:'waiting',reason:'formal-article-date'};
 const b=a.body||'',n=v=>String(v).replaceAll(',',''),checks={};
 const pick=(key,pattern,value,tol=0.011)=>{if(value===null||value===undefined){checks[key]={status:'isolated',reason:'source-conflict'};return;}const m=b.match(pattern);checks[key]=!m?{status:'missing',expected:value}:{status:Math.abs(Number(n(m[1]))-value)<=tol?'matched':'different',expected:value,actual:Number(n(m[1]))};};
 pick('close',/加權指數[^\n＝]*＝([\d,.]+)點/,s.facts.close);
 pick('open',/開盤([\d,.]+)點/,s.facts.open);pick('high',/最高([\d,.]+)點/,s.facts.high);pick('low',/最低([\d,.]+)點/,s.facts.low);pick('range',/高低差([\d,.]+)點/,s.facts.range);
 pick('turnoverYi',/成交金額([\d,.]+)億元/,s.facts.turnover===null?null:s.facts.turnover/1e8);pick('trades',/成交筆數[：:]?\s*([\d,]+)筆/,s.facts.trades,0);
 for(const [k,label] of Object.entries({up:'上漲',down:'下跌',flat:'持平'}))pick('breadth.'+k,new RegExp(label+'([\\d,]+)家'),s.facts.breadth?.[k]??null,0);
 const m=b.match(/加權指數\s*([+＋−－-]?)[\s]*([\d,.]+)[↑↓]([\d.]+)%/);checks.change=m?{status:Math.abs(Number(n(m[2]))*(/[−－-]/.test(m[1])?-1:1)-s.facts.change)<.011?'matched':'different'}:{status:'missing'};checks.percent=m?{status:Math.abs(Number(m[3])-Math.abs(s.facts.percent))<.011?'matched':'different'}:{status:'missing'};
 for(const k of MAJORS){const x=s.facts.stocks?.[k];if(!x){checks['stock.'+k]={status:'isolated'};continue;}pick('stock.'+k+'.close',new RegExp('（'+k+'）[^\\n＝]*＝([\\d,.]+)元'),x.close);const m=b.match(new RegExp('（'+k+'）\\s*([+＋−－-]?)([\\d,.]+)[↑↓]([\\d.]+)%'));checks['stock.'+k+'.change']=m?{status:Math.abs(Number(n(m[2]))*(/[−－-]/.test(m[1])?-1:1)-x.change)<.011?'matched':'different'}:{status:'missing'};checks['stock.'+k+'.percent']=m?{status:Math.abs(Number(m[3])-Math.abs(x.percent))<.011?'matched':'different'}:{status:'missing'};}
 return {status:Object.values(checks).every(v=>v.status==='matched')?'matched':'partial-or-different',articleId:a.id,articleRevision:a.revision||null,fields:checks};
}
export function previewHtml(s,label='私有影子預覽'){
 const e=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 return '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex,nofollow"><title>台股私有影子預覽</title><style>body{font:18px/1.65 system-ui;background:white;color:black;max-width:850px;margin:auto;padding:24px}pre{white-space:pre-wrap;font:inherit}.notice{border:1px solid #aaa;padding:12px}</style><p class="notice">'+e(label)+'；僅供站長驗證，未公開發布。資料日期：'+e(s.tradingDate)+'</p><pre>'+e(['verified','partially-verified'].includes(s.coreStatus)?formatFacts(s):'核心資料尚未通過核對：'+s.errors.join('、'))+'</pre><p>'+e(Object.keys(s.facts?.fieldErrors||{}).length?'衝突欄位已隔離：'+Object.keys(s.facts.fieldErrors).join('、'):'')+'</p><p>AI分析：尚未生成。法人及資券另存補充資料，不阻擋已核實核心行情。</p>';
}
