# Saudi gold pages: content changed completely, so the December crawl dates are stale index records
Question (Main, 2 Jan 10:07): did the Saudi gold pages change since their last crawl?
Answer: yes, completely. They no longer exist.
## Live state, measured 2 Jan 08:08Z
- https://www.maelumatii.com/saudi/gold-21k/ -> HTTP 404 (body: "الصفحة غير موجودة ... This page is gone. The site now covers gold prices in the UAE only.")
- same for /saudi/gold-22k/ and /saudi/gold-24k/
- https://www.maelumatii.com/saudi/ -> 404
- https://www.maelumatii.com/gold-21k/ -> 200, serves UAE AED (382.75 AED/g for 21k at read time)
- https://saudigoldprices.maelumatii.com/ -> 301 https://www.maelumatii.com/
- Control that redirects still work generally: /silver-saudi/ -> 301 /silver/, /dollar-saudi/ -> 301 tools.maelumatii.com/convert/sar-to-usd/
## When it changed (gold-site main)
- 2da0cb9 2026-12-27 14:49 +0200 "Workflows: one site check, Saudi redirects to the home page, one-off file job"
- b1abdb1 2026-12-29 09:55 +0200 "redirects: the retired /saudi/gold-2xk/ price pages go to their root equivalents"
- d642c33 2026-12-30 09:01 +0200 "fix(edge,redirects): ... drop mismatched saudi->UAE karat redirects" -> live behaviour is now 404
So the pages were live with Saudi prices on the crawl dates (15, 24, 25 Dec) and were retired 27-30 Dec.
## What this rules out
- Not a crawl-frequency defect: there is no page to recrawl.
- The www sitemap (148 URLs, live) has zero saudi entries, so nothing is feeding Google these URLs.
- The live home page carries no internal link to /saudi/.
- No indexing request filed and none needed.
## What it means for search
GSC still reports the three URLs as "Page is indexed" on their December crawl. Those are stale records of removed pages: a searcher who clicks one today lands on the site's 404 page, and the snippet may still show December Saudi prices until Google recrawls. Nothing to fix in the site; the recrawl is Google's.
