// Daily YouTube video links post to @emaratijob. One post per Cairo date unless YT_FORCE=1.
// Input: YT_LINES env, one per line "Label: https://youtube.com/...". Known labels are mapped to Arabic.
import { telegramFetch, chatId } from '../telegram-send.mjs';
import fs from 'node:fs';
const TOKEN=process.env.TELEGRAM_BOT_TOKEN;
// 30 Dec 2026: numeric id, same reason as the other posters. Manual surface (workflow_dispatch only),
// but a hand post after a rename would fail on the old handle, so it carries the id too.
const CHANNEL_ID=process.env.YT_POST_CHAT||'CHANNEL_ID_PLACEHOLDER';
const CHAT=chatId(CHANNEL_ID);
if(typeof CHAT!=='number')throw new Error('YT_POST_CHAT is not the channel numeric id; refusing to post');
const DRY=process.env.DRY_RUN==='1';
if(!TOKEN&&!DRY)throw new Error('TELEGRAM_BOT_TOKEN missing');
const api=async(m,b)=>{const r=await telegramFetch(`https://api.telegram.org/bot${TOKEN}/${m}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});const j=await r.json();if(!j.ok)throw new Error(m+': '+JSON.stringify(j));return j;};
const today=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
const STATE='data/youtube-post-state.json';
let lastDate='';try{lastDate=String(JSON.parse(fs.readFileSync(STATE,'utf8')).date||'');}catch{}
if(lastDate===today&&process.env.YT_FORCE!=='1'){console.log(`already posted for ${today} per ${STATE}: not posting`);process.exit(0);}
const AR={'jobs1':'وظائف','jobs':'وظائف','jobs2':'وظائف','jobs3':'وظائف','jobs4':'وظائف','jobs5':'وظائف','jobs6':'وظائف','gold egypt':'الذهب في مصر','gold':'الذهب','explainer':'شرح مبسط','currency':'العملات'};
const lines=(process.env.YT_LINES||'').split('\n').map(s=>s.trim()).filter(s=>/https?:\/\//.test(s));
if(!lines.length){console.log('no video links in input: not posting');process.exit(0);}
const items=lines.map(s=>{
  const m=s.match(/^\s*([^:：]{1,40})\s*[:：]\s*(https?:\/\/\S+)\s*$/)||s.match(/(https?:\/\/\S+)/);
  if(!m)return null;
  const url=m[2]||m[1];
  if(!/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(url))return null;
  const raw=m[2]?m[1].trim().toLowerCase():'';
  const label=m[2]?(AR[raw]||(/^jobs\d*$/.test(raw)?'وظائف':m[1].trim())):'فيديو';
  return {label,url};
}).filter(Boolean);
if(!items.length){console.log('no valid YouTube links: not posting');process.exit(0);}
const head=(process.env.YT_TITLE||'').trim()||`🎬 فيديوهات اليوم · ${today}`;
const text=`${head}\n\n`+items.map(i=>`▫️ ${i.label}\n${i.url}`).join('\n\n');
if(DRY){console.log('DRY RUN — would post:\n'+text);process.exit(0);}
const j=await api('sendMessage',{chat_id:CHAT,text,disable_web_page_preview:false});
console.log('posted message_id',j.result.message_id);
fs.writeFileSync(STATE,JSON.stringify({date:today,posted_at:new Date().toISOString(),message_id:j.result.message_id,videos:items.length},null,1)+'\n');
console.log('state saved for',today);
