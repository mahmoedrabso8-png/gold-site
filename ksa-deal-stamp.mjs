// ختم وقت النشر لبطاقة العرض: البطاقة تُبنى قبل ساعات من إرسالها، فالمنتج لا يعرف وقت النشر —
// والبوردر يعرفه، من new Date() لحظة الإرسال، لا من send_at. بطاقة تقول «قرأناه الساعة 12:26 م» فقط
// تدعو القارئ ليقرأ سعرًا عمره ساعتان ونصف كأنه الآن (Main، 28 ديسمبر 2026).
//
// الموضع نفس موضع بطاقة الذهب: قبل سطر الإخلاء ℹ️ مباشرة، لا في آخر النص — السعر والصلاحية يُقرآن
// أولًا، وسطر ⏳ يبقى كما هو لأنه يجيب سؤالًا آخر (من أين جاء السعر وكم كان عمره).
export const RIYADH = 'Asia/Riyadh';

// نفس صيغة telegram.mjs: أرقام لاتينية، ساعة 12، بلا صفر بادئ — «5:22 م».
export const postStamp = (ms) => new Date(ms).toLocaleString('ar-EG-u-nu-latn', {
  hour: 'numeric', minute: '2-digit', hour12: true, timeZone: RIYADH,
});

export const postLabel = (ms) => `وقت النشر: ${postStamp(ms)}`;

export const withPostTime = (text, ms) => {
  const lines = String(text).replace(/\s+$/, '').split('\n');
  const stamp = `${postLabel(ms)} بتوقيت الرياض`;
  const i = lines.findIndex((l) => l.trim().startsWith('ℹ️'));
  if (i < 0) lines.push(stamp); else lines.splice(i, 0, stamp);
  return lines.join('\n');
};
