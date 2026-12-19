#!/usr/bin/env python3
"""Saudi gold price site (saudigoldprices.maelumatii.com) — Arabic multi-page portal.

Built from Swissquote XAU/USD converted at the official SAMA peg (3.75 SAR/USD).
No verifiable official Saudi suggested-retail feed exists, so every rate is labeled
clearly as a raw-gold reference and never borrows another country's retail column.

Writes a static site into dist-saudigold/. Every build is a real snapshot carrying both
the source quote time and the page build time; quotes older than 240 minutes fail the build.
"""

import datetime
import html
import json
import os
import pathlib
import urllib.parse
import urllib.request

OZ = 31.1034768
TOLA = 11.6638038
SAR = 3.75  # official SAMA peg
KARATS = [24, 22, 21, 18]

OUT = "dist-saudigold"
DAILY = "data/saudigold-daily.json"

HOST = (
    os.environ.get("SAUDIGOLD_HOST", "saudigoldprices.maelumatii.com")
    .replace("https://", "")
    .replace("http://", "")
    .rstrip("/")
)
ORIGIN = "https://" + HOST
PUBLIC = os.environ.get("SAUDIGOLD_PUBLIC", "true") == "true"

ADSENSE_CLIENT = "ca-pub-1982414703735990"
PUB_ID = "pub-1982414703735990"
RIYADH = datetime.timezone(datetime.timedelta(hours=3))
MONTHS = [
    "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
]

# ── live source ─────────────────────────────────────────────────────────────────────────────────
req = urllib.request.Request(
    "https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD",
    headers={"User-Agent": "maelumatii-price/1.0 (+https://www.maelumatii.com)"},
)
with urllib.request.urlopen(req, timeout=20) as r:
    payload = json.load(r)
row = payload[0]
price = row["spreadProfilePrices"][0]
bid, ask = float(price["bid"]), float(price["ask"])
mid = (bid + ask) / 2.0
quote_utc = datetime.datetime.fromtimestamp(int(row["ts"]) / 1000, datetime.timezone.utc)
read_utc = datetime.datetime.now(datetime.timezone.utc)

if not (3.0 < mid / 1000.0 < 6.0):
    raise SystemExit("spot price out of range: %r" % mid)


def market_closed(now):
    """Same weekend window as price-state.mjs: Fri 22:00Z to Sun 23:00Z the market is shut."""
    day = now.weekday()  # Mon=0 .. Sun=6
    minutes = now.hour * 60 + now.minute
    return day == 5 or (day == 4 and minutes >= 22 * 60) or (day == 6 and minutes < 23 * 60)


# A quote from a shut market is the current price, not a stale one, so the 240-minute refusal
# only applies while the market is open. Even then a weekend quote is bounded: past 72 hours the
# feed is broken, not closed.
closed = market_closed(read_utc)
age_min = (read_utc - quote_utc).total_seconds() / 60.0
CLOSED_MAX_AGE_MIN = 72 * 60
if age_min > 240 and not (closed and age_min < CLOSED_MAX_AGE_MIN):
    raise SystemExit(
        "quote is %.0f minutes old, refusing to publish a stale snapshot%s"
        % (age_min, " (market closed, beyond the 72h limit)" if closed else "")
    )

# On a closed day the figures are the last close, so the reader-facing labels say so and the
# change pill does not imply a move.

g24_usd = mid / OZ
raw = {k: g24_usd * k / 24.0 * SAR for k in KARATS}
raw_usd = {k: g24_usd * k / 24.0 for k in KARATS}
ounce_sar = mid * SAR
if not (100 < raw[21] < 1000):
    raise SystemExit("21K gram out of range: %r" % raw[21])

build_utc = read_utc
build_riyadh = build_utc.astimezone(RIYADH)
quote_riyadh = quote_utc.astimezone(RIYADH)
today = build_riyadh.strftime("%Y-%m-%d")
build_stamp = build_utc.strftime("%Y%m%dT%H%M%SZ")
build_iso = build_utc.strftime("%Y-%m-%dT%H:%M:%SZ")
quote_iso = quote_utc.strftime("%Y-%m-%dT%H:%M:%SZ")


def n2(v):
    return f"{v:,.2f}"


def esc(s):
    return html.escape(str(s), quote=True)


def day_label(day):
    d = datetime.date.fromisoformat(day)
    return f"{d.day} {MONTHS[d.month - 1]}"


# ── daily reference file ────────────────────────────────────────────────────────────────────────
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
chg = ((raw[24] - prev24) / prev24 * 100.0) if prev24 else None
prev21 = (prev24 * 21.0 / 24.0) if prev24 else None
history = list(reversed(daily["days"]))[:14]
chart_series = daily["days"][-21:]

build_label = f"{build_riyadh.strftime('%H:%M')} بتوقيت السعودية، {build_riyadh.day} {MONTHS[build_riyadh.month - 1]} {build_riyadh.year}"
quote_label = f"{quote_riyadh.strftime('%H:%M')} بتوقيت السعودية، {quote_riyadh.day} {MONTHS[quote_riyadh.month - 1]} {quote_riyadh.year}"
snap_note = (
    "السوق العالمي مغلق في عطلة الأسبوع: السعر المرجعي أعلاه هو آخر إغلاق، وقت السعر لدى المصدر "
    + quote_label
    + "، ولا يتغير حتى إعادة الفتح."
    if closed
    else "لقطة سعرية ثابتة: بُنيت هذه الصفحة في " + build_label + "، والأرقام أعلاه هي ما نُشر عند ذلك الوقت ولا تتغير من تلقاء نفسها."
)

ADSENSE = (
    '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=%s" '
    'crossorigin="anonymous"></script>\n<meta name="google-adsense-account" content="%s">'
    % (ADSENSE_CLIENT, ADSENSE_CLIENT)
)

# GA4 tag and consent gate, byte-identical to the block the main sites serve. Shared file so the
# two gold sites and the main site can never drift apart on the consent gate.
ANALYTICS = (
    pathlib.Path(__file__).resolve().parent.parent.joinpath("analytics-tag.html")
    .read_text(encoding="utf-8")
    .strip()
)

KINFO = {
    24: {
        "purity": "99.99%",
        "mark": "999.9",
        "badge": "ذهب خالص للسبائك والاستثمار",
        "use": "السبائك الاستثمارية والادخار طويل الأجل (1 غرام حتى 1 كيلو)",
        "intro": (
            "الذهب عيار 24 هو أنقى عيارات الذهب المتداولة في السوق السعودي بنسبة نقاء 99.99% (ختم 999.9)، "
            "وهو الأساس الذي تُشتق منه أسعار كافة العيارات الأخرى. يُستخدم عيار 24 بشكل رئيسي في السبائك الاستثمارية "
            "السويسرية والمحلية، والتي تخضع لنسبة الصفر في ضريبة القيمة المضافة (0%) متى استوفت شروط الذهب الاستثماري "
            "(نقاء 99% فأكثر وشكل قابل للتداول في سوق السبائك العالمية) وفق لوائح هيئة الزكاة والضريبة والجمارك."
        ),
        "tips": [
            "اختر السبائك المعتمدة (999.9) المختومة داخل غلافها الأصلي مع فاتورة ضريبية توضح الإعفاء (0%) للسبائك الاستثمارية.",
            "السبائك متوسطة وكبيرة الوزن (10 غرام، الأونصة 31.1 غرام، 50 غرام، 100 غرام) تحمل علاوة مصنعية أقل لكل غرام من سبائك 1–2.5 غرام.",
            "احتفظ بالفاتورة الأصلية وتغليف السبيكة السليم لسهولة إعادة بيعها بأقل فرق ممكن في محلات الرياض وجدة والدمام.",
        ],
        "faq": [
            ("كم سعر غرام الذهب عيار 24 في السعودية اليوم؟", f"السعر المرجعي للذهب الخام عيار 24 اليوم هو {n2(raw[24])} ريال سعودي للغرام (${n2(raw_usd[24])})، محسوب من سعر الأونصة العالمي بسعر ربط الريال الرسمي 3.75."),
            ("هل على سبائك الذهب عيار 24 ضريبة 15% في السعودية؟", "تخضع السبائك الاستثمارية بنقاء 99% فأكثر القابلة للتداول في سوق السبائك العالمية لنسبة صفر ضريبة (0%) وفق ضوابط هيئة الزكاة والضريبة والجمارك، بخلاف المشغولات الذهبية التي تخضع لضريبة القيمة المضافة 15%. راجع فاتورتك دائماً."),
            ("كم سعر سبيكة كيلو ذهب عيار 24 بالريال اليوم؟", f"القيمة الخام لسبيكة 1 كيلو (1000 غرام عيار 24) اليوم هي {n2(raw[24] * 1000)} ريال سعودي قبل علاوة السك والتاجر."),
        ],
    },
    22: {
        "purity": "91.7%",
        "mark": "916",
        "badge": "مجوهرات فاخرة (ختم 916)",
        "use": "الأساور والغوايش الثقيلة وأطقم المجوهرات الفاخرة",
        "intro": (
            "الذهب عيار 22 يحتوي على 91.7% من الذهب الخالص ويحمل ختم 916. يتميز بلون أصفر مشبع قريب من عيار 24 "
            "وصلابة تسمح بصياغة الغوايش والأساور والقلائد الفاخرة، وتُطبَّق على مشغولاته في السعودية المصنعية "
            "وضريبة القيمة المضافة 15% على قيمة الفاتورة."
        ),
        "tips": [
            "تأكد من وجود ختم 916 على القطعة ومطابقته للوزن والعيار المدوَّنين في الفاتورة الإلكترونية.",
            "قارن المصنعية بين أكثر من محل في أسواق الذهب مثل طيبة والثميري بالرياض أو سوق اليمامة بجدة.",
            "استخدم الحاسبة التفاعلية لإضافة مصنعية المحل وضريبة 15% قبل إتمام الشراء.",
        ],
        "faq": [
            ("كم سعر غرام الذهب عيار 22 في السعودية اليوم؟", f"السعر المرجعي للذهب الخام عيار 22 اليوم هو {n2(raw[22])} ريال سعودي للغرام (${n2(raw_usd[22])}) بدون مصنعية أو ضريبة."),
            ("ما الفرق بين عيار 22 وعيار 21 في السعودية؟", "عيار 22 يحتوي على 91.7% ذهب خالص بينما عيار 21 يحتوي على 87.5%. عيار 21 هو الأكثر انتشاراً وتداولاً في الشبكة والمجوهرات السعودية اليومية لمتانته وتوافر تصاميمه."),
        ],
    },
    21: {
        "purity": "87.5%",
        "mark": "875",
        "badge": "الأكثر طلباً في السعودية",
        "use": "الشبكة والأطقم السعودية والغوايش والجنيه الذهب السعودي",
        "intro": (
            "الذهب عيار 21 هو العيار الأول والأكثر مبيعاً وتداولاً في أسواق الذهب بالمملكة العربية السعودية بنسبة "
            "نقاء 87.5% (ختم 875). يجمع بين حفظ القيمة والصلابة للاستخدام اليومي، كما يُعد العيار الرسمي للجنيه "
            "الذهب السعودي (8 غرام عيار 21) ونصف وربع الجنيه."
        ),
        "tips": [
            f"قيمة الذهب الخام في الجنيه الذهب السعودي (8 غرام عيار 21) اليوم هي {n2(raw[21] * 8)} ريال قبل المصنعية أو علاوة الصك.",
            "احسب ضريبة القيمة المضافة 15% على المشغولات الذهبية (الذهب + المصنعية) لتقدير الفاتورة النهائية بدقة.",
            "عند بيع الذهب المستعمل عيار 21، قارن عرض المحل مع القيمة الخام للوزن الصافي بعد استبعاد الفصوص والأحجار.",
        ],
        "faq": [
            ("كم سعر غرام الذهب عيار 21 في السعودية اليوم؟", f"السعر المرجعي للذهب الخام عيار 21 اليوم هو {n2(raw[21])} ريال سعودي للغرام (${n2(raw_usd[21])})، قبل المصنعية وضريبة القيمة المضافة 15%."),
            ("كم سعر الجنيه الذهب السعودي (8 غرام عيار 21) اليوم؟", f"قيمة الذهب الخام في الجنيه الذهب (8 غرام عيار 21) تبلغ اليوم {n2(raw[21] * 8)} ريال، ونصف الجنيه (4 غرام) {n2(raw[21] * 4)} ريال، وربع الجنيه (2 غرام) {n2(raw[21] * 2)} ريال قبل المصنعية أو أي رسوم."),
            ("هل سعر غرام عيار 21 شامل الضريبة؟", "لا. الأرقام هنا قيمة المعدن الخام بلا ضريبة. الضريبة تُحسب على فاتورة المحل: 15% على المشغولات الذهبية عند الشراء من محل مسجل، بينما السبائك الاستثمارية بنقاء 99% فأكثر وبصيغة قابلة للتداول معفاة بنسبة صفر."),
        ],
    },
    18: {
        "purity": "75%",
        "mark": "750",
        "badge": "الألماس والتصاميم الإيطالية",
        "use": "مجوهرات الألماس والتصاميم الإيطالية والذهب الأبيض والوردي",
        "intro": (
            "الذهب عيار 18 يحتوي على 75% ذهب خالص (ختم 750) و25% معادن تمنحه صلابة عالية تسمح بتثبيت فصوص "
            "الألماس وصياغة التصاميم الإيطالية العصرية بألوان الأصفر والأبيض والروز جولد، ويحظى بإقبال واسع "
            "في المجمعات والمولات الكبرى بالرياض وجدة والخبر."
        ),
        "tips": [
            "في قطع الألماس اطلب شهادة معتمدة للأحجار منفصلة عن فاتورة وزن الذهب الصافي.",
            "تكون مصنعية عيار 18 أعلى في العادة من عيار 21 بسبب دقة الصياغة الإيطالية، فافصل المصنعية عند المقارنة.",
            "تخضع مشغولات عيار 18 لضريبة القيمة المضافة 15% وفق الفاتورة الإلكترونية.",
        ],
        "faq": [
            ("كم سعر غرام الذهب عيار 18 في السعودية اليوم؟", f"السعر المرجعي للذهب الخام عيار 18 اليوم هو {n2(raw[18])} ريال سعودي للغرام (${n2(raw_usd[18])}) قبل المصنعية وضريبة 15%."),
            ("هل الذهب عيار 18 مناسب للادخار أم للزينة؟", "يُفضَّل عيار 18 للزينة اليومية ومجوهرات الألماس لصلابته وتصاميمه، بينما يُفضَّل عيار 24 (السبائك الاستثمارية المعفاة من الضريبة) أو عيار 21 قليل المصنعية بغرض الادخار."),
        ],
    },
}


# ── SVG Chart ───────────────────────────────────────────────────────────────────────────────────
def render_chart_svg(series):
    if not series or len(series) < 2:
        return '<p class="note">تتجمع البيانات اليومية لبناء المخطط البياني لحركة السعر.</p>'
    vals = [d["g24"] for d in series]
    min_v = min(vals)
    max_v = max(vals)
    span = max(max_v - min_v, 1.0)
    W, H, padL, padR, padT, padB = 720, 210, 56, 16, 18, 30
    plotW = W - padL - padR
    plotH = H - padT - padB
    pts = []
    for i, d in enumerate(series):
        x = padL + (i / (len(series) - 1)) * plotW
        y = padT + (1.0 - (d["g24"] - min_v) / span) * plotH
        pts.append((x, y, d))
    line_path = " ".join(
        ("%s%.1f,%.1f" % ("M" if i == 0 else "L", x, y)) for i, (x, y, _) in enumerate(pts)
    )
    area_path = "%s L%.1f,%.1f L%.1f,%.1f Z" % (
        line_path,
        pts[-1][0],
        padT + plotH,
        pts[0][0],
        padT + plotH,
    )
    mid_v = (min_v + max_v) / 2.0
    first, last = series[0], series[-1]
    diff = last["g24"] - first["g24"]
    pct = (diff / first["g24"] * 100.0) if first["g24"] else 0.0
    y_ticks = "".join(
        '<line x1="%d" y1="%.1f" x2="%d" y2="%.1f" class="chart-grid"/>'
        '<text x="%d" y="%.1f" text-anchor="end" class="chart-lbl">%.1f</text>'
        % (padL, padT + (idx / 2.0) * plotH, W - padR, padT + (idx / 2.0) * plotH, padL - 8, padT + (idx / 2.0) * plotH + 4, v)
        for idx, v in enumerate((max_v, mid_v, min_v))
    )
    seen_idx = []
    for idx in (0, (len(series) - 1) // 2, len(series) - 1):
        if idx not in seen_idx:
            seen_idx.append(idx)
    x_ticks = "".join(
        '<text x="%.1f" y="%d" text-anchor="middle" class="chart-lbl">%s</text>'
        % (pts[i][0], H - 8, esc(pts[i][2]["day"][5:]))
        for i in seen_idx
    )
    dots = "".join(
        '<circle cx="%.1f" cy="%.1f" r="%.1f" class="%s"><title>%s: %s SAR</title></circle>'
        % (
            x,
            y,
            4.5 if i == len(pts) - 1 else 2.5,
            "chart-dot-last" if i == len(pts) - 1 else "chart-dot",
            esc(d["day"]),
            n2(d["g24"]),
        )
        for i, (x, y, d) in enumerate(pts)
    )
    cls = "up-txt" if diff >= 0 else "dn-txt"
    sign = "+" if diff >= 0 else ""
    return (
        '<div class="chart-stats">'
        f'<div><span>أدنى سعر</span><strong>{n2(min_v)} <small>ريال</small></strong></div>'
        f'<div><span>أعلى سعر</span><strong>{n2(max_v)} <small>ريال</small></strong></div>'
        f'<div><span>تغيّر {len(series)} يوماً</span><strong class="{cls}">{sign}{diff:.2f} ({sign}{pct:.2f}%)</strong></div>'
        "</div>"
        '<div class="chart-wrap">'
        f'<svg viewBox="0 0 {W} {H}" class="trend-svg" role="img" aria-label="مخطط حركة سعر الذهب عيار 24 في السعودية">'
        '<defs><linearGradient id="saGoldArea" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0%" stop-color="var(--gold)" stop-opacity="0.28"/>'
        '<stop offset="100%" stop-color="var(--gold)" stop-opacity="0.02"/>'
        "</linearGradient></defs>"
        f'{y_ticks}<path d="{area_path}" fill="url(#saGoldArea)"/>'
        f'<path d="{line_path}" fill="none" stroke="var(--gold)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'
        f"{dots}{x_ticks}</svg></div>"
    )


# ── Shared CSS (plain string — no brace escaping needed) ────────────────────────────────────────
CSS = """
:root{
  --bg:#f6f8f7;--card:#ffffff;--card2:#eef5f2;--ink:#0d231b;--muted:#465f56;--line:#d2dfd9;
  --emerald:#046346;--emerald2:#05805a;--mint:#d9f4ea;--gold:#b45309;--gold-soft:#fef3c7;--gold-bd:#d97706;
  --up:#15803d;--up-bg:#dcfce7;--dn:#b91c1c;--dn-bg:#fee2e2;--warn:#92400e;--warn-bg:#fef3c7;
  --shadow:0 6px 24px rgba(4,99,70,.06);--rad:14px;
}
:root[data-theme="dark"]{
  --bg:#0a120f;--card:#111d19;--card2:#172621;--ink:#ebf3f0;--muted:#9ab2a9;--line:#233730;
  --emerald:#10b981;--emerald2:#34d399;--mint:#10352a;--gold:#fbbf24;--gold-soft:#2c220e;--gold-bd:#d97706;
  --up:#4ade80;--up-bg:#103321;--dn:#f87171;--dn-bg:#381616;--warn:#fbbf24;--warn-bg:#2e220c;
  --shadow:0 10px 28px rgba(0,0,0,.35);
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);font-family:'Cairo',Tahoma,system-ui,sans-serif;line-height:1.68;-webkit-font-smoothing:antialiased}
a{color:var(--emerald);text-decoration:none}
a:hover{text-decoration:underline}
.wrap{max-width:1120px;margin:0 auto;padding:0 16px 48px}
.site-hdr{position:sticky;top:0;z-index:80;background:color-mix(in srgb,var(--card) 92%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.hdr-in{max-width:1120px;margin:0 auto;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px;color:var(--ink);font-weight:800;font-size:17px;text-decoration:none!important}
.mark{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,#046346,#b45309);color:#fff;font-size:14px;font-weight:800;flex:none}
.brand small{display:block;font-weight:500;font-size:11px;color:var(--muted);line-height:1.2}
.hdr-actions{display:flex;align-items:center;gap:8px}
.pill-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:36px;padding:0 12px;border-radius:9px;border:1px solid var(--line);background:var(--card2);color:var(--ink);font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none!important}
.pill-btn:hover{border-color:var(--gold-bd);color:var(--gold)}
.nav-bar{background:var(--card2);border-bottom:1px solid var(--line);overflow-x:auto;scrollbar-width:none}
.nav-bar::-webkit-scrollbar{display:none}
.nav-in{max-width:1120px;margin:0 auto;padding:0 12px;display:flex;gap:4px;white-space:nowrap}
.nav-in a{display:inline-flex;align-items:center;padding:10px 13px;font-size:13.5px;font-weight:700;color:var(--muted);border-bottom:2px solid transparent;text-decoration:none!important}
.nav-in a:hover,.nav-in a[aria-current="page"]{color:var(--emerald);border-bottom-color:var(--gold-bd)}
.crumbs{font-size:12.5px;color:var(--muted);margin:14px 0 6px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.crumbs a{color:var(--muted)}
.hero-head{margin:14px 0 14px}
h1{font-size:clamp(22px,4.8vw,34px);line-height:1.3;margin:0 0 6px;font-weight:800}
.lede{color:var(--muted);font-size:14px;margin:0}
.lede b{color:var(--ink)}
.snap-note{background:var(--card2);color:var(--muted);border:1px solid var(--line);border-radius:10px;padding:10px 14px;font-size:13px;font-weight:600;margin:12px 0}
.snap-note.warn{background:var(--warn-bg);color:var(--warn);border-color:var(--gold-bd);font-size:13.5px;font-weight:700}
.honest-bar{background:var(--warn-bg);color:var(--warn);border:1px solid color-mix(in srgb,var(--gold-bd) 55%,transparent);border-radius:11px;padding:10px 14px;font-size:13px;margin:12px 0 0}
.hero-card{background:linear-gradient(135deg,var(--card) 0%,var(--card2) 100%);border:1px solid var(--line);border-top:3px solid var(--gold-bd);border-radius:var(--rad);padding:20px;box-shadow:var(--shadow);display:grid;gap:16px}
@media(min-width:780px){.hero-card{grid-template-columns:1.25fr 1fr;align-items:center;padding:24px}}
.hero-kicker{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:var(--emerald);background:var(--mint);padding:3px 10px;border-radius:20px;margin-bottom:8px}
.live-dot{width:7px;height:7px;border-radius:50%;background:var(--up);display:inline-block}
.big-price{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.big-num{font-size:clamp(34px,8vw,56px);font-weight:800;color:var(--emerald);line-height:1.05;font-variant-numeric:tabular-nums;direction:ltr}
.big-unit{font-size:15px;font-weight:700;color:var(--muted)}
.sub-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.sub-pill{background:var(--card);border:1px solid var(--line);border-radius:9px;padding:6px 11px;font-size:12.5px;color:var(--muted);font-variant-numeric:tabular-nums}
.sub-pill b{color:var(--ink)}
.hero-side{display:grid;gap:10px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px}
.chg-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:8px;font-size:13.5px;font-weight:800;width:fit-content}
.chg-pill.up{background:var(--up-bg);color:var(--up)}
.chg-pill.dn{background:var(--dn-bg);color:var(--dn)}
.chg-pill.fl{background:var(--card2);color:var(--muted)}
.side-row{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:13.5px;border-top:1px dashed var(--line);padding-top:8px}
.side-row span{color:var(--muted)}
.side-row b{font-variant-numeric:tabular-nums;direction:ltr}
.action-bar{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 18px}
.btn-share{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:inherit;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none!important}
.btn-share:hover{border-color:var(--emerald);color:var(--emerald)}
.btn-share.wa{border-color:rgba(21,128,61,.35);color:var(--up)}
.btn-share.tg{border-color:rgba(14,116,144,.35);color:#0284c7}
.k-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0 22px}
@media(min-width:740px){.k-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.k-card{display:flex;flex-direction:column;gap:5px;background:var(--card);border:1px solid var(--line);border-radius:var(--rad);padding:15px 14px;color:var(--ink);text-decoration:none!important;box-shadow:var(--shadow);transition:transform .16s,border-color .16s}
.k-card:hover{transform:translateY(-2px);border-color:var(--gold-bd)}
.k-card.feat{border-top:3px solid var(--gold-bd)}
.k-top{display:flex;align-items:center;justify-content:space-between;gap:6px}
.k-badge{font-size:12px;font-weight:800;padding:2px 9px;border-radius:20px;background:var(--gold-soft);color:var(--gold)}
.k-pur{font-size:11.5px;color:var(--muted);font-weight:700}
.k-val{font-size:24px;font-weight:800;color:var(--emerald);line-height:1.2;font-variant-numeric:tabular-nums;direction:ltr;text-align:start}
.k-val small{font-size:12px;color:var(--muted);font-weight:600}
.k-sub{font-size:12px;color:var(--muted);display:flex;justify-content:space-between;border-top:1px solid var(--line);padding-top:6px;margin-top:2px}
.k-sub b{color:var(--ink);direction:ltr;font-variant-numeric:tabular-nums}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--rad);padding:18px;margin:0 0 18px;box-shadow:var(--shadow)}
.sec-h{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:0 0 12px;padding-bottom:10px;border-bottom:1px solid var(--line)}
.sec-h h2{margin:0;font-size:18px;font-weight:800;color:var(--ink)}
.sec-tag{font-size:12px;font-weight:700;padding:3px 9px;border-radius:7px;background:var(--mint);color:var(--emerald)}
.tbl-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:11px}
table{width:100%;border-collapse:collapse;font-size:13.5px}
th,td{padding:10px 11px;text-align:start;border-top:1px solid var(--line);font-variant-numeric:tabular-nums;white-space:nowrap}
thead th{background:var(--card2);color:var(--muted);font-size:12px;font-weight:800;border-top:0}
tbody tr:hover td{background:var(--card2)}
tbody tr.hi td{background:color-mix(in srgb,var(--mint) 42%,var(--card))}
td.num{direction:ltr;text-align:end;font-weight:700}
td.muted{color:var(--muted)}
.note{color:var(--muted);font-size:12.5px;margin:10px 0 0}
.grid-2{display:grid;gap:18px}
@media(min-width:860px){.grid-2{grid-template-columns:1fr 1fr;align-items:start}}
.hl-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0 0 14px}
@media(min-width:680px){.hl-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.hl-card{background:var(--card2);border:1px solid var(--line);border-radius:11px;padding:12px;display:flex;flex-direction:column;gap:4px}
.hl-card span{font-size:12px;color:var(--muted)}
.hl-card strong{font-size:18px;color:var(--emerald);direction:ltr;text-align:start;font-variant-numeric:tabular-nums}
.hl-card small{font-size:11.5px;color:var(--muted);font-weight:600}
.calc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:14px}
.fld label{display:block;font-size:12.5px;font-weight:700;color:var(--muted);margin-bottom:5px}
.fld input,.fld select{width:100%;padding:10px 11px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:inherit;font-size:14px;font-weight:700}
.fld input:focus,.fld select:focus{outline:2px solid var(--gold-bd);border-color:transparent}
.preset-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.preset{padding:3px 9px;border-radius:7px;border:1px solid var(--line);background:var(--card2);color:var(--muted);font:inherit;font-size:12px;font-weight:700;cursor:pointer}
.preset:hover{border-color:var(--gold-bd);color:var(--ink)}
.calc-out{background:var(--card2);border:1px solid var(--line);border-radius:12px;padding:14px;display:grid;gap:8px}
.calc-line{display:flex;justify-content:space-between;align-items:baseline;font-size:13.5px}
.calc-line span{color:var(--muted)}
.calc-line b{direction:ltr;font-variant-numeric:tabular-nums}
.calc-total{border-top:2px solid var(--line);padding-top:10px;margin-top:4px;font-size:16px}
.calc-total b{font-size:21px;color:var(--emerald)}
.chart-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:12px}
.chart-stats>div{background:var(--card2);border:1px solid var(--line);border-radius:10px;padding:9px 11px}
.chart-stats span{display:block;font-size:11.5px;color:var(--muted)}
.chart-stats strong{font-size:15px;direction:ltr;display:inline-block;font-variant-numeric:tabular-nums}
.up-txt{color:var(--up)}.dn-txt{color:var(--dn)}
.chart-wrap{width:100%;overflow:hidden}
.trend-svg{width:100%;height:auto;display:block}
.chart-grid{stroke:var(--line);stroke-dasharray:3 3;stroke-width:1}
.chart-lbl{fill:var(--muted);font-size:11px;font-family:inherit}
.chart-dot{fill:var(--card);stroke:var(--gold);stroke-width:2}
.chart-dot-last{fill:var(--emerald);stroke:var(--card);stroke-width:2}
.steps{margin:0;padding:0;list-style:none;display:grid;gap:10px}
.steps li{background:var(--card2);border:1px solid var(--line);border-radius:11px;padding:12px 14px;font-size:13.5px}
.steps b{display:block;color:var(--emerald);margin-bottom:3px;font-size:14px}
.cities{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0 0;padding:0;list-style:none}
.cities li{border:1px solid var(--line);background:var(--card2);border-radius:8px;padding:5px 11px;font-size:13px;font-weight:700;color:var(--muted)}
.faq-list{display:grid;gap:8px}
.faq-list details{background:var(--card2);border:1px solid var(--line);border-radius:11px;padding:11px 14px}
.faq-list summary{font-weight:800;font-size:14px;cursor:pointer;color:var(--ink)}
.faq-list p{margin:8px 0 0;font-size:13.5px;color:var(--muted)}
.link-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.link-pills a{padding:7px 12px;border-radius:9px;background:var(--card2);border:1px solid var(--line);font-size:13px;font-weight:700;color:var(--ink);text-decoration:none!important}
.link-pills a:hover{border-color:var(--gold-bd);color:var(--gold)}
.foot{border-top:1px solid var(--line);margin-top:26px;padding-top:16px;color:var(--muted);font-size:12.5px}
.foot p{margin:0 0 6px}
.foot-links{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:10px}
"""

# ── Client JS (plain string template with safe placeholder substitution) ────────────────────────
JS_TEMPLATE = """<script>
(function(){
  var root=document.documentElement;
  var saved=localStorage.getItem('saudigold_theme');
  if(saved==='dark'||saved==='light')root.setAttribute('data-theme',saved);
  var tbtn=document.getElementById('theme-btn');
  function syncTheme(){if(!tbtn)return;tbtn.textContent=root.getAttribute('data-theme')==='dark'?'☀️':'🌙';}
  syncTheme();
  if(tbtn)tbtn.addEventListener('click',function(){
    var next=root.getAttribute('data-theme')==='dark'?'light':'dark';
    root.setAttribute('data-theme',next);localStorage.setItem('saudigold_theme',next);syncTheme();
  });

  var D=__DATA_JSON__;
  function fmt(v){return Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});}
  function set(id,val){var el=document.getElementById(id);if(el)el.textContent=val;}

  var cbtn=document.getElementById('copy-summary');
  if(cbtn)cbtn.addEventListener('click',function(){
    var txt='أسعار الذهب اليوم في السعودية ('+D.day+') بالريال:\\n'
      +'عيار 24: '+fmt(D.raw['24'])+' ريال\\n'
      +'عيار 22: '+fmt(D.raw['22'])+' ريال\\n'
      +'عيار 21: '+fmt(D.raw['21'])+' ريال\\n'
      +'عيار 18: '+fmt(D.raw['18'])+' ريال\\n'
      +'الجنيه الذهب (8غ عيار 21): '+fmt(D.raw['21']*8)+' ريال\\n'
      +'الأونصة: $'+fmt(D.ounceUsd)+'\\n'
      +'https://'+D.host+'/';
    if(navigator.clipboard){
      navigator.clipboard.writeText(txt).then(function(){
        var old=cbtn.textContent;cbtn.textContent='✓ تم نسخ ملخص الأسعار';
        setTimeout(function(){cbtn.textContent=old;},2200);
      });
    }
  });

  // 1. Saudi Purchase Calculator (Making Charge + 15% VAT or 0% Investment Bullion)
  var ck=document.getElementById('c-karat'),cw=document.getElementById('c-weight'),cu=document.getElementById('c-unit'),cm=document.getElementById('c-making'),cv=document.getElementById('c-vat');
  function calcBuy(){
    if(!ck||!cw)return;
    var k=String(ck.value||'21');
    var base=D.raw[k]||0;
    var w=Math.max(0,parseFloat(cw.value)||0);
    var u=cu?cu.value:'g';
    var grams=u==='tola'?w*D.tola:u==='oz'?w*D.oz:w;
    var mc=Math.max(0,parseFloat(cm?cm.value:0)||0);
    var vatRate=cv?parseFloat(cv.value)||0:15;
    var metal=base*grams;
    var making=mc*grams;
    var sub=metal+making;
    var vat=sub*(vatRate/100);
    var tot=sub+vat;
    set('o-grams',grams.toFixed(2)+' غرام');
    set('o-metal',fmt(metal)+' ريال');
    set('o-making',fmt(making)+' ريال');
    set('o-vat',fmt(vat)+' ريال ('+vatRate+'%)');
    set('o-total',fmt(tot)+' ريال');
    set('o-usd','$'+fmt(tot/D.sar)+' USD');
    set('o-per-g',grams>0?fmt(tot/grams)+' ريال/غ':'—');
  }
  [ck,cw,cu,cm,cv].forEach(function(el){if(el){el.addEventListener('input',calcBuy);el.addEventListener('change',calcBuy);}});
  document.querySelectorAll('[data-mc-preset]').forEach(function(b){
    b.addEventListener('click',function(){if(cm){cm.value=b.getAttribute('data-mc-preset');calcBuy();}});
  });
  calcBuy();

  // 2. Saudi Used Gold Selling Estimator
  var uk=document.getElementById('u-karat'),uw=document.getElementById('u-weight'),ud=document.getElementById('u-disc');
  function calcUsed(){
    if(!uk||!uw)return;
    var k=String(uk.value||'21');
    var base=D.raw[k]||0;
    var w=Math.max(0,parseFloat(uw.value)||0);
    var disc=Math.min(25,Math.max(0,parseFloat(ud?ud.value:2)||0));
    var melt=base*w;
    var est=melt*(1-disc/100);
    set('u-melt',fmt(melt)+' ريال');
    set('u-deduct',fmt(melt-est)+' ريال ('+disc+'%)');
    set('u-net',fmt(est)+' ريال');
  }
  [uk,uw,ud].forEach(function(el){if(el){el.addEventListener('input',calcUsed);el.addEventListener('change',calcUsed);}});
  calcUsed();

  // 3. Zakat Calculator
  var zk=document.getElementById('z-karat'),zw=document.getElementById('z-weight');
  function calcZakat(){
    if(!zk||!zw)return;
    var k=Number(zk.value)||21;
    var w=Math.max(0,parseFloat(zw.value)||0);
    var fine=w*(k/24);
    var nisab=85*D.raw['24'];
    var val=fine*D.raw['24'];
    set('z-nisab',fmt(nisab)+' ريال');
    set('z-fine',fine.toFixed(2)+' غرام عيار 24');
    set('z-val',fmt(val)+' ريال');
    set('z-due',fine>=85?(fmt(val*0.025)+' ريال ('+(fine*0.025).toFixed(2)+' غرام عيار 24)'):'أقل من النصاب (85 غرام عيار 24) — لا زكاة واجبة');
  }
  [zk,zw].forEach(function(el){if(el){el.addEventListener('input',calcZakat);el.addEventListener('change',calcZakat);}});
  calcZakat();

  // Snapshot age. The note below is static in the HTML, so a reader with scripts off still
  // sees the snapshot time; the stale warning is re-evaluated while the tab stays open.
  var el=document.getElementById('stale');
  var baseNote=el?el.textContent:'';
  var b=Date.parse(__BUILD_ISO__);
  var staleMsg='هذه الصفحة لم تُحدَّث منذ أكثر من 3 ساعات. الأرقام المعروضة قديمة، وراجع وقت البناء أدناه.';
  function refreshStale(){
    if(!el||!isFinite(b))return;
    var h=(Date.now()-b)/3600000;
    if(__CLOSED__){el.textContent=baseNote;el.className='snap-note';return;}
    if(h>3){el.textContent=staleMsg+' ('+Math.floor(h)+'h)';el.className='snap-note warn';}
    else{el.textContent=baseNote;el.className='snap-note';}
  }
  refreshStale();
  document.addEventListener('visibilitychange',refreshStale);
  var m=document.querySelector('meta[name="saudigold-build"]');
  var stamp=m?m.content:null;
  function check(){
    refreshStale();
    if(!stamp)return;
    fetch(location.pathname+location.search,{cache:'no-store'}).then(function(r){return r.text();}).then(function(t){
      var n=/saudigold-build" content="([^"]+)"/.exec(t);
      if(n&&n[1]&&n[1]!==stamp){location.reload();}
    }).catch(function(){});
  }
  setInterval(check,60000);
})();
</script>"""

SNAPSHOT_DATA = {
    "raw": {str(k): round(raw[k], 4) for k in KARATS},
    "sar": SAR,
    "oz": OZ,
    "tola": TOLA,
    "ounceUsd": round(mid, 2),
    "day": today,
    "host": HOST,
}
CLIENT_JS = (
    JS_TEMPLATE.replace("__DATA_JSON__", json.dumps(SNAPSHOT_DATA, ensure_ascii=False))
    .replace("__BUILD_ISO__", json.dumps(build_iso))
    .replace("__CLOSED__", "true" if closed else "false")
)

NAV_LINKS = [
    ("/", "الرئيسية"),
    ("/24k/", "عيار 24"),
    ("/22k/", "عيار 22"),
    ("/21k/", "عيار 21"),
    ("/18k/", "عيار 18"),
    ("/bars/", "السبائك والجنيه الذهب"),
    ("/calculator/", "الحاسبات والزكاة"),
]


# ── Reusable Sections ───────────────────────────────────────────────────────────────────────────
def buy_calc_section(default_k=21):
    default_vat = 0 if default_k == 24 else 15
    default_mc = 0 if default_k == 24 else 20
    opts = "".join(
        f'<option value="{k}"{" selected" if k == default_k else ""}>عيار {k}</option>'
        for k in KARATS
    )
    return f"""<section class="card" id="calculator">
    <div class="sec-h"><h2>حاسبة تقدير فاتورة مشغولات ذهبية (بالمصنعية والضريبة)</h2><span class="sec-tag">تفاعلية فورية</span></div>
    <div class="calc-grid">
      <div class="fld"><label for="c-karat">العيار</label><select id="c-karat">{opts}</select></div>
      <div class="fld"><label for="c-weight">الوزن</label><input id="c-weight" type="number" min="0" step="0.1" value="10"></div>
      <div class="fld"><label for="c-unit">الوحدة</label>
        <select id="c-unit"><option value="g">غرام</option><option value="tola">تولة (11.664 غ)</option><option value="oz">أونصة (31.1035 غ)</option></select>
      </div>
      <div class="fld"><label for="c-making">المصنعية (ريال / غرام)</label>
        <input id="c-making" type="number" min="0" step="1" value="{default_mc}">
        <div class="preset-row">
          <button type="button" class="preset" data-mc-preset="0">0</button>
          <button type="button" class="preset" data-mc-preset="10">+10</button>
          <button type="button" class="preset" data-mc-preset="20">+20</button>
          <button type="button" class="preset" data-mc-preset="35">+35</button>
          <button type="button" class="preset" data-mc-preset="50">+50</button>
        </div>
      </div>
      <div class="fld"><label for="c-vat">ضريبة القيمة المضافة</label>
        <select id="c-vat">
          <option value="15"{" selected" if default_vat == 15 else ""}>15% (المشغولات الذهبية)</option>
          <option value="0"{" selected" if default_vat == 0 else ""}>0% (سبائك استثمارية 99%+)</option>
        </select>
      </div>
    </div>
    <div class="calc-out">
      <div class="calc-line"><span>الوزن الإجمالي</span><b id="o-grams">10.00 غرام</b></div>
      <div class="calc-line"><span>قيمة الذهب الخام (بدون مصنعية)</span><b id="o-metal">—</b></div>
      <div class="calc-line"><span>إجمالي المصنعية</span><b id="o-making">—</b></div>
      <div class="calc-line"><span>ضريبة القيمة المضافة</span><b id="o-vat">—</b></div>
      <div class="calc-line calc-total"><span>الإجمالي التقديري بالريال السعودي</span><b id="o-total">—</b></div>
      <div class="calc-line"><span>بالدولار · متوسط سعر الغرام الشامل</span><b><span id="o-usd">—</span> · <span id="o-per-g">—</span></b></div>
    </div>
    <p class="note" data-nosnippet>المصنعية رقم افتراضي تعدّله حسب عرض المحل. الفاتورة الضريبية الرسمية هي المرجع المعتمد.</p>
  </section>"""


def used_gold_section():
    opts = "".join(
        f'<option value="{k}"{" selected" if k == 21 else ""}>عيار {k}</option>'
        for k in KARATS
    )
    return f"""<section class="card" id="used-gold">
    <div class="sec-h"><h2>حاسبة بيع الذهب المستعمل في السعودية</h2><span class="sec-tag">قبل التفاوض</span></div>
    <div class="calc-grid">
      <div class="fld"><label for="u-karat">العيار</label><select id="u-karat">{opts}</select></div>
      <div class="fld"><label for="u-weight">الوزن الصافي بدون فصوص (غرام)</label><input id="u-weight" type="number" min="0" step="0.5" value="20"></div>
      <div class="fld"><label for="u-disc">هامش المحل التقديري (%)</label><input id="u-disc" type="number" min="0" max="25" step="0.5" value="2"></div>
    </div>
    <div class="calc-out">
      <div class="calc-line"><span>قيمة الذهب الخام الكاملة في القطعة</span><b id="u-melt">—</b></div>
      <div class="calc-line"><span>خصم هامش التاجر التقديري</span><b id="u-deduct">—</b></div>
      <div class="calc-line calc-total"><span>صافي القيمة التقديرية عند البيع</span><b id="u-net">—</b></div>
    </div>
    <p class="note" data-nosnippet>لا يوجد سعر رسمي موحد لشراء المستعمل في السعودية؛ التاجر يشتري بوزن المعدن الصافي مخصوماً منه هامشه. قارن عرضين على الأقل قبل البيع.</p>
  </section>"""


def zakat_section():
    opts = "".join(
        f'<option value="{k}"{" selected" if k == 21 else ""}>عيار {k}</option>'
        for k in KARATS
    )
    return f"""<section class="card" id="zakat">
    <div class="sec-h"><h2>حاسبة زكاة الذهب بالريال السعودي</h2><span class="sec-tag">نصاب 85 غرام عيار 24</span></div>
    <div class="calc-grid">
      <div class="fld"><label for="z-karat">عيار الذهب المملوك</label><select id="z-karat">{opts}</select></div>
      <div class="fld"><label for="z-weight">الوزن الصافي (غرام)</label><input id="z-weight" type="number" min="0" step="1" value="100"></div>
    </div>
    <div class="calc-out">
      <div class="calc-line"><span>قيمة النصاب اليوم (85 غرام عيار 24)</span><b id="z-nisab">{n2(85 * raw[24])} ريال</b></div>
      <div class="calc-line"><span>المكافئ من الذهب الخالص عيار 24</span><b id="z-fine">—</b></div>
      <div class="calc-line"><span>القيمة السوقية المرجعية للذهب</span><b id="z-val">—</b></div>
      <div class="calc-line calc-total"><span>الزكاة الواجبة (2.5%)</span><b id="z-due">—</b></div>
    </div>
    <p class="note" data-nosnippet>تجب الزكاة بنسبة 2.5% عند بلوغ النصاب (85 غرام ذهب خالص عيار 24) وحولان الحول الهجري.</p>
  </section>"""


def bullion_and_pound_section():
    weights = [
        (1, "1 غرام"),
        (2.5, "2.5 غرام"),
        (5, "5 غرام"),
        (10, "10 غرام"),
        (20, "20 غرام"),
        (OZ, "أونصة (31.1035 غ)"),
        (50, "50 غرام"),
        (100, "100 غرام"),
        (250, "250 غرام"),
        (500, "500 غرام"),
        (1000, "1 كيلو (1000 غرام)"),
    ]
    rows = "".join(
        f'<tr{" class=\"hi\"" if w in (10, OZ, 100) else ""}><td><strong>{lbl}</strong></td>'
        f'<td class="num">{n2(raw[24] * w)}</td><td class="num muted">${n2(raw_usd[24] * w)}</td></tr>'
        for w, lbl in weights
    )
    return f"""<section class="card">
    <div class="sec-h"><h2>أسعار الجنيه الذهب السعودي وسبائك عيار 24 اليوم</h2><span class="sec-tag">بالريال والدولار</span></div>
    <div class="hl-grid">
      <div class="hl-card"><span>الجنيه الذهب السعودي (8 غ عيار 21)</span><strong>{n2(raw[21] * 8)} <small>ريال</small></strong></div>
      <div class="hl-card"><span>نصف الجنيه الذهب (4 غ عيار 21)</span><strong>{n2(raw[21] * 4)} <small>ريال</small></strong></div>
      <div class="hl-card"><span>ربع الجنيه الذهب (2 غ عيار 21)</span><strong>{n2(raw[21] * 2)} <small>ريال</small></strong></div>
      <div class="hl-card"><span>سبيكة 100 غرام عيار 24</span><strong>{n2(raw[24] * 100)} <small>ريال</small></strong></div>
    </div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>وزن سبيكة عيار 24</th><th>قيمة الذهب الخام (ريال)</th><th>القيمة بالدولار (USD)</th></tr></thead>
      <tbody>{rows}</tbody>
    </table></div>
    <p class="note" data-nosnippet>قيمة المعدن الخالص عيار 24 فقط قبل علاوة السك والتغليف. السبائك الاستثمارية بنقاء 99% فأكثر القابلة للتداول عالمياً تخضع لنسبة صفر ضريبة وفق لوائح هيئة الزكاة والضريبة والجمارك.</p>
  </section>"""


def faq_section(items):
    blocks = "".join(
        f'<details{" open" if i == 0 else ""}><summary>{esc(q)}</summary><p>{esc(a)}</p></details>'
        for i, (q, a) in enumerate(items)
    )
    return f"""<section class="card">
    <div class="sec-h"><h2>الأسئلة الشائعة حول أسعار الذهب في السعودية</h2></div>
    <div class="faq-list">{blocks}</div>
  </section>"""


# ── Layout Shell ────────────────────────────────────────────────────────────────────────────────
def render_page(slug_path, title, desc, h1, lede, crumbs, body, faq, is_home=False):
    self_url = ORIGIN + slug_path
    schema = []
    if is_home:
        schema.append({
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": "ذهب السعودية",
            "alternateName": ["ذهب السعودية", "أسعار الذهب في السعودية", "Saudi Gold Prices"],
            "url": ORIGIN + "/",
            "inLanguage": "ar-SA",
        })
    schema.append({
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": title,
        "description": desc,
        "url": self_url,
        "inLanguage": "ar-SA",
        "dateModified": build_iso,
        "isPartOf": {"@type": "WebSite", "name": "ذهب السعودية", "url": ORIGIN + "/"},
    })
    if crumbs and len(crumbs) > 1:
        schema.append({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": i + 1, "name": n, "item": ORIGIN + u}
                for i, (n, u) in enumerate(crumbs)
            ],
        })
    if faq:
        schema.append({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}}
                for q, a in faq
            ],
        })

    nav_html = "".join(
        f'<a href="{u}"{" aria-current=\"page\"" if u == slug_path else ""}>{lbl}</a>'
        for u, lbl in NAV_LINKS
    )
    foot_links = "".join(f'<a href="{u}">{lbl}</a>' for u, lbl in NAV_LINKS)
    crumbs_html = ""
    if crumbs and len(crumbs) > 1:
        parts = []
        for i, (n, u) in enumerate(crumbs):
            if i == len(crumbs) - 1:
                parts.append(f"<span>{esc(n)}</span>")
            else:
                parts.append(f'<a href="{u}">{esc(n)}</a><span>›</span>')
        crumbs_html = '<nav class="crumbs" aria-label="مسار الصفحة">' + "".join(parts) + "</nav>"

    share_text = urllib.parse.quote(f"{title} — عيار 21: {n2(raw[21])} ريال | عيار 24: {n2(raw[24])} ريال")
    share_url = urllib.parse.quote(self_url, safe="")
    robots_meta = "" if PUBLIC else '<meta name="robots" content="noindex,nofollow">'
    schema_json = json.dumps(schema, ensure_ascii=False)

    return f"""<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="saudigold-build" content="{build_stamp}">
{robots_meta}
<link rel="canonical" href="{self_url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="ذهب السعودية">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{self_url}">
<meta property="og:locale" content="ar_SA">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@500;700;800&display=swap" rel="stylesheet">
<script type="application/ld+json">{schema_json}</script>
{ADSENSE}
{ANALYTICS}
<style>{CSS}</style>
</head>
<body>
<header class="site-hdr">
  <div class="hdr-in">
    <a class="brand" href="/"><span class="mark">Au</span><span>ذهب السعودية<small>أسعار الذهب بالريال السعودي · تحديث مباشر</small></span></a>
    <div class="hdr-actions">
      <button type="button" class="pill-btn" id="theme-btn" aria-label="تبديل المظهر">🌙</button>
      <a class="pill-btn" href="/calculator/">الحاسبة</a>
    </div>
  </div>
  <nav class="nav-bar" aria-label="التنقل الرئيسي"><div class="nav-in">{nav_html}</div></nav>
</header>

<main class="wrap">
  {crumbs_html}
  <div class="hero-head">
    <h1>{h1}</h1>
    <p class="lede">{lede}</p>
  </div>
  <div class="snap-note" id="stale" role="status">{snap_note}</div>

  {body}

  <div class="action-bar">
    <button type="button" class="btn-share" id="copy-summary">📋 نسخ ملخص الأسعار اليوم</button>
    <a class="btn-share wa" href="https://wa.me/?text={share_text}%20{share_url}" target="_blank" rel="noopener">💬 مشاركة واتساب</a>
    <a class="btn-share tg" href="https://t.me/share/url?url={share_url}&text={share_text}" target="_blank" rel="noopener">✈️ مشاركة تيليجرام</a>
  </div>

  <footer class="foot">
    <div class="foot-links">
      {foot_links}
      <a href="/about/">عن الموقع</a>
      <a href="/privacy/">الخصوصية</a>
      <a href="/terms/">الشروط</a>
      <a href="/contact/">اتصل بنا</a>
      <a href="https://uaegoldprices.maelumatii.com/">ذهب الإمارات (AED)</a>
      <a href="https://www.maelumatii.com/saudi/">معلوماتي للذهب والعملات</a>
    </div>
    <p>الأسعار مرجعية للذهب الخام وليست نصيحة استثمارية؛ سعر المحل والفاتورة الضريبية الرسمية هما المعتمدان عند الشراء أو البيع.</p>
    <p>تُبنى هذه الصفحة آلياً من سعر الأونصة العالمي (Swissquote XAU/USD) وسعر ربط الريال الرسمي 3.75 المعلن من البنك المركزي السعودي (sama.gov.sa)، وتُحدَّث تلقائياً في المتصفح عند صدور بناء أحدث. وقت اقتباس السعر ووقت البناء مطبوعان على الصفحة نفسها، فمن يقرأ الرقم يعرف عمره.</p>
    <p data-nosnippet>وقت السعر لدى المصدر: <span dir="ltr">{quote_iso}</span> · وقت بناء الصفحة: <span dir="ltr">{build_iso}</span></p>
  </footer>
</main>
{CLIENT_JS}
</body>
</html>"""


# ── Policy pages ────────────────────────────────────────────────────────────────────────────────
POLICY_LINKS = [
    ("/about/", "عن الموقع"),
    ("/privacy/", "الخصوصية"),
    ("/terms/", "الشروط"),
    ("/contact/", "اتصل بنا"),
]


def policy_body(kind):
    if kind == "privacy":
        return """
  <section>
    <h2>لا نجمع بياناتك</h2>
    <p>لا يوجد على هذا الموقع حساب ولا تسجيل دخول ولا نموذج. لا نطلب اسماً ولا بريداً ولا رقم هاتف، ولا نخزّن أي بيانات شخصية عنك.</p>
  </section>
  <section>
    <h2>التحليلات (Google Analytics)</h2>
    <p>يستخدم الموقع Google Analytics لمعرفة الصفحات التي يفتحها الزائرون. التحليلات <strong>متوقفة افتراضياً</strong>: لا يُحمَّل أي شيء ولا تُرسل أي بيانات إلى Google قبل أن تختار «موافق» في شريط الموافقة.</p>
    <ul>
      <li>بعد الموافقة يُرسَل حدث عرض صفحة واحد عند فتح كل صفحة، والعنوان المُرسَل هو النطاق والمسار. وإذا وصلت إلى الصفحة عبر رابط يحمل معاملات حملة (<code>utm_source</code> و<code>utm_medium</code> و<code>utm_campaign</code>)، تُرسَل هذه المعاملات الثلاث كما وردت في الرابط، وتُحذف بقية حقول الاستعلام من العنوان. الفلتر يتحقق من صيغة هذه القيم فقط لا من معناها، فلا يعني ذلك أنها لا تستطيع أبداً أن تدل على شخص.</li>
      <li>يُحفظ اختيارك في ملف تعريف ارتباط واحد باسم <code>maelumatii-consent</code> على النطاق <code>.maelumatii.com</code>، فيسري على هذا الموقع وعلى بقية النطاقات الفرعية لشبكة maelumatii.com لمدة سنة، مع التخزين المحلي كبديل إذا كان المتصفح يمنع ملفات تعريف الارتباط.</li>
      <li>التحليلات للقياس فقط: تخزين الإعلانات وبيانات المستخدم لأغراض التخصيص يظل معطلاً فيها.</li>
      <li>للسحب: افتح رابط <strong>«إعدادات التحليلات»</strong> في تذييل الصفحة واختر «لا أوافق»، فيتوقف الوسم فوراً وتُحذف ملفات تعريف الارتباط الخاصة بالتحليلات.</li>
    </ul>
    <p>لمعرفة كيف تعالج Google هذه البيانات: <a href="https://policies.google.com/privacy" rel="noopener">سياسة خصوصية Google</a>.</p>
  </section>
  <section>
    <h2>الإعلانات وملفات تعريف الارتباط</h2>
    <p>يعرض الموقع إعلانات من Google AdSense. تستخدم جوجل وشركاؤها ملفات تعريف ارتباط لعرض إعلانات مبنية على زياراتك السابقة لهذا الموقع ولمواقع أخرى. يمكنك إيقاف الإعلانات المخصصة من إعدادات إعلانات جوجل على <span dir="ltr">adssettings.google.com</span>.</p>
  </section>
  <section>
    <h2>لا بيع ولا مدفوعات</h2>
    <p>لا نبيع ذهباً ولا أي منتج على هذا الموقع، ولا نستقبل مدفوعات ولا بيانات بطاقات.</p>
  </section>
  <section>
    <h2>الاستضافة</h2>
    <p>تُقدَّم الصفحات عبر Cloudflare، وقد تسجّل الشركة بيانات تقنية معتادة مثل عنوان IP ونوع المتصفح لتقديم الصفحة وحمايتها. لا نطّلع على سجل زوار فردي ولا نبنيه.</p>
  </section>
  <section>
    <h2>للتواصل</h2>
    <p>أي سؤال عن هذه السياسة: <a href="mailto:info@maelumatii.com">info@maelumatii.com</a>.</p>
  </section>
"""
    if kind == "terms":
        return """
  <section>
    <h2>ما هذا الموقع</h2>
    <p>صفحة مرجعية لسعر الذهب الخام بالريال السعودي للغرام لكل عيار. الأرقام محسوبة آلياً من سعر الأونصة العالمي ومحوّلة بسعر ربط الريال الرسمي، وليست عرضاً للبيع ولا طلباً للشراء ولا نصيحة استثمارية.</p>
  </section>
  <section>
    <h2>سعر المحل هو المرجع</h2>
    <p>الرقم هنا قيمة المعدن الخام وحدها. سعر المحل يضيف المصنعية والهامش، والفاتورة الرسمية هي المعتمدة في أي شراء أو بيع.</p>
  </section>
  <section>
    <h2>التحديث والتأخير</h2>
    <p>تُبنى الصفحة آلياً على فترات، ووقت البناء ووقت السعر مكتوبان فيها. قد يتأخر التحديث أو يتوقف، وقد تكون الأرقام أقدم من اللحظة التي تقرأ فيها.</p>
  </section>
  <section>
    <h2>لا ضمان</h2>
    <p>نبذل جهداً معقولاً في صحة الحساب، لكننا لا نضمن دقة الأرقام ولا استمرار الموقع. الاستخدام على مسؤوليتك، ولا نتحمل أي خسارة ناتجة عن الاعتماد على ما هنا.</p>
  </section>
  <section>
    <h2>الاستخدام</h2>
    <p>يمكنك قراءة الصفحات ومشاركة روابطها. لا يجوز إعادة نشرها آلياً بما يوحي بأنها من مصدر آخر، ولا استخدامها لادعاء أسعار رسمية.</p>
  </section>
  <section>
    <h2>للتواصل</h2>
    <p><a href="mailto:info@maelumatii.com">info@maelumatii.com</a></p>
  </section>
"""
    if kind == "about":
        return """
  <section>
    <h2>ما نعرضه</h2>
    <p>سعر الغرام بالريال السعودي لكل عيار، وسعر الأونصة، وقيمة الذهب في السبائك والقطع المستعملة، محسوبة من سعر السبوت العالمي في لحظة البناء.</p>
  </section>
  <section>
    <h2>المصادر</h2>
    <ul>
      <li>سعر الأونصة العالمي: Swissquote، رمز XAU/USD.</li>
      <li>سعر ربط الريال بالدولار 3.75: البنك المركزي السعودي (sama.gov.sa).</li>
      <li>لا يوجد في السعودية سعر تجزئة مقترح نستطيع التحقق منه، ولهذا لا نعرض سعر تجزئة ولا نستعير أسعار سوق آخر.</li>
    </ul>
  </section>
  <section>
    <h2>ما لا نفعله</h2>
    <p>لا نبيع ذهباً ولا نوسّط في بيعه، ولا نقدّم توصيات استثمارية أو توقعات أسعار.</p>
  </section>
  <section>
    <h2>من نحن</h2>
    <p>موقع مستقل ضمن معلوماتي (maelumatii.com)، يُبنى آلياً ويُحدَّث دون تدخل يدوي في الأرقام.</p>
  </section>
  <section>
    <h2>للتواصل</h2>
    <p><a href="mailto:info@maelumatii.com">info@maelumatii.com</a></p>
  </section>
"""
    if kind == "contact":
        return """
  <section>
    <h2>البريد الإلكتروني</h2>
    <p><a href="mailto:info@maelumatii.com">info@maelumatii.com</a></p>
  </section>
  <section>
    <h2>لا يوجد نموذج على الموقع</h2>
    <p>لا نستقبل رسائل عبر الموقع ولا نجمع بيانات من الزوار. راسلنا بالبريد فقط.</p>
  </section>
  <section>
    <h2>قبل أن تراسلنا</h2>
    <p>الأسعار هنا مرجعية للذهب الخام، وسعر المحل والفاتورة هما المعتمدان. لا نقدّم تقييماً لقطعة ولا نصائح شراء أو بيع.</p>
  </section>
"""
    raise SystemExit("unknown policy kind: " + kind)


POLICY_META = {
    "privacy": ("سياسة الخصوصية | ذهب السعودية",
                "ما يفعله هذا الموقع ببياناتك: لا حسابات ولا نماذج، وإعلانات Google AdSense تستخدم ملفات تعريف الارتباط، والتحليلات لا تعمل قبل موافقتك.",
                "سياسة الخصوصية"),
    "terms": ("شروط الاستخدام | ذهب السعودية",
              "شروط استخدام صفحة أسعار الذهب في السعودية: أرقام مرجعية للذهب الخام وليست عرضاً للبيع، وسعر المحل هو المرجع.",
              "شروط الاستخدام"),
    "about": ("عن الموقع | ذهب السعودية",
              "ما يعرضه موقع ذهب السعودية ومصادره: سعر السبوت العالمي من Swissquote وسعر ربط الريال 3.75، بلا سعر تجزئة سعودي غير موثّق.",
              "عن الموقع"),
    "contact": ("اتصل بنا | ذهب السعودية",
                "للتواصل مع موقع ذهب السعودية: info@maelumatii.com.",
                "اتصل بنا"),
}


def build_policy_page(kind):
    title, desc, h1 = POLICY_META[kind]
    lede = {
        "privacy": "باختصار: لا حسابات ولا نماذج، والإعلانات تستخدم ملفات تعريف الارتباط، والتحليلات لا تعمل قبل موافقتك.",
        "terms": "باختصار: أرقام مرجعية للذهب الخام، وسعر المحل والفاتورة هما المعتمدان.",
        "about": "باختصار: سعر خام محسوب آلياً من مصدر عالمي، بلا بيع ولا توصيات.",
        "contact": "باختصار: بريد واحد، ولا نموذج ولا جمع بيانات.",
    }[kind]
    crumbs = [("الرئيسية", "/"), (h1, "/%s/" % kind)]
    return render_page("/%s/" % kind, title, desc, h1, lede, crumbs, policy_body(kind), None)


# ── Build Pages ─────────────────────────────────────────────────────────────────────────────────
def build_home():
    chg_cls = "fl" if (closed or chg is None) else ("up" if chg >= 0 else "dn")
    chg_txt = (
        "بدون تغيير عن آخر إغلاق"
        if closed
        else "أول يوم في السجل اليومي"
        if chg is None
        else f'{"▲" if chg >= 0 else "▼"} {abs(chg):.2f}% لعيار 24 عن {prev_label}'
    )

    k_cards = "".join(
        f'<a class="k-card{" feat" if k == 21 else ""}" href="/{k}k/">'
        f'<div class="k-top"><span class="k-badge">عيار {k}</span><span class="k-pur">{KINFO[k]["purity"]}</span></div>'
        f'<div class="k-val">{n2(raw[k])} <small>ريال/غ</small></div>'
        + "</a>"
        for k in KARATS
    )

    k_rows = "".join(
        f'<tr{" class=\"hi\"" if k == 21 else ""}>'
        f'<td><a href="/{k}k/"><strong>عيار {k}</strong></a> <span class="muted">({KINFO[k]["purity"]})</span></td>'
        f'<td class="num">{n2(raw[k])}</td>'
        + f'<td class="num muted">${n2(raw_usd[k])}</td>'
        f'<td class="num">{n2(raw[k] * 10)}</td>'
        f'<td class="num">{n2(raw[k] * TOLA)}</td>'
        f"</tr>"
        for k in KARATS
    )

    hist_rows = "".join(
        f'<tr><td>{day_label(r["day"])}</td><td class="num">{n2(r["g24"])}</td>'
        f'<td class="num">{n2(r["g24"] * 21.0 / 24.0)}</td><td class="num">{n2(r["g24"] * 18.0 / 24.0)}</td></tr>'
        for r in history
    )

    faqs = [
        ("كم سعر غرام الذهب عيار 21 في السعودية اليوم بالريال؟", f"السعر المرجعي للذهب الخام عيار 21 اليوم هو {n2(raw[21])} ريال سعودي للغرام (${n2(raw_usd[21])})، وهو سعر المعدن الخام قبل المصنعية وضريبة القيمة المضافة 15%."),
        ("لماذا لا يُعرض عمود «سعر تجزئة مقترح» في ذهب السعودية؟", "لأنه لا يوجد في السعودية سعر تجزئة مقترح رسمي موحّد ومنشور يمكن التحقق منه آلياً؛ ولذلك نلتزم بعرض السعر المرجعي الصادق للذهب الخام من Swissquote × 3.75، ونوفّر لك حاسبة تفاعلية تضيف فيها مصنعية المحل وضريبة 15% بدقة."),
        ("كيف تُحسب ضريبة القيمة المضافة على الذهب في السعودية؟", "تُطبَّق ضريبة 15% على المشغولات الذهبية (قيمة الذهب + المصنعية)، بينما تخضع السبائك الاستثمارية بنقاء 99% فأكثر القابلة للتداول في سوق السبائك العالمية لنسبة صفر ضريبة (0%) وفق ضوابط هيئة الزكاة والضريبة والجمارك."),
        ("كم سعر الجنيه الذهب السعودي اليوم؟", f"قيمة الذهب الخام في الجنيه الذهب السعودي (8 غرام عيار 21) اليوم هي {n2(raw[21] * 8)} ريال سعودي قبل المصنعية أو علاوة الصك."),
        ("هل يختلف سعر الذهب بين الرياض وجدة والدمام؟", "السعر المرجعي للذهب الخام واحد في جميع مدن المملكة لأنه يعتمد على السعر العالمي وسعر ربط الريال 3.75؛ والاختلاف بين المحلات والمدن يكون في أجرة المصنعية وهامش التاجر."),
        ("كيف أحسب سعر بيع الذهب المستعمل في السعودية؟", "اضرب وزن الذهب الصافي (بعد استبعاد الفصوص) في سعر غرام عياره الخام اليوم، ثم خصم هامش التاجر الذي يتفاوت بين محل وآخر. استخدم حاسبة بيع الذهب المستعمل أعلاه قبل التفاوض."),
    ]

    prev_row = (
        f'<div class="side-row"><span>عيار 24 ({prev_label} ← اليوم)</span><b>{n2(prev24)} → {n2(raw[24])}</b></div>'
        if prev24 is not None
        else ""
    )

    body = f"""
  <section class="hero-card">
    <div>
      <span class="hero-kicker"><span class="live-dot"></span>عيار 21 — السعر المرجعي للغرام اليوم</span>
      <div class="big-price">
        <span class="big-num">{n2(raw[21])}</span>
        <span class="big-unit">ريال سعودي / غرام</span>
      </div>
      <div class="sub-pills">
        <span class="sub-pill">عيار 24 خام: <b>{n2(raw[24])} ريال</b></span>
        <span class="sub-pill">عيار 18 خام: <b>{n2(raw[18])} ريال</b></span>
        <span class="sub-pill">الجنيه الذهب (8غ 21): <b>{n2(raw[21] * 8)} ريال</b></span>
      </div>
    </div>
    <div class="hero-side">
      <div class="chg-pill {chg_cls}">{chg_txt}</div>
      <div class="side-row"><span>الأونصة بالريال</span><b>{n2(ounce_sar)} ريال</b></div>
      <div class="side-row"><span>الأونصة عالمياً (XAU/USD)</span><b>${n2(mid)}</b></div>
      <div class="side-row"><span>آخر بناء للصفحة</span><b>{build_label}</b></div>
      {prev_row}
    </div>
  </section>

  <p class="note tax-note" data-nosnippet><strong>الضريبة:</strong> الأسعار هنا قيمة المعدن الخام بلا ضريبة. السبائك الاستثمارية بنقاء 99% فأكثر وبصيغة قابلة للتداول في سوق السبائك العالمية معفاة بنسبة صفر. والمشغولات والعيارات الأقل من 99% عليها ضريبة قيمة مضافة عند الشراء من محل مسجل، 15% في السعودية على كامل سعر البيع. والذهب المستعمل تُحسب ضريبته على هامش ربح المحل لا على كامل قيمته.</p>

  <div class="k-grid">{k_cards}</div>

  <section class="card">
    <div class="sec-h"><h2>جدول أسعار الذهب في السعودية اليوم لكل العيارات</h2><span class="sec-tag">ريال / غرام</span></div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>العيار</th><th>خام مرجعي (ريال)</th><th>بالدولار ($)</th><th>10 غرام (ريال)</th><th>التولة (ريال)</th></tr></thead>
      <tbody>{k_rows}</tbody>
    </table></div>
    <p class="honest-bar" data-nosnippet><strong>شفافية المصدر:</strong> لا يوجد في السعودية سعر تجزئة مقترح رسمي نستطيع التحقق منه، فلا نعرض عموداً له ولا نستعير أسعار دبي. الأرقام أعلاه سعر الذهب الخام من السبوت العالمي بسعر ربط الريال 3.75، والضريبة تُحسب على فاتورة المحل لا على هذا الرقم، وتفصيلها في السطر أسفل الأسعار.</p>
  </section>

  {buy_calc_section(21)}
  {bullion_and_pound_section()}

  <div class="grid-2">
    <section class="card">
      <div class="sec-h"><h2>مخطط حركة سعر الذهب عيار 24 في السعودية</h2><span class="sec-tag">آخر {len(chart_series)} يوماً</span></div>
      {render_chart_svg(chart_series)}
      <div class="tbl-wrap" style="margin-top:14px"><table>
        <thead><tr><th>التاريخ</th><th>عيار 24</th><th>عيار 21</th><th>عيار 18</th></tr></thead>
        <tbody>{hist_rows}</tbody>
      </table></div>
    </section>

    <div>
      {used_gold_section()}
      {zakat_section()}
    </div>
  </div>

  <div class="grid-2">
    <section class="card">
      <div class="sec-h"><h2>لماذا يختلف سعر المحل عن السعر الخام هنا؟</h2></div>
      <ul class="steps">
        <li><b>1. السعر هنا قيمة الذهب الخام فقط</b>محسوب بدقة من الأونصة العالمية × 3.75 ÷ 31.1035، وهو مرجع شفاف للسوق وليس عرض محل.</li>
        <li><b>2. المصنعية تختلف بالتصميم والعلامة التجارية</b>يضيف التاجر أجرة الصياغة لكل غرام أو قطعة، وتتفاوت بوضوح بين السادة والمشغول الإيطالي واللازوردي.</li>
        <li><b>3. ضريبة القيمة المضافة 15% على المشغولات</b>تُحتسب الضريبة في الفاتورة الضريبية على قيمة المشغولات والمصنعية معاً، بينما تخضع السبائك الاستثمارية 99%+ القابلة للتداول لنسبة 0% وفق شروط ZATCA.</li>
      </ul>
    </section>

    <section class="card">
      <div class="sec-h"><h2>أسعار الذهب في مدن المملكة العربية السعودية</h2></div>
      <p style="margin:0 0 8px;font-size:14px;color:var(--muted)">السعر المرجعي للذهب الخام موحّد في كل مناطق المملكة لاعتماده على السعر العالمي وربط الريال الرسمي (3.75)، ويكون التفاوت بين المحلات في المصنعية والعروض الموسمية:</p>
      <ul class="cities">
        <li>الرياض</li><li>جدة</li><li>مكة المكرمة</li><li>المدينة المنورة</li><li>الدمام</li><li>الخبر</li>
        <li>الأحساء</li><li>الجبيل</li><li>الطائف</li><li>أبها</li><li>خميس مشيط</li><li>تبوك</li><li>بريدة</li><li>حائل</li><li>نجران</li><li>جيزان</li>
      </ul>
    </section>
  </div>

  {faq_section(faqs)}
    """

    return render_page(
        slug_path="/",
        title="سعر الذهب اليوم في السعودية بالريال (عيار 24 و22 و21 و18) | ذهب السعودية",
        desc="أسعار الذهب اليوم في السعودية بالريال والدولار: عيار 24 و22 و21 و18، سعر الجنيه الذهب والسبائك، وحاسبة تقدير فاتورة المشغولات بالمصنعية والضريبة، وبيع المستعمل والزكاة.",
        h1="سعر الذهب اليوم في السعودية بالريال",
        lede=f"سعر مرجعي مباشر للذهب الخام محسوب من الأونصة العالمية بسعر ربط الريال الرسمي 3.75. وقت السعر لدى المصدر: <b>{quote_label}</b>.",
        crumbs=[("الرئيسية", "/")],
        body=body,
        faq=faqs,
        is_home=True,
    )


def build_karat_page(k):
    info = KINFO[k]
    weights = [(w, f"{w} غرام") for w in (1, 2, 4, 5, 8, 10, 20, 50, 100)] + [
        (TOLA, "1 تولة (11.664 غ)"),
        (OZ, "1 أونصة (31.1035 غ)"),
    ]
    rows = "".join(
        f'<tr{" class=\"hi\"" if w in (8, 10) else ""}><td><strong>{lbl}</strong></td>'
        f'<td class="num">{n2(raw[k] * w)}</td>'
        + f'<td class="num muted">${n2(raw_usd[k] * w)}</td></tr>'
        for w, lbl in weights
    )
    vat_pill = ""
    vat_th = ""
    other_links = "".join(
        f'<a href="/{x}k/">سعر عيار {x}</a>' for x in KARATS if x != k
    )
    slug_path = f"/{k}k/"
    body = f"""
  <section class="hero-card">
    <div>
      <span class="hero-kicker"><span class="live-dot"></span>{info['badge']} · نقاء {info['purity']} · ختم {info['mark']}</span>
      <div class="big-price">
        <span class="big-num">{n2(raw[k])}</span>
        <span class="big-unit">ريال / غرام (خام)</span>
      </div>
      <div class="sub-pills">
        {vat_pill}
        <span class="sub-pill">بالدولار: <b>${n2(raw_usd[k])}</b></span>
        <span class="sub-pill">10 غرام: <b>{n2(raw[k] * 10)} ريال</b></span>
      </div>
    </div>
    <div class="hero-side">
      <div class="side-row"><span>سعر 8 غرام (وزن الجنيه)</span><b>{n2(raw[k] * 8)} ريال</b></div>
      <div class="side-row"><span>سعر التولة (11.664 غ)</span><b>{n2(raw[k] * TOLA)} ريال</b></div>
      <div class="side-row"><span>سعر الأونصة (31.1 غ)</span><b>{n2(raw[k] * OZ)} ريال</b></div>
      <div class="side-row"><span>آخر بناء للصفحة</span><b>{build_label}</b></div>
    </div>
  </section>

  <section class="card" style="margin-top:18px">
    <div class="sec-h"><h2>أسعار الذهب عيار {k} حسب الوزن في السعودية</h2><span class="sec-tag">ريال سعودي</span></div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>الوزن</th><th>خام مرجعي (ريال)</th>{vat_th}<th>بالدولار (USD)</th></tr></thead>
      <tbody>{rows}</tbody>
    </table></div>
    <p class="note" data-nosnippet>يُستخدم عيار {k} أساساً في: {info['use']}. الأسعار للمعدن الخام بدون مصنعية.</p>
  </section>

  {buy_calc_section(k)}

  <section class="card">
    <div class="sec-h"><h2>دليل شراء الذهب عيار {k} في السعودية</h2></div>
    <p style="margin:0 0 12px">{info['intro']}</p>
    <ul class="steps">{"".join(f'<li><b>نصيحة {i + 1}</b>{tip}</li>' for i, tip in enumerate(info['tips']))}</ul>
    <div class="link-pills">{other_links}<a href="/bars/">السبائك والجنيه الذهب</a><a href="/calculator/">حاسبات الشراء والبيع والزكاة</a></div>
  </section>

  {faq_section(info['faq'])}
    """

    return render_page(
        slug_path=slug_path,
        title=f"سعر الذهب عيار {k} اليوم في السعودية بالريال | ذهب السعودية",
        desc=f"سعر غرام الذهب عيار {k} اليوم في السعودية بالريال والدولار، مع جدول الأوزان من 1 إلى 100 غرام والتولة والأونصة، وحاسبة المصنعية وضريبة 15%.",
        h1=f"سعر الذهب عيار {k} اليوم في السعودية بالريال",
        lede=f"{info['badge']} · نقاء {info['purity']} · ختم {info['mark']}. وقت السعر لدى المصدر: <b>{quote_label}</b>.",
        crumbs=[("الرئيسية", "/"), (f"عيار {k}", slug_path)],
        body=body,
        faq=info["faq"],
    )


def build_bars_page():
    faqs = [
        ("هل تخضع سبائك الذهب عيار 24 لضريبة القيمة المضافة في السعودية؟", "السبائك الاستثمارية بنقاء 99% فأكثر القابلة للتداول في سوق السبائك العالمية تخضع لنسبة الصفر (0%) وفق ضوابط هيئة الزكاة والضريبة والجمارك، بخلاف المشغولات الذهبية التي تخضع لضريبة 15%."),
        ("كم سعر الجنيه الذهب السعودي عيار 21 اليوم؟", f"تبلغ قيمة الذهب الخام في الجنيه الذهب السعودي (8 غرام عيار 21) اليوم {n2(raw[21] * 8)} ريال، ونصف الجنيه {n2(raw[21] * 4)} ريال، وربع الجنيه {n2(raw[21] * 2)} ريال قبل المصنعية."),
        ("ما أفضل وزن سبيكة ذهب للادخار في السعودية؟", "تُعد سبائك 10 غرام، 20 غرام، الأونصة (31.1 غرام)، 50 غرام، و100 غرام الأكثر توازناً بين انخفاض علاوة المصنعية وسهولة إعادة البيع عند الحاجة للسيولة."),
    ]
    body = f"""
  <section class="hero-card">
    <div>
      <span class="hero-kicker"><span class="live-dot"></span>سبائك عيار 24 (نقاء 999.9) والجنيه الذهب</span>
      <div class="big-price">
        <span class="big-num">{n2(raw[24] * 100)}</span>
        <span class="big-unit">ريال / سبيكة 100 غرام عيار 24</span>
      </div>
      <div class="sub-pills">
        <span class="sub-pill">سبيكة 10 غ: <b>{n2(raw[24] * 10)} ريال</b></span>
        <span class="sub-pill">أونصة 31.1 غ: <b>{n2(ounce_sar)} ريال</b></span>
        <span class="sub-pill">سبيكة 1 كيلو: <b>{n2(raw[24] * 1000)} ريال</b></span>
      </div>
    </div>
    <div class="hero-side">
      <div class="side-row"><span>الجنيه الذهب (8 غ عيار 21)</span><b>{n2(raw[21] * 8)} ريال</b></div>
      <div class="side-row"><span>نصف الجنيه (4 غ عيار 21)</span><b>{n2(raw[21] * 4)} ريال</b></div>
      <div class="side-row"><span>غرام عيار 24 (خام)</span><b>{n2(raw[24])} ريال</b></div>
      <div class="side-row"><span>آخر بناء للصفحة</span><b>{build_label}</b></div>
    </div>
  </section>

  <div style="margin-top:18px">{bullion_and_pound_section()}</div>
  {buy_calc_section(24)}
  {faq_section(faqs)}
    """
    return render_page(
        slug_path="/bars/",
        title="أسعار سبائك الذهب والجنيه الذهب في السعودية اليوم (1 غرام إلى 1 كيلو) | ذهب السعودية",
        desc="أسعار سبائك الذهب عيار 24 في السعودية اليوم بالريال والدولار من 1 غرام حتى 1 كيلو، مع سعر الجنيه الذهب عيار 21 وضوابط الإعفاء الضريبي للسبائك الاستثمارية.",
        h1="أسعار سبائك الذهب والجنيه الذهب في السعودية اليوم",
        lede=f"قيم المعدن الخام لسبائك عيار 24 والجنيه الذهب السعودي بالريال والدولار. وقت السعر لدى المصدر: <b>{quote_label}</b>.",
        crumbs=[("الرئيسية", "/"), ("السبائك والجنيه الذهب", "/bars/")],
        body=body,
        faq=faqs,
    )


def build_calculator_page():
    faqs = [
        ("كيف تُحسب فاتورة شراء الذهب في السعودية؟", "تُجمع قيمة الذهب الخام (الوزن × سعر غرام العيار) مع إجمالي المصنعية، ثم تُضاف ضريبة القيمة المضافة 15% على المشغولات الذهبية (أو 0% للسبائك الاستثمارية 99%+ المؤهلة)."),
        ("كم نصاب زكاة الذهب بالريال السعودي اليوم؟", f"نصاب زكاة الذهب 85 غرام ذهب خالص عيار 24، ويعادل اليوم {n2(85 * raw[24])} ريال سعودي بناءً على السعر الخام المرجعي."),
    ]
    rows = "".join(
        f'<tr><td><strong>عيار {k}</strong></td><td class="num">{n2(raw[k])}</td>'
        + "</tr>"
        for k in KARATS
    )
    body = f"""
  {buy_calc_section(21)}
  <div class="grid-2">
    {used_gold_section()}
    {zakat_section()}
  </div>
  <section class="card">
    <div class="sec-h"><h2>الأسعار المرجعية المستخدمة في الحاسبات الآن</h2></div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>العيار</th><th>خام مرجعي (ريال/غ)</th></tr></thead>
      <tbody>{rows}</tbody>
    </table></div>
  </section>
  {faq_section(faqs)}
    """
    return render_page(
        slug_path="/calculator/",
        title="حاسبات الذهب في السعودية: الشراء والبيع والزكاة | ذهب السعودية",
        desc="احسب تقدير فاتورة مشغولات ذهبية بالمصنعية والضريبة، وسعر بيع الذهب المستعمل، ونصاب وزكاة الذهب بالريال، من سعر خام مرجعي واحد.",
        h1="حاسبات الذهب في السعودية: الشراء والبيع والزكاة",
        lede=f"ثلاث حاسبات تفاعلية مبنية على أحدث سعر خام مرجعي بالريال السعودي. وقت السعر لدى المصدر: <b>{quote_label}</b>.",
        crumbs=[("الرئيسية", "/"), ("الحاسبات والزكاة", "/calculator/")],
        body=body,
        faq=faqs,
    )


# ── Emit Static Site ────────────────────────────────────────────────────────────────────────────
out = pathlib.Path(OUT)
out.mkdir(parents=True, exist_ok=True)

pages = [
    ("index.html", "/", build_home()),
    ("bars/index.html", "/bars/", build_bars_page()),
    ("calculator/index.html", "/calculator/", build_calculator_page()),
    ("about/index.html", "/about/", build_policy_page("about")),
    ("privacy/index.html", "/privacy/", build_policy_page("privacy")),
    ("terms/index.html", "/terms/", build_policy_page("terms")),
    ("contact/index.html", "/contact/", build_policy_page("contact")),
]
for k in KARATS:
    pages.append((f"{k}k/index.html", f"/{k}k/", build_karat_page(k)))

sitemap_urls = []
total_bytes = 0
for rel_file, slug_path, content in pages:
    dest = out / rel_file
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(content, encoding="utf-8")
    total_bytes += len(content)
    sitemap_urls.append(ORIGIN + slug_path)

(out / "ads.txt").write_text(f"google.com, {PUB_ID}, DIRECT, f08c47fec0942fa0\n", encoding="utf-8")
(out / "robots.txt").write_text(
    f"User-agent: *\nAllow: /\nSitemap: {ORIGIN}/sitemap.xml\n" if PUBLIC else "User-agent: *\nDisallow: /\n",
    encoding="utf-8",
)
sitemap_xml = (
    '<?xml version="1.0" encoding="UTF-8"?>\n'
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + "\n".join(f"<url><loc>{u}</loc><lastmod>{today}</lastmod></url>" for u in sitemap_urls)
    + "\n</urlset>\n"
)
(out / "sitemap.xml").write_text(sitemap_xml, encoding="utf-8")
(out / ".build-stamp").write_text(build_stamp + "\n", encoding="utf-8")
(out / "_headers").write_text(
    "/*\n"
    "  X-Content-Type-Options: nosniff\n"
    "  Referrer-Policy: strict-origin-when-cross-origin\n"
    "  X-Frame-Options: SAMEORIGIN\n"
    "  Permissions-Policy: camera=(), microphone=(), geolocation=()\n"
    "  Strict-Transport-Security: max-age=15552000\n"
    "/*.html\n"
    "  Cache-Control: public, max-age=300, must-revalidate\n",
    encoding="utf-8",
)

print(
    "build %s | pages %d | spot %.2f usd | quote %s (%d min old) | 24K %.2f | 21K %.2f SAR/g | ounce %.2f | chg24 %s"
    % (
        build_stamp,
        len(pages),
        mid,
        quote_utc.isoformat(),
        int(age_min),
        raw[24],
        raw[21],
        ounce_sar,
        ("%.3f%%" % chg) if chg is not None else "n/a",
    )
)
print("wrote", len(pages), "pages,", total_bytes, "bytes total + sitemap.xml")
