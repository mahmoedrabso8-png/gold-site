// KSA deals channel poster (Phase 1: plain store links, no affiliate). Separate from telegram.mjs and the X workflow.
// Sends at most one due post per run. Skips pending-link posts, expired posts, and does nothing until the bot is channel admin.
import { telegramFetch, chatId } from './telegram-send.mjs';
import fs from 'node:fs';
import { workerPostedCard } from './ksa-card-worker-check.mjs';
import { withPostTime, postLabel } from './ksa-deal-stamp.mjs';
import { nothingDueReason } from './ksa-deals-reason.mjs';
import { sendDue } from './ksa-deal-send.mjs';
import { priceRow, PRICE_SLOT } from './ksa-price-row.mjs';
import { checkRecord, declineEscalation } from './ksa-deals-check.mjs';
const TOKEN=process.env.KSA_DEALS_BOT_TOKEN||process.env.TELEGRAM_BOT_TOKEN;
// 30 Dec 2026: the channel is addressed by its numeric id. The username is gone on purpose: a rename
// takes the old handle away from us and anyone can claim it, so a poster that still says '@uaejobsss'
// either fails or, worse, posts to a stranger. Fill CHANNEL_ID from Bot API getChat before the handle
// changes; until it is filled this poster refuses to run rather than posting to a name.
const CHANNEL_ID=process.env.KSA_DEALS_CHAT||'-1002124987618';
const CHAT=chatId(CHANNEL_ID);
if(typeof CHAT!=='number')throw new Error('KSA_DEALS_CHAT is not the channel numeric id; refusing to post');
const FILE='data/ksa-deals-queue.json';
// What this run found, written down for the slot guard (30 Dec 2026). The guard used to decide from the
// existence of a run, so a run that printed "Nothing due." 78 seconds before its card was due read as a
// decline and the card was never asked for again. The record is the difference between "looked and it
// was not due yet" and "looked and posted": the guard reads `posted`, never the words.
const CHECK=process.env.KSA_DEALS_CHECK||'data/ksa-deals-last-check.json'; // env override so a test run cannot leave a record in the repo
// Lead path (Main, 2 Jan 2027): when the lead pass dispatched this run for a named card, post that card
// and nothing else. If it is not queued at the slot second, post nothing and say so - posting the next
// due card instead would put a card in the channel that the slot did not ask for.
const LEAD_CARD=process.env.KSA_LEAD_CARD||'';
const LEAD_SLOT=process.env.KSA_SLOT_SECOND||'';
const LEAD_PRICE=LEAD_CARD.startsWith('price:');
// Declines are kept for the rest of the run and carried into every record (Main, 2 Jan 2027): the price
// card's refusal used to be printed and then overwritten by the run's closing line. The declaration is
// part of this block on purpose - 1dfa095 replaced the record assembly and left `declines` undeclared,
// which node --check cannot see and no test could reach, so the next poster run would have died at the
// end of its work. Keep the two together.
const declines=[];
function say(reason,posted){console.log(reason);try{fs.writeFileSync(CHECK,JSON.stringify(checkRecord({checkedAt:new Date().toISOString(),due:(posted&&posted.id)||null,posted:posted||null,declines,lead:LEAD_CARD?{card:LEAD_CARD,slot:LEAD_SLOT||null,read_at:new Date().toISOString()}:null,reason}),null,1)+'\n');}catch(e){console.log('check record not written:',e.message);}}
const MIN_GAP_MIN=50, MAX_LATE_H=12, MAX_LATE_TIP_H=26;
if(!TOKEN)throw new Error('bot token missing');
const api=(m,b)=>telegramFetch(`https://api.telegram.org/bot${TOKEN}/${m}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b||{})}).then(r=>r.json());
const me=await api('getMe');
// A numeric id carries no name, so ask Telegram what it is: the poster must be pointing at a channel,
// and at this one. This replaces the identity the username used to give for free.
const chatInfo=await api('getChat',{chat_id:CHAT});
if(!chatInfo.ok||chatInfo.result.type!=='channel'||String(chatInfo.result.id)!==String(CHAT)){say('Channel id does not resolve to the channel, nothing sent.'+(chatInfo.description?' '+chatInfo.description:''));process.exit(0);}
const mem=await api('getChatMember',{chat_id:CHAT,user_id:me.result.id});
if(!mem.ok||mem.result.status!=='administrator'||mem.result.can_post_messages===false){say('Bot is not a channel admin with post rights yet, nothing sent.'+(mem.description?' '+mem.description:''));process.exit(0);}
const q=JSON.parse(fs.readFileSync(FILE,'utf8'));
const now=Date.now();

// Main, 2 Jan 2027: a due row that is not queued is a card nobody is posting, and it used to be
// skipped in silence - the run printed "nothing due" and the channel simply stayed quiet, so the only
// way to find out was for a person to notice a missing card. Every due row that is neither queued nor
// finished is now named with its status, and a status this poster does not recognise fails the run.
// Reported AFTER the send, never before it: a row we do not understand must not hold back a card we do.
const FINISHED=new Set(['sent','expired','missed','refused','dropped','canceled','skipped']);
const KNOWN_STATUS=new Set(['queued','sent','expired','missed','refused','dropped','canceled','skipped']);
const notPostedDue=()=>q.filter(p=>{
  if(!p.text||!(p.link||p.template==='T4'))return false;
  const at=Date.parse(p.send_at);
  return Number.isFinite(at)&&at<=now&&p.status!=='queued'&&!FINISHED.has(p.status);
});
const reportNotPosted=()=>{
  const rows=notPostedDue();
  for(const p of rows)console.log('NOT POSTED '+p.id+': status '+JSON.stringify(p.status)+' at send_at '+p.send_at+' - due and not queued, so nothing was sent for it');
  const unknown=rows.filter(p=>!KNOWN_STATUS.has(p.status));
  if(unknown.length){
    console.log('##[error] '+unknown.length+' due row(s) carry a status this poster does not know: '+unknown.map(p=>p.id+'='+JSON.stringify(p.status)).join(', ')+' - nothing was sent for them, and this run fails so the status gets looked at instead of passing as a quiet day');
    process.exitCode=1;
  }
};
// Daily Saudi price card at the 13:00 Riyadh slot. It replaces the tip that used to sit there.
// The card is recorded in the same queue file so the workflow's existing commit step persists it,
// and it is skipped if a number or the source time is missing rather than posting a wrong price.
const riyadhDay=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});
const riyadhHour=()=>Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Riyadh',hour:'2-digit',hour12:false}).format(new Date()));
const CARD_START='2026-12-07'; // ON from 2026-12-07: ladder + XAU guard in ksa-price-card.mjs and tests/reconcile.mjs
const cardDay=riyadhDay(), cardId='price-'+cardDay;
// The previous record's declines for this same slot are the counter (Main, 2 Jan 2027): carried forward
// here, cleared when the card posts, and aged out on their own because tomorrow's slot is a new key.
const priceSlot=cardDay+'T'+PRICE_SLOT;
try{const prev=JSON.parse(fs.readFileSync(CHECK,'utf8'));if(Array.isArray(prev.declined))for(const d of prev.declined)if(d&&d.slot===priceSlot)declines.push(d);}catch(e){}
const escalateDeclines=()=>{const v=declineEscalation({declines,slot:priceSlot,now:Date.now()});if(v.red){console.log('##[error] '+v.why+' - the slot has no card and this run fails so it gets looked at instead of passing as a quiet day');process.exitCode=1;}return v;};
const cardAlready=(q)=>q.some(x=>x.id===cardId);
// The Cloudflare Worker posts the same card at 10:00Z. Ask it first, and only stand down on a
// clear "posted today"; anything else (no URL configured, timeout, error, dry run) posts here.
const cardWorkerUrl=process.env.KSA_CARD_WORKER_STATUS_URL||'';
const workerHasCard=await workerPostedCard(cardDay,{url:cardWorkerUrl});
if(workerHasCard)say('Worker already posted the '+cardDay+' card, GitHub poster stands down.');
if(cardDay>=CARD_START&&riyadhHour()>=13&&!cardAlready(q)&&!workerHasCard){
  // Never post a card with a missing number or source time: buildCard throws instead.
  // A failed build is logged and the run falls through to the queue, so tips still go out and
  // the next hourly run retries the card.
  try{
    const {buildCard}=await import('./ksa-price-card.mjs');
    const card=await buildCard();
    const j=await api('sendMessage',{chat_id:CHAT,text:card.text,disable_web_page_preview:true});
    if(!j.ok)throw new Error('Telegram error: '+j.description);
    // The row carries the slot it was due for and the hash of the words that posted, so the price card
    // is checkable off the queue like every other row (Main, 2 Jan 2027). Built in ksa-price-row.mjs.
    q.push(priceRow({day:cardDay,card,messageId:j.result.message_id,sentAt:new Date().toISOString()}));
    fs.writeFileSync(FILE,JSON.stringify(q,null,1)+'\n');
    declines.length=0;
    say('Posted price card '+j.result.message_id,{id:cardId,message_id:j.result.message_id});
    reportNotPosted();
    process.exit(process.exitCode||0);
  }catch(e){declines.push({slot:cardDay+'T'+PRICE_SLOT,reason:e.message});say('Price card not posted: '+e.message);}
}
// Anti-flood gap for store posts and tips. It runs AFTER the gold card block on purpose: the daily
// card owns 13:00 Riyadh, so a post in the 50 minutes before it must never stop the card going out
// (8 Dec: a 12:25 store post blocked the 13:07 run and the card needed a hand dispatch). The gap
// still holds for everything else, and because the card is the newest send once it posts, it now
// also buys the card 50 minutes of clear air after itself.
const last=Math.max(0,...q.filter(p=>p.sent_at).map(p=>Date.parse(p.sent_at)));
if(last&&(now-last)/60000<MIN_GAP_MIN){say('Posted less than '+MIN_GAP_MIN+' minutes ago, skipping.');escalateDeclines();process.exit(process.exitCode||0);}
let changed=false;
for(const p of q){
  if(p.status!=='queued')continue;
  if(now>Date.parse(p.expire_at)){p.status='expired';changed=true;console.log('Expired',p.id);continue;}
  // Tips are evergreen and now expire on the following day's last slot, so they may post late.
  // Store cards keep the 12h rule: they carry prices and campaign dates and must not go out stale.
  const lateH=p.template==='T4'?MAX_LATE_TIP_H:MAX_LATE_H;
  if(now-Date.parse(p.send_at)>lateH*3600e3){p.status='missed';changed=true;console.log('Missed',p.id);continue;}
}
// Main, 2 Jan 2027: a due row that is not queued is a card nobody is posting, and it used to be
// skipped in silence - the run printed "nothing due" and the channel simply stayed quiet, so the only
// way to find out was for a person to notice the channel was missing a card. Every due row that is
// neither queued nor already finished now says so with its status, and a status this poster does not
// recognise fails the run, because "nothing to post" and "something to post that I am not posting"
// must not look the same from outside.
const duePool=LEAD_CARD&&!LEAD_PRICE?q.filter(p=>p.id===LEAD_CARD):q;
const due=duePool.filter(p=>p.status==='queued'&&p.text&&(p.link||p.template==='T4')&&Date.parse(p.send_at)<=now).sort((a,b)=>Date.parse(a.send_at)-Date.parse(b.send_at))[0];
if(!due&&LEAD_CARD&&!LEAD_PRICE)console.log('LEAD CARD '+LEAD_CARD+' is not queued at the slot second; nothing posted from a lead run.');
// Affiliate: Amazon.sa links get the Associates tag plus a disclosure line. Other stores stay plain until real affiliate links exist.
const AZ_TAG=process.env.AMAZON_SA_TAG||'zezo0b8-21';
const DISCLOSE='\n🔔 روابط أفلييت';
export function affiliate(text){
  let used=false;
  const out=text.replace(/https:\/\/(www\.)?amazon\.sa[^\s]*/g,u=>{
    used=true;
    try{const x=new URL(u);x.searchParams.set('tag',AZ_TAG);return x.toString();}catch(e){return u;}
  });
  return used&&!out.includes('روابط أفلييت')?out+DISCLOSE:out;
}
if(due){
  // A deal card is built hours before it is sent, so the producer cannot stamp the post time and the
  // card used to show only its reading time - a reader could take a two-and-a-half-hour-old price as
  // current (Main, 28 Dec 2026). The stamp goes last, after the price and the validity.
  //
  // Main, 1 Jan 2027: the refusal lives HERE, in the sending path. The row's words were pinned when it
  // was queued; they are hashed again a line before the call, and a row whose words changed, or a row
  // that carries no pin at all, is not sent. It is reported with all three values and taken out of the
  // queue so it cannot quietly post on a later run.
  const r=await sendDue({due,api,chat:CHAT,affiliate,withPostTime});
  if(r.refused){
    due.status='refused';due.refused_at=new Date().toISOString();
    due.refused_reason=r.reason;due.refused_stored=r.stored;due.refused_recomputed=r.recomputed;
    changed=true;
    const line='REFUSED '+r.id+': '+r.reason+' | stored '+(r.stored||'(none)')+' | recomputed '+r.recomputed;
    console.log(line);
    say(line);
  }else{
    due.status='sent';due.sent_at=r.sentAt.toISOString();due.message_id=r.message_id;
    // The row carries the same label the gold rows carry, so reconciliation reads the send time from the
    // record instead of going back to the channel.
    if(due.template==='T6')due.label=postLabel(r.sentAt.getTime());
    changed=true;
    say('Posted '+due.id+' message '+r.message_id,{id:due.id,message_id:r.message_id});
  }
}else say(nothingDueReason(q,now));
reportNotPosted();
if(changed)fs.writeFileSync(FILE,JSON.stringify(q,null,1)+'\n');
// Post first, report after, red run for the human: this is the last thing the run does.
escalateDeclines();
