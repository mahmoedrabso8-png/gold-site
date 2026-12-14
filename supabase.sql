-- شغّل الملف ده مرة واحدة في Supabase → SQL Editor

-- 1) منع أي حد من تعديل أو مسح الأسعار من المتصفح
revoke update, delete, truncate on table public.gold_prices from anon, authenticated;

-- 2) رفض أي سعر غير منطقي (حماية من البيانات المزيفة)
alter table public.gold_prices
  add constraint gold_prices_sane check (price_24k between 100 and 3000) not valid;

-- 3) فهرس لتسريع الرسم البياني والأرشيف
create index if not exists gold_prices_fetched_at_idx on public.gold_prices (fetched_at desc);

-- 4) ملخص يومي جاهز للأرشيف (افتتاح / إغلاق / أعلى / أدنى) بتوقيت دبي
create or replace view public.gold_daily
with (security_invoker = true) as
-- NOT read by build.mjs since 14 Dec 2026: the build now does this grouping itself from the raw rows
-- (see loadDaily), so the pages do not depend on a schema change being applied to the project. Kept
-- here, corrected, so any other reader of the view gets the same numbers.
-- Bucket by the QUOTE's own time, not by our fetch time. A stale quote re-stamped with a fresh
-- fetched_at used to land in the wrong day: on 14 Dec a 13 Dec quote (sourceAt 2026-12-13T23:22:36Z)
-- was written at 20:30Z and 20:54Z, which put a 440.6073 high inside the 15 Dec row whose own open
-- was 432.8422, and left 13 Dec reading flat all day at 440.3292. The second condition drops any row
-- whose quote was already stale when we stored it, so the existing bad rows stop counting now.
select
  (coalesce((raw_json->>'sourceAt')::timestamptz, fetched_at) at time zone 'Asia/Dubai')::date as day,
  (array_agg(price_24k order by coalesce((raw_json->>'sourceAt')::timestamptz, fetched_at) asc))[1]  as open_24k,
  (array_agg(price_24k order by coalesce((raw_json->>'sourceAt')::timestamptz, fetched_at) desc))[1] as close_24k,
  max(price_24k) as high_24k,
  min(price_24k) as low_24k,
  count(*)       as n
from public.gold_prices
where price_24k between 100 and 3000
  and coalesce((raw_json->>'sourceAt')::timestamptz, fetched_at) >= fetched_at - interval '10 minutes'
group by 1;

grant select on public.gold_daily to anon;
