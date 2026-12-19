// Timestamp policy for indicative gold quotes. A successful HTTP response is not freshness.
// All times are ISO strings or epoch milliseconds. Unknown source time is never LIVE.
export const PRICE_WINDOWS=Object.freeze({liveMs:5*60000,delayedMs:15*60000,futureToleranceMs:2*60000});
export function epoch(value){if(value==null||value==='')return 0;const n=typeof value==='number'?value:Date.parse(value);return Number.isFinite(n)&&n>0?n:0;}
// Global spot gold trades Sunday evening to Friday evening. Approximation in UTC (exact in winter, one hour off in US summer time).
export function marketClosed(now=Date.now()){const d=new Date(now),day=d.getUTCDay(),m=d.getUTCHours()*60+d.getUTCMinutes();return day===6||(day===5&&m>=22*60)||(day===0&&m<23*60);}
export const CLOSED_MAX_AGE_MS=72*3600000;
// One card per closed day. On a closed day every slot carries the same last-close price, so three
// cards would read as three updates. This lives here rather than in the workflow because any run -
// a late scheduled one or a hand dispatch - passes through it, and because the guard that watches for
// a missing card has to read the same rule instead of inferring intent from an empty slot
// (19 Dec 2026: a Saturday slot the poster had correctly skipped was dispatched as if it were missed,
// and a green run that published nothing was reported as a late card).
export function closedDayCard(posts, dayKey, now=Date.now()){
  const t = typeof now === 'number' ? now : Date.parse(now);
  if(!Number.isFinite(t) || !marketClosed(t))return null;
  return (posts||[]).find(x=>x.day===dayKey&&!x.status)||null;
}
// What the guard asks: is this slot supposed to produce a card at all?
//   recorded  a decision already exists for the slot (posted, skipped, deferred) - nothing is missing
//   not-due   a closed day that already has its one card
//   due       no card, and no rule says today is done
export function slotDuty(posts, dayKey, slotKey, slotAt){
  const list = posts||[];
  if(list.some(x=>x.key===slotKey))return {duty:'recorded'};
  const closed = closedDayCard(list, dayKey, slotAt);
  if(closed)return {duty:'not-due', reason:'closed day: '+closed.key+' already posted, one card per closed day', closedCard:closed};
  return {duty:'due'};
}
export function priceState(quote,now=Date.now()){
 if(!quote||!Number.isFinite(quote.g24)||quote.g24<=0)return {state:'UNAVAILABLE',sourceAt:null,ageMs:null,usable:false};
 const at=epoch(quote.sourceAt),age=at?now-at:null;
 if(!at||age < -PRICE_WINDOWS.futureToleranceMs)return {state:'STALE',sourceAt:at||null,ageMs:age,usable:false};
 if(marketClosed(now)&&age<=CLOSED_MAX_AGE_MS)return {state:'CLOSED',sourceAt:at,ageMs:Math.max(0,age),usable:true};
 const state=age<=PRICE_WINDOWS.liveMs?'LIVE':age<=PRICE_WINDOWS.delayedMs?'DELAYED':'STALE';
 return {state,sourceAt:at,ageMs:Math.max(0,age),usable:state==='LIVE'||state==='DELAYED'};
}
export function priceLabel(state,lang='en',sourceAt,zone){
 const labels=lang==='ar'?{LIVE:'LIVE · سعر مرجعي حديث',DELAYED:'DELAYED · سعر مرجعي متأخر',STALE:'STALE · آخر سعر محفوظ، ليس مباشراً',UNAVAILABLE:'UNAVAILABLE · السعر غير متاح',CLOSED:'آخر إغلاق · السوق العالمي مغلق في عطلة الأسبوع، وهذا آخر سعر مرجعي'}:lang==='de'?{LIVE:'LIVE · aktueller Referenzkurs',DELAYED:'VERZÖGERT · verzögerter Referenzkurs',STALE:'VERALTET · gespeicherter Kurs, nicht live',UNAVAILABLE:'NICHT VERFÜGBAR · kein Kurs verfügbar',CLOSED:'LETZTER SCHLUSS · Weltgoldmarkt am Wochenende geschlossen, letzter Referenzkurs'}:lang==='es'?{LIVE:'EN VIVO · referencia reciente',DELAYED:'CON RETRASO · referencia con retraso',STALE:'DESFASADO · cotización guardada, no en vivo',UNAVAILABLE:'NO DISPONIBLE · sin cotización',CLOSED:'ÚLTIMO CIERRE · mercado mundial del oro cerrado el fin de semana, última referencia'}:lang==='fr'?{LIVE:'EN DIRECT · cours de référence récent',DELAYED:'DIFFÉRÉ · cours de référence différé',STALE:'PÉRIMÉ · cours enregistré, pas en direct',UNAVAILABLE:'INDISPONIBLE · aucun cours disponible',CLOSED:'DERNIÈRE CLÔTURE · marché mondial de l\'or fermé le week-end, dernier cours de référence'}:lang==='pt'?{LIVE:'AO VIVO · cotação de referência recente',DELAYED:'ATRASADO · cotação de referência atrasada',STALE:'DESATUALIZADO · cotação salva, não ao vivo',UNAVAILABLE:'INDISPONÍVEL · nenhuma cotação disponível',CLOSED:'ÚLTIMO FECHAMENTO · mercado mundial do ouro fechado no fim de semana, última cotação de referência'}:lang==='ja'?{LIVE:'リアルタイム · 最新の参照価格',DELAYED:'遅延 · 遅れた参照価格',STALE:'古い情報 · 保存された価格（リアルタイムではありません）',UNAVAILABLE:'取得不可 · 利用できる価格がありません',CLOSED:'前回終値 · 世界の金市場は週末休場のため、最後の参照価格を表示しています'}:lang==='ko'?{LIVE:'실시간 · 최신 참고 시세',DELAYED:'지연 · 지연된 참고 시세',STALE:'오래된 정보 · 저장된 시세(실시간 아님)',UNAVAILABLE:'사용 불가 · 이용 가능한 시세 없음',CLOSED:'직전 종가 · 세계 금 시장이 주말 휴장이라 마지막 참고 시세를 표시합니다'}:{LIVE:'LIVE · recent reference quote',DELAYED:'DELAYED · delayed reference quote',STALE:'STALE · saved quote, not live',UNAVAILABLE:'UNAVAILABLE · no quote available',CLOSED:'LAST CLOSE · global gold market closed for the weekend, last reference quote'};
 let out=labels[state]||labels.UNAVAILABLE;
 if(state==='CLOSED'||state==='STALE'||state==='DELAYED'){const t=epoch(sourceAt);if(t){try{out+=' · '+new Intl.DateTimeFormat(lang==='ar'?'ar-EG-u-nu-latn':lang==='de'?'de-DE':lang==='es'?'es-ES':lang==='fr'?'fr-FR':lang==='pt'?'pt-BR':lang==='ja'?'ja-JP':lang==='ko'?'ko-KR':'en-GB',{timeZone:zone||'Africa/Cairo',dateStyle:'medium',timeStyle:'short'}).format(new Date(t));}catch(e){}}}
 return out;
}
