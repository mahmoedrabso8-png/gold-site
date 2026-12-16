#!/usr/bin/env python3
"""Saudi gold price site (saudigoldprices.maelumatii.com) — Arabic only.

Built from the same live source the preview read: Swissquote XAU/USD. The riyal peg at 3.75 is the
official rate stated by the Saudi central bank, so the whole page is the world spot price converted
at that rate. No verifiable Saudi suggested-retail figure exists, so the page shows the raw
reference only and says so in plain words instead of importing another market's retail column.

Writes a static site into dist-saudigold/. No client-side price fetching: every build is a real
snapshot, and the page carries both the source time and the build time it was rendered from.
A stale quote (240 minutes or older) fails the build instead of publishing it.
"""

import datetime
import json
import os
import pathlib
import urllib.request

OZ = 31.1034768
SAR = 3.75  # official peg: https://sama.gov.sa/en-US/MediaCenter/News/Pages/news-557.aspx
KARATS = [24, 22, 21, 18]

OUT = "dist-saudigold"
DAILY = "data/saudigold-daily.json"

# The public host is one setting. Until the name is confirmed the site deploys to its Pages
# project and stays out of search: PUBLIC=false writes noindex and a blocking robots.txt.
HOST = (
    os.environ.get("SAUDIGOLD_HOST", "saudigoldprices.maelumatii.com")
    .replace("https://", "")
    .replace("http://", "")
    .rstrip("/")
)
PUBLIC = os.environ.get("SAUDIGOLD_PUBLIC", "true") == "true"

ADSENSE_CLIENT = "ca-pub-1982414703735990"
PUB_ID = "pub-1982414703735990"
RIYADH = datetime.timezone(datetime.timedelta(hours=3))
MONTHS = [
    "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
]

# ── the live source ─────────────────────────────────────────────────────────────────────────────
req = urllib.request.Request(
    "https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD",
    headers={"User-Agent": "maelumatii-price/1.0 (+https://www.maelumatii.com)"},
)
with urllib.request.urlopen(req, timeout=20) as r:
    payload = json.load(r)
row = payload[0]
price = row["spreadProfilePrices"][0]
bid, ask = float(price["bid"]), float(price["ask"])
mid = (bid + ask) / 2
quote_utc = datetime.datetime.fromtimestamp(int(row["ts"]) / 1000, datetime.timezone.utc)
read_utc = datetime.datetime.now(datetime.timezone.utc)

if not (3.0 < mid / 1000 < 6.0):
    raise SystemExit("spot price out of range: %r" % mid)
age_min = (read_utc - quote_utc).total_seconds() / 60
if age_min > 240:
    raise SystemExit("quote is %.0f minutes old, refusing to publish a stale snapshot" % age_min)

g24_usd = mid / OZ
raw = {k: g24_usd * k / 24 * SAR for k in KARATS}
ounce_sar = mid * SAR
if not (100 < raw[21] < 1000):
    raise SystemExit("21K gram out of range: %r" % raw[21])

build_utc = read_utc
build_riyadh = build_utc.astimezone(RIYADH)
quote_riyadh = quote_utc.astimezone(RIYADH)
today = build_riyadh.strftime("%Y-%m-%d")
build_stamp = build_utc.strftime("%Y%m%dT%H%M%SZ")


def n2(v):
    return f"{v:,.2f}"


def day_label(day):
    d = datetime.date.fromisoformat(day)
    return f"{d.day} {MONTHS[d.month - 1]}"


# ── daily reference file ───────────────────────────────────────────────────────────────────────
# One row per Riyadh day holding the latest 24K raw reference seen that day, in riyals. Seeded
# with the days the main site already published, converted at the peg so the series is consistent.
def read_daily():
    try:
        d = json.loads(pathlib.Path(DAILY).read_text(encoding="utf-8"))
        if isinstance(d.get("days"), list):
            return d
    except FileNotFoundError:
        pass
    return {"days": []}


daily = read_daily()
row_today = next((r for r in daily["days"] if r["day"] == today), None)
if row_today:
    row_today["g24"] = round(raw[24], 2)
else:
    daily["days"].append({"day": today, "g24": round(raw[24], 2)})
daily["days"].sort(key=lambda r: r["day"])
daily["days"] = daily["days"][-120:]
daily["updated"] = build_utc.isoformat()
pathlib.Path(DAILY).parent.mkdir(parents=True, exist_ok=True)
pathlib.Path(DAILY).write_text(json.dumps(daily, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

past = [r for r in daily["days"] if r["day"] < today]
prev = past[-1] if past else None
prev24 = prev["g24"] if prev else None
prev_label = day_label(prev["day"]) if prev else None
chg = ((raw[24] - prev24) / prev24 * 100) if prev24 else None
prev21 = (prev24 * 21 / 24) if prev24 else None
history = list(reversed(past))[:10]

# ── page ───────────────────────────────────────────────────────────────────────────────────────
CSS = """
:root{--ink:#102820;--muted:#334b44;--line:#cbd5d1;--forest:#064539;--mint:#def3ec;--wash:#f2f9f6;--down:#8a2b12}
*{box-sizing:border-box}html,body{margin:0;background:#fff;color:var(--ink)}
body{font:15px/1.45 Tahoma,Arial,system-ui,sans-serif}
a{color:var(--forest)}
.wrap{max-width:860px;margin:0 auto;padding:0 12px 40px}
.top{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:46px;border-bottom:1px solid var(--line);padding:6px 0}
.brand{display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px;text-decoration:none;color:var(--ink)}
.mark{display:grid;place-items:center;width:31px;height:31px;border-radius:8px;background:var(--forest);color:#fff;font-size:13px;font-weight:700}
.brand small{display:block;font-weight:400;font-size:11px;color:var(--muted)}
h1{font-size:clamp(21px,5.7vw,30px);line-height:1.35;margin:14px 0 6px}
.lede{color:var(--muted);font-size:13px;margin:0 0 12px}
.lede b{color:var(--ink);font-weight:700}
.hero{border:1px solid var(--line);border-radius:10px;padding:14px 12px;background:var(--wash)}
.hero .lab{font-size:12px;color:var(--muted);margin:0 0 2px}
.hero .big{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap}
.hero .num{font-size:clamp(30px,9vw,44px);font-weight:700;color:var(--forest);line-height:1.1;font-variant-numeric:tabular-nums}
.hero .unit{font-size:14px;color:var(--muted)}
.snap{display:inline-block;background:var(--mint);color:var(--forest);border-radius:6px;padding:4px 8px;font-size:12px;font-weight:700;margin:8px 0 0}
.chg{margin:0 0 4px;font-size:14px;color:var(--down);font-weight:700}
.chgline{margin:0;font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
.chgline b{color:var(--ink)}
.oz{font-size:12px;color:var(--muted);margin:8px 0 0}
h2{font-size:17px;margin:22px 0 8px}
h2 span{background:var(--mint);color:var(--forest);border-radius:4px;padding:2px 6px;font-size:12px;margin-inline-start:6px;font-weight:700}
table{width:100%;border-collapse:collapse;border:1px solid var(--line);border-radius:10px;overflow:hidden;font-size:13px}
th,td{padding:9px 8px;text-align:start;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}
thead th{background:var(--wash);font-size:12px;color:var(--muted);font-weight:700;border-top:0}
td.k{font-weight:700}
tbody tr.today td{background:#fbfefc}
.note{color:var(--muted);font-size:12px;margin:8px 0 0}
.steps{margin:0;padding:0;list-style:none;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.steps li{padding:11px 12px;border-top:1px solid var(--line);font-size:14px}
.steps li:first-child{border-top:0}
.steps b{display:block;font-size:14px;color:var(--forest)}
.how{border-top:1px solid var(--line);margin-top:22px;padding-top:12px;color:var(--muted);font-size:13px}
.how strong{color:var(--ink);font-size:14px}
.how ul{margin:6px 0 0;padding-inline-start:18px}
.how li{margin:0 0 6px}
.ts{white-space:nowrap;direction:ltr;display:inline-block}
.cities{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 0;padding:0;list-style:none}
.cities li{border:1px solid var(--line);border-radius:7px;padding:5px 9px;font-size:13px;color:var(--muted)}
.foot{border-top:1px solid var(--line);margin-top:22px;padding-top:10px;color:var(--muted);font-size:12px}
.foot p{margin:0 0 6px}
.missing{background:#fdf1e0;border:1px solid #e7c9a0;color:#7a3b00;border-radius:8px;padding:9px 11px;font-size:13px;margin:8px 0 0}
@media(min-width:760px){
  .hero{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px 28px;align-items:end;padding:16px 18px}
  .hero .num{font-size:52px}
  .hero .row2{text-align:end;padding-bottom:4px}
  .cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px;align-items:start}
}
@media(min-width:1000px){
  .wrap{max-width:1120px;padding:0 20px 48px}
  h1{font-size:36px}
  .hero{padding:20px 22px}
  .hero .num{font-size:64px}
  .hero .unit{font-size:16px}
  th,td{padding:11px 12px;font-size:14px}
  .cols{grid-template-columns:minmax(0,1.05fr) minmax(0,0.95fr);gap:32px}
  .how ul{column-count:2;column-gap:28px}
}
"""

karat_rows = "".join(
    '<tr%s><td class="k">عيار %d</td><td>%s</td></tr>' % (' class="today"' if k == 21 else "", k, n2(raw[k]))
    for k in KARATS
)
bar_rows = "".join(
    f'<tr><td class="k">{w} غرام</td><td>{n2(raw[24] * w)}</td></tr>' for w in (1, 5, 10, 20, 50, 100)
)
hist_rows = "".join(f"<tr><td>{day_label(r['day'])}</td><td>{n2(r['g24'])}</td></tr>" for r in history)
used_example = n2(raw[21] * 20)

if chg is None:
    change_block = '<p class="chgline">أول يوم في السجل، فلا تغير بعد.</p>'
else:
    arrow = "▼" if chg < 0 else "▲"
    change_block = (
        f'<p class="chg">{arrow} {abs(chg):.2f}% لعيار 24 عن {prev_label}</p>\n'
        f'      <p class="chgline"><b>عيار 24:</b> من {n2(prev24)} في {prev_label} إلى {n2(raw[24])} اليوم</p>\n'
        f'      <p class="chgline"><b>عيار 21:</b> من {n2(prev21)} في {prev_label} إلى {n2(raw[21])} اليوم</p>'
    )

ADSENSE = (
    '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=%s" '
    'crossorigin="anonymous"></script>\n<meta name="google-adsense-account" content="%s">' % (ADSENSE_CLIENT, ADSENSE_CLIENT)
)

STALE_SCRIPT = (
    '<script>(function(){var b=Date.parse(%s);if(!isFinite(b))return;'
    'var h=(Date.now()-b)/3600000;if(h>3){var el=document.getElementById("stale");'
    'if(el){el.textContent="هذه الصفحة لم تُحدَّث منذ أكثر من 3 ساعات. الأرقام المعروضة قديمة، وراجع وقت البناء أدناه. ("+Math.floor(h)+"h)";el.style.display="block";}}'
    'var m=document.querySelector(\'meta[name="saudigold-build"]\');var stamp=m?m.content:null;if(!stamp)return;'
    'function check(){fetch(location.pathname+location.search,{cache:"no-store"}).then(function(r){return r.text();}).then(function(t){'
    'var n=/saudigold-build" content="([^"]+)"/.exec(t);if(n&&n[1]&&n[1]!==stamp){location.reload();}}).catch(function(){});}'
    'setInterval(check,60000);})();</script>'
) % json.dumps(build_utc.strftime("%Y-%m-%dT%H:%M:%SZ"))

build_label = f"{build_riyadh.strftime('%H:%M')} بتوقيت السعودية، {build_riyadh.day} {MONTHS[build_riyadh.month - 1]} {build_riyadh.year}"
quote_label = f"{quote_riyadh.strftime('%H:%M')} بتوقيت السعودية، {quote_riyadh.day} {MONTHS[quote_riyadh.month - 1]} {quote_riyadh.year}"

HTML = f"""<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>سعر الذهب اليوم في السعودية بالريال | ذهب السعودية</title>
<meta name="description" content="سعر الذهب اليوم في السعودية بالريال: عيار 24 و22 و21 و18، وسعر الأونصة، وقيمة الذهب المستعمل والسبائك، محسوبة من سعر السبوت العالمي بسعر ربط الريال 3.75.">
<meta name="saudigold-build" content="{build_stamp}">
{'' if PUBLIC else '<meta name="robots" content="noindex,nofollow">'}
<link rel="canonical" href="https://{HOST}/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ذهب السعودية">
<meta property="og:title" content="سعر الذهب اليوم في السعودية بالريال">
<meta property="og:description" content="عيار 21: {n2(raw[21])} ريال للغرام. سعر مرجعي للذهب الخام محسوب من سعر السبوت العالمي بسعر ربط الريال 3.75.">
<meta property="og:url" content="https://{HOST}/">
<meta property="og:locale" content="ar_SA">
{ADSENSE}
<style>{CSS}</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <a class="brand" href="/"><span class="mark">Au</span><span>ذهب السعودية<small>أسعار الذهب بالريال</small></span></a>
  </header>

  <h1>سعر الذهب اليوم في السعودية بالريال</h1>
  <p class="lede">سعر مرجعي للذهب الخام، وليس سعر محل. وقت السعر لدى المصدر: <b>{quote_label}</b>.</p>

  <section class="hero">
    <div>
      <p class="lab">عيار 21 — سعر الغرام اليوم</p>
      <div class="big"><span class="num">{n2(raw[21])}</span><span class="unit">ريال للغرام</span></div>
      <p class="snap">آخر بناء: {build_label} — الأرقام لا تتحدث من نفسها بين بناء وآخر</p>
      <p class="missing" id="stale" style="display:none"></p>
    </div>
    <div class="row2">
      {change_block}
      <p class="oz">الأونصة اليوم: {n2(ounce_sar)} ريال</p>
    </div>
  </section>

  <h2>كل العيارات اليوم<span>ريال / غرام</span></h2>
  <table>
    <thead><tr><th>العيار</th><th>خام مرجعي</th></tr></thead>
    <tbody>{karat_rows}</tbody>
  </table>
  <p class="note">الخام: من سعر السبوت العالمي محوّلاً بسعر ربط الريال الرسمي 3.75 للدولار.</p>
  <p class="missing">لا يوجد في السعودية سعر تجزئة مقترح رسمي نستطيع التحقق منه، فلا نعرض عموداً له ولا نستعير أسعار دبي. رقم المحل يختلف من متجر لآخر، والفاتورة هي المرجع.</p>

  <div class="cols">
    <section>
      <h2>سعر بيع الذهب المستعمل</h2>
      <ul class="steps">
        <li><b>قيمة الذهب الخام في القطعة</b>الوزن بالغرام × سعر غرام عيارها. عشرون غراماً من عيار 21 = {used_example} ريال اليوم.</li>
        <li><b>المحل يشتري بأقل من هذا الرقم</b>لأنه يخصم المصنعية القديمة ويأخذ هامشه. لا يوجد سعر مستعمل منشور، والرقم أعلاه هو قيمة المعدن لا عرض الشراء.</li>
        <li><b>قارن قبل أن تبيع</b>اطلب من أكثر من محل سعر الغرام لعيارك، واحسب الوزن أمامك.</li>
      </ul>
    </section>
    <section>
      <h2>السبائك<span>عيار 24، ريال</span></h2>
      <table><thead><tr><th>الوزن</th><th>قيمة الذهب الخام</th></tr></thead><tbody>{bar_rows}</tbody></table>
      <p class="note">قيمة المعدن فقط، بلا مصنعية ولا أي رسوم أو ضريبة قد تُضاف عند الشراء.</p>
    </section>
  </div>

  <h2>لماذا يختلف سعر المحل عن الرقم هنا؟</h2>
  <ul class="steps">
    <li><b>الرقم هنا ثمن الذهب الخام</b>بلا مصنعية. مرجع للسوق، لا فاتورة.</li>
    <li><b>المحل يضيف مصنعية على القطعة</b>تختلف بالتصميم والوزن، ولا تُحسب من العيار.</li>
    <li><b>الفاتورة هي المرجع</b>اسأل عن سعر الغرام والمصنعية على حدة. أي ضريبة أو رسوم كما هي في فاتورتك، ولا نستنتجها من العيار.</li>
  </ul>

  <div class="cols">
    <section>
      <h2>السعر في مدن السعودية</h2>
      <p class="note">الرقم المرجعي واحد في كل المدن: مصدره سعر الذهب العالمي وسعر ربط الريال، ولا يتغير بين الرياض وجدة والدمام. الاختلاف في سعر المحل، لا في المرجع.</p>
      <ul class="cities">
        <li>الرياض</li><li>جدة</li><li>مكة المكرمة</li><li>المدينة المنورة</li><li>الدمام</li><li>الخبر</li>
        <li>خميس مشيط</li><li>أبها</li><li>الطائف</li><li>تبوك</li><li>بريدة</li><li>نجران</li><li>حائل</li><li>جيزان</li>
      </ul>
    </section>
    <section>
      <h2>آخر الأيام — عيار 24 مرجعي<span>ريال / غرام</span></h2>
      <table><thead><tr><th>التاريخ</th><th>عيار 24</th></tr></thead><tbody>{hist_rows}</tbody></table>
      <p class="note">السعر المرجعي اليومي للغرام عيار 24 بالريال، محوّلاً من سجل الموقع بسعر الربط.</p>
    </section>
  </div>

  <div class="how">
    <strong>كيف نحسب</strong>
    <ul>
      <li>سعر الأونصة العالمي من Swissquote (XAU/USD): {n2(mid)} دولار. وقت الاقتباس <span class="ts">{quote_utc.strftime('%Y-%m-%dT%H:%M:%SZ')}</span></li>
      <li>ربط الريال بالدولار: 3.75، وهو السعر الرسمي المعلن من البنك المركزي السعودي، فالأونصة {n2(ounce_sar)} ريال.</li>
      <li>الغرام = الأونصة ÷ {OZ}. سعر غرام أي عيار = سعر غرام عيار 24 × العيار ÷ 24.</li>
      <li>لا يوجد مصدر تجزئة سعودي موثّق نستخدمه، ولهذا لا نعرض سعر تجزئة مقترحاً.</li>
    </ul>
  </div>

  <footer class="foot">
    <p>الأسعار مرجعية وليست نصيحة استثمارية، وسعر المحل هو المعتمد.</p>
    <p>الأرقام من لقطة واحدة عند {build_label}، والصفحة تُبنى كل خمس دقائق وتُحدَّث من نفسها في المتصفح عند صدور بناء أحدث.</p>
    <p>المصدر: Swissquote (XAU/USD) وسعر الربط المعلن من البنك المركزي السعودي (sama.gov.sa).</p>
  </footer>
</div>
{STALE_SCRIPT}
</body>
</html>
"""

out = pathlib.Path(OUT)
out.mkdir(parents=True, exist_ok=True)
(out / "index.html").write_text(HTML, encoding="utf-8")
(out / "ads.txt").write_text(f"google.com, {PUB_ID}, DIRECT, f08c47fec0942fa0\n", encoding="utf-8")
(out / "robots.txt").write_text(
    "User-agent: *\nAllow: /\n" if PUBLIC else "User-agent: *\nDisallow: /\n", encoding="utf-8"
)
(out / ".build-stamp").write_text(build_stamp + "\n", encoding="utf-8")
(out / "_headers").write_text(
    "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n", encoding="utf-8"
)

print(
    "build %s | spot %.2f usd | quote %s (%d min old) | 24K %.2f | 21K %.2f SAR/g | ounce %.2f | chg24 %s"
    % (
        build_stamp,
        mid,
        quote_utc.isoformat(),
        int(age_min),
        raw[24],
        raw[21],
        ounce_sar,
        ("%.3f%%" % chg) if chg is not None else "n/a",
    )
)
print("wrote", out / "index.html", len(HTML), "bytes")
