// Daily jobs digest for the @emaratijob channel. Separate from the gold, KSA and article posters.
// Fetches the digest the jobs site publishes and posts it only when the digest is dated today (Cairo).
// Expected shape: { date:'YYYY-MM-DD', items:[{ title, link, country, lang }] } ("jobs" and "url" also accepted).
import { telegramFetch } from './telegram-send.mjs';
import fs from 'node:fs';
import { tag } from './utm.mjs';
const TOKEN=process.env.TELEGRAM_BOT_TOKEN;
const CHAT=process.env.JOBS_DIGEST_CHAT||'@emaratijob';
const URL_=process.env.JOBS_DIGEST_URL||'https://gulf-jobs.pages.dev/digest.json';
const DRY=process.env.DRY_RUN==='1';
// Main, 26 Dec: the run page must say which gate stopped it, not leave the next reader to infer it from
// a 17-second success and an unchanged state file (that is exactly what run 57 on 25 Dec cost us). One
// line per gate, written to the job summary the Actions page renders. No behaviour change: every gate
// still exits 0 exactly as before.
const summary=(m)=>{try{if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,m+'\n');}catch{}};
const MAXITEMS=+(process.env.JOBS_DIGEST_MAX||40);
const today=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
if(!TOKEN&&!DRY)throw new Error('TELEGRAM_BOT_TOKEN missing');
const api=async(m,b)=>{const r=await telegramFetch(`https://api.telegram.org/bot${TOKEN}/${m}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});const j=await r.json();if(!j.ok)throw new Error(m+': '+JSON.stringify(j));return j;};
if(process.env.DELETE_MESSAGE_ID){const j=await api('deleteMessage',{chat_id:CHAT,message_id:+process.env.DELETE_MESSAGE_ID});console.log('deleted message_id',process.env.DELETE_MESSAGE_ID,j.result);process.exit(0);}
let d;
if(process.env.JOBS_DIGEST_FILE)d=JSON.parse(fs.readFileSync(process.env.JOBS_DIGEST_FILE,'utf8'));
else{const r=await fetch(URL_+'?t='+Date.now(),{headers:{'cache-control':'no-cache'}});if(!r.ok)throw new Error('digest fetch '+r.status);d=await r.json();}
const date=String(d.date||'').slice(0,10);
summary(`digest fetch: date ${date||'none'}, today ${today}, items ${(d.items||d.jobs||[]).length}, total_new ${d.total_new===undefined?'none':d.total_new}`);
if(date!==today&&process.env.JOBS_DIGEST_FORCE!=='1'){console.log(`digest dated ${date||'none'}, today is ${today}: not posting`);summary(`gate: digest dated ${date||'none'} but today is ${today} - not posting`);process.exit(0);}
// Only post in daylight. GitHub has fired this workflow as late as 20:55Z, which is 22:55 in
// Cairo: a jobs digest at that hour is worse than none, because it reads as today's news tomorrow.
// A run outside the window exits here and the next morning's run posts instead.
// The window is 06:00-16:00 Cairo, end-exclusive: the poster honours the full window, because its
// question is only "is this send inside daylight". The safety-net dispatch in deploy.yml stops at
// 15:45 instead, because its question is "will a run started now still reach this gate before
// 16:00". The two numbers differ on purpose; do not tidy them into one. It was 06:00-12:00, and on
// 23 and 24 Dec the digest was built and correct by 13:23 Cairo while the poster declined it both
// days. 16:00 still excludes the 20:55Z fires this gate exists to stop.
const POST_WINDOW_START=6, POST_WINDOW_END=16;
const cairoHour=+new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',hour12:false}).format(new Date());
if((cairoHour<POST_WINDOW_START||cairoHour>=POST_WINDOW_END)&&process.env.JOBS_DIGEST_FORCE!=='1'){console.log(`Cairo hour ${cairoHour}: outside the ${POST_WINDOW_START}:00-${POST_WINDOW_END}:00 posting window, not posting`);summary(`gate: Cairo hour ${cairoHour} outside ${POST_WINDOW_START}:00-${POST_WINDOW_END}:00 - not posting`);process.exit(0);}
const STATE='data/jobs-digest-state.json';
const SITE=/^https?:\/\//.test(d.site||'')?d.site:'https://gulf-jobs.pages.dev/';
const SITE_LINK=tag(SITE,{source:'telegram',campaign:'jobs-digest'});
const raw=d.items||d.jobs||[];
// The digest ships /jobs/<id>.html, which 308-redirects to /jobs/<id>. Link the canonical form so a
// reader does not take a redirect hop for every title in the post.
const canon=(u)=>String(u||'').replace(/\.html$/,'');
const items=raw.map(x=>({title:String(x.title||'').replace(/\s+/g,' ').trim(),en:String(x.title_en||'').replace(/\s+/g,' ').trim(),link:tag(canon(x.link||x.url),{source:'telegram',campaign:'jobs-digest'}),country:String(x.country||'').toLowerCase()})).filter(x=>x.title&&/^https?:\/\//.test(x.link||''));
if(!items.length){console.log('digest has no usable items: not posting');summary(`gate: no usable items (raw ${raw.length}, after filter 0) - not posting`);process.exit(0);}
// Telegram inline links: each title carries its own href instead of a raw URL on the next line.
// Titles are escaped because parse_mode HTML would otherwise eat a stray & or < in a job title.
const esc=(v)=>String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
// An href is not message text: Telegram stores the attribute literally and does not unescape
// &amp; inside it, so escaping the link's & produced urls that arrived as "&amp;utm_medium=channel"
// and lost utm_medium and utm_campaign (seen on post 7956, 15 Dec). Escape only what would end the
// attribute, and leave the query string alone.
const escAttr=(v)=>String(v==null?'':v).replace(/"/g,'%22').replace(/</g,'%3C').replace(/>/g,'%3E');
const CN={uae:'🇦🇪 الإمارات',ae:'🇦🇪 الإمارات',saudi:'🇸🇦 السعودية','saudi arabia':'🇸🇦 السعودية',sa:'🇸🇦 السعودية',ksa:'🇸🇦 السعودية',qatar:'🇶🇦 قطر',qa:'🇶🇦 قطر',bahrain:'🇧🇭 البحرين',bh:'🇧🇭 البحرين',kuwait:'🇰🇼 الكويت',kw:'🇰🇼 الكويت',oman:'🇴🇲 عُمان',om:'🇴🇲 عُمان'};
const order=['🇦🇪 الإمارات','🇸🇦 السعودية','🇶🇦 قطر','🇧🇭 البحرين','🇰🇼 الكويت','🇴🇲 عُمان'];
const groups=new Map();
for(const it of items.slice(0,MAXITEMS)){const k=CN[it.country]||'🌍 دول الخليج';(groups.get(k)||groups.set(k,[]).get(k)).push(it);}
const keys=[...groups.keys()].sort((a,b)=>(order.indexOf(a)+99)%99-(order.indexOf(b)+99)%99);
// "New" means new to the site in the last 24 hours, not posted today: digest.mjs counts ads whose
// first_seen is inside 24h and whose posted date is inside the week, so some were published days ago.
// Say what is true instead of letting the reader hear "posted today".
// Item 2 format test: the tagged site link is the first line instead of the last.
const LINK_FIRST=true;
// Main, 26 Dec: say how many employers the day's new jobs came from. Both numbers come from the same
// snapshot the poster fetched (digest.json carries total_new and sources_count, both computed at build
// time); nothing here is typed. If sources_count is missing - an older digest still on the CDN - the
// phrase is left out rather than guessed.
const srcs=+d.sources_count>0?+d.sources_count:0;
const srcPhrase=srcs?` من ${srcs} جهة`:'';
const blocks=[`${LINK_FIRST?SITE_LINK+'\n\n':''}📋 نشرة وظائف اليوم · ${date}\n`+(+d.total_new>items.length?`${d.total_new} وظيفة أضفناها خلال آخر 24 ساعة${srcPhrase}، وهذه أبرز ${items.length}`:`${items.length} وظيفة أضفناها خلال آخر 24 ساعة${srcPhrase}`)];
for(const k of keys){const g=groups.get(k);blocks.push(`${k} (${g.length})\n`+g.map(x=>`▫️ <a href="${escAttr(x.link)}">${esc(x.title)}${x.en&&x.en!==x.title?` (${esc(x.en)})`:''}</a>`).join('\n'));}
const listed=Math.min(items.length,MAXITEMS);
const total=Math.max(+d.total_new||0,items.length);
if(total>listed)blocks.push(LINK_FIRST?`+${total-listed} وظيفة أخرى على الموقع`:`+${total-listed} وظيفة أخرى على الموقع:\n${SITE_LINK}`);
else if(!LINK_FIRST)blocks.push(`كل الوظائف على الموقع:\n${SITE_LINK}`);
// A single country block can exceed the message limit on a busy day (40 items is about 4,400
// characters and Telegram rejects anything over 4,096), so split an oversized block by item before
// packing. Without this the post fails on exactly the days with the most jobs.
const LIMIT=3800;
const pieces=[];
for(const b of blocks){
  if(b.length<=LIMIT){pieces.push(b);continue;}
  let part='';
  for(const line of b.split('\n\n')){
    if(part&&(part+'\n\n'+line).length>LIMIT){pieces.push(part);part=line;}else part=part?part+'\n\n'+line:line;
  }
  if(part)pieces.push(part);
}
const msgs=[];let cur='';
for(const b of pieces){if(cur&&(cur+'\n\n'+b).length>LIMIT){msgs.push(cur);cur=b;}else cur=cur?cur+'\n\n'+b:b;}
if(cur)msgs.push(cur);
if(msgs.some((m)=>m.length>4096))throw new Error('a message chunk exceeds 4096 characters: '+msgs.map((m)=>m.length).join(','));
// A state file written before this change has no parts_sent; treat it as fully posted, never as zero,
// or the first run after the change would repost a digest that already went out.
let sent=0;try{const st=JSON.parse(fs.readFileSync(STATE,'utf8'))||{};if(String(st.date||'')===today)sent=st.parts_sent===undefined?Infinity:(+st.parts_sent||0);}catch{}
if(sent>=msgs.length&&process.env.JOBS_DIGEST_FORCE!=='1'){console.log(`already posted for ${today} (${sent===Infinity?'all':sent}/${msgs.length} parts) per ${STATE}: not posting`);summary(`gate: already posted for ${today} per ${STATE}`);process.exit(0);}
if(sent>0)console.log(`resuming ${today} at part ${sent+1} of ${msgs.length}`);
if(DRY){console.log(msgs.join('\n-----\n'));process.exit(0);}
const me=await api('getMe',{});
const mem=await api('getChatMember',{chat_id:CHAT,user_id:me.result.id});
if(!['administrator','creator'].includes(mem.result.status))throw new Error('bot is not admin of '+CHAT+' ('+mem.result.status+')');
// Resume, don't repeat. A digest can be more than one message (12-01 posted two), and the state
// file used to be written only after the last one, so a failure mid-loop left a message in the
// channel with stale state and the next run posted it again. The state now records how many parts
// went out, is rewritten after each send, and the commit step runs even when the post fails.
for(let i=sent;i<msgs.length;i++){const j=await api('sendMessage',{chat_id:CHAT,text:msgs[i],parse_mode:'HTML',disable_web_page_preview:true});console.log('posted message_id',j.result.message_id,'part',i+1,'of',msgs.length);fs.writeFileSync(STATE,JSON.stringify({date:today,posted_at:new Date().toISOString(),messages:msgs.length,parts_sent:i+1},null,1)+'\n');await new Promise(r=>setTimeout(r,1500));}
console.log('state saved for',today,msgs.length,'part(s)');summary(`posted: date ${date}, ${items.length} item(s) in ${msgs.length} message(s) to ${CHAT}`);
