# Gold card landing distribution — measured 29 Dec 2026 18:20Z
Source: channel @emaratijob card timestamps (t.me/s scrape, cards 8065-8078) + gold-site
telegram.yml run list (API) + state-commit times. Cron under test: the 12-fire pair installed
27 Dec 08:13Z ('55 1,5,9,13,17,21' and '25 2,6,10,14,18,22').
## Every card since the cron went in
slot UTC | card | posted UTC | +min | posted by
27 22:00 | 8067 | 22:24:27 | +24 | guard dispatch 52180766457 (22:24:09)
28 02:00 | 8068 | 02:51:37 | +51 | guard dispatch 52212501322 (02:51:10)
28 06:00 | 8069 | 06:27:17 | +27 | guard dispatch 52239445886 (06:26:59)
28 10:00 | 8070 | 09:58:49 | -1  | SCHEDULED run 52271095581 (09:58:32; 09:55 cron +3m32s)
28 14:00 | 8071 | 14:22:48 | +22 | guard dispatch 52314291217 (14:22:28)
28 18:00 | 8072 | 18:14:03 | +14 | guard dispatch 52355644133 (18:13:45)
28 22:00 | 8073 | 22:13:17 | +13 | guard dispatch 52396692250 (22:12:59, run then failed self-check)
29 02:00 | 8074 | 02:13:06 | +13 | guard dispatch 52431273319 (02:12:49)
29 06:00 | 8075 | 06:12:08 | +12 | guard dispatch 52462337019 (06:11:46)
29 10:00 | 8076 | 10:13:01 | +13 | guard dispatch 52498541360 (10:12:44)
29 14:00 | 8077 | 14:13:04 | +13 | SCHEDULED run 52538582132 (14:12:45; 13:55 cron +17m45s)
29 18:00 | 8078 | 18:11:29 | +11 | guard dispatch 52582758142 (18:11:07)
12 cards. 10 posted by the guard, 2 by a scheduled fire. Slots in scope since 27 Dec 08:13Z: 15.
Never posted: 27 Dec 10:00, 14:00, 18:00.
## Scheduled runs that landed (13) and their delay vs the cron they came from
27 16:44:14 (cron 13:55, +2h49m) no card
27 17:00:17 (no matching cron; +? ) no card
27 21:41:25 (cron 21:55, -13m) no card
27 22:29:36 (cron 22:25, +4m36s) no card (8078's slot was already posted)
28 01:49:36 (cron 01:55, -5m) no card
28 09:00:03 (cron 09:55, -55m) no card
28 09:58:32 (cron 09:55, +3m32s) POSTED 8070
28 20:27:20, 20:55:40 (crons 17:55 / 18:25, hours late) no card
29 04:03:58, 04:16:54 (crons 01:55 / 02:25, hours late) no card
29 14:12:45 (cron 13:55, +17m45s) POSTED 8077
29 15:14:57 (cron 14:25, +49m57s) no card
## What it means
Scheduled delivery here ranges from -55m to +2h49m with outright drops: of ~28 expected fires
since install, 13 landed and 2 of those produced a card. There is no finite window that sits
"outside" that spread; a grace at +40 or +50 would delay every card the poster misses by 30+
minutes and still not be safe. The guard at +10 is the mechanism that actually keeps the channel
populated (10 of 12 cards), so the backstop belongs in the workflow, not in the grace.
2026-12-29T18:22:57Z | slot 18:00Z | skip-posted | record held slot | card 8078 18:11:29Z +11m
2026-12-29T18:41:42Z | slot 18:00Z | pass recorded above | card 8078 18:11:29Z +11m | 18:25 fire landed? check next pass
2026-12-29T22:12:52Z | slot 22:00Z | dispatched #246 (52625036437) at +12m, no scheduled fire and no state row | card to be confirmed next pass
2026-12-29T22:24Z | slot 22:00Z | skip-posted at +25m | posted by dispatch #246 (52625036437)
2026-12-30T02:13:39Z | slot 02:00Z | dispatched at +14m | run #251 (52661024469)
2026-12-30T02:23Z | slot 02:00Z | skip-posted at +24m | card posted by dispatch #251 (52661024469)
2026-12-30T06:13:38Z | slot 06:00Z | dispatched at +14m
2026-12-30T06:22Z | slot 06:00Z | skip-posted at +23m | card 8081 at 06:14:18Z (+14m), posted by dispatch #252 (52692897743)
2026-12-30T10:11Z | slot 10:00Z | skip-posted at +12m | card 8082 at 09:50:27Z (-9m33s, posted by SCHEDULED run #255 created 09:50:02Z)
2026-12-30T14:11Z | slot 14:00Z | dispatched #257 (52767079185) at +11m | card 8083 at 14:11:34Z (+11m34s)
2026-12-30T18:11Z | slot 18:00Z | skip-posted at +13m | card 8084 at 17:49:38Z (-10m22s, posted by a scheduled fire before the slot)
2026-12-30T18:23Z | slot 18:00Z | skip-posted at +24m | record held: card 8084 at 17:49:38Z (scheduled run #259)
2026-12-30T18:41Z | slot 18:00Z | skip-posted at +42m | record held: card 8084 at 17:49:38Z
2026-12-30T22:13Z | slot 22:00Z | dispatched #262 (52850814692) at +14m | card 8085 at 22:14:04Z (+14m04s)
2026-12-30T22:24Z | slot 22:00Z | skip-posted at +25m | record held: card 8085 at 22:14:04Z (+14m04s)
2026-12-30T22:44Z | slot 22:00Z | skip-posted at +45m | record held: card 8085 at 22:14:04Z (+14m04s)
2026-12-31T01:52Z | slot 02:00Z | skip-grace at -8m (pass ran before the 10-min grace ended) | record empty
2026-12-31T02:10Z | slot 02:00Z | dispatched #267 (52884237462) at +11m | card 8086 at 02:10:54Z (+10m54s)
2026-12-31T02:12Z | slot 02:00Z | skip-posted at +12m | record held: card 8086 at 02:10:54Z (+10m54s)
2026-12-31T02:23Z | slot 02:00Z | skip-posted at +24m (:21 fire, delivered +2m37s late) | record held: card 8086 at 02:10:54Z
2026-12-31T02:44Z | slot 02:00Z | skip-posted at +45m (:41 fire, delivered +2m40s late) | record held: card 8086 at 02:10:54Z
2026-12-31T06:11Z | slot 06:00Z | dispatched #268 (52913937869) at +12m | card 8087 at 06:12:00Z (+12m00s, label «سعر مرجعي حديث» live, price stamp 06:12Z)
2026-12-31T06:23Z | slot 06:00Z | skip-posted at +24m | record held: card 8087 at 06:12:00Z
2026-12-31T06:44Z | slot 06:00Z | skip-posted at +45m (:41 fire) | record held: card 8087 at 06:12:00Z
2026-12-31T10:11Z | slot 10:00Z | skip-posted at +11m | record held: card 8088 at 09:49:25Z, posted 10m35s BEFORE the slot
2026-12-31T10:22Z | slot 10:00Z | skip-posted at +22m (:21 fire) | record held: card 8088 at 09:49:25Z
2026-12-31T10:41Z | slot 10:00Z | slot=2026-12-31:10:00 action=skip-posted minsAfterSlot=43
2026-12-31T14:14Z | slot 14:00Z | dispatched #273 (52979768761) at +14m | awaiting card
2026-12-31T14:15Z | slot 14:00Z | skip-busy (run #273 in flight) | record: no card yet
2026-12-31T14:24Z | slot 14:00Z | skip-posted at +24m | card 8089 at 14:15:02Z (+15m02s after slot, posted by run #273)
2026-12-31T14:41Z | slot 14:00Z | skip-posted at +41m | record held: card 8089 at 14:15:02Z
2026-12-31T18:12Z | slot 18:00Z | skip-posted at +12m | card 8090 at 17:58:27Z, posted 1m33s BEFORE the slot
2026-12-31T18:21Z | slot 18:00Z | skip-posted at +21m | record held: card 8090 at 17:58:27Z
2026-12-31T18:41Z | slot 18:00Z | skip-posted at +41m | record held: card 8090 at 17:58:27Z
2026-12-31T22:13Z | slot 2026-12-31T22:00Z (labelled 2027-01-01:22:00) | dispatched #278 (53046758119) at +14m | awaiting card
2026-12-31T22:23Z | slot 2026-12-31T22:00Z | skip-posted at +23m | record held: card 8091 at 22:13:56Z (+13m56s, posted by run #278)
2027-01-01T00:41Z | slot 2026-12-31T22:00Z | skip-posted at +41m | record held: card 8091 at 22:13:56Z
2027-01-01T02:11Z | slot 2027-01-01T02:00Z | dispatched at +13m | card pending
2027-01-01T02:23Z | slot 2027-01-01T02:00Z | skip-posted at +23m | record held: card 8092 at 02:12:59Z (+12m59s, run #283)
2027-01-01T02:41Z | slot 2027-01-01T02:00Z | skip-posted at +41m | record held: card 8092 at 02:12:59Z
2027-01-01T06:12:52Z | slot=2027-01-01T06:00Z | action=dispatched | posted-today record: did not hold the slot (stateRead ok, dispatch 204) | run #284 53099024243 | minsAfterSlot=13
2027-01-01T06:15:56Z | landing: card 8093 at 2027-01-01T06:12:57Z | minsAfterSlot=12.95 | label: سعر مرجعي سابق (quote 2026-12-31T22:00:00Z)
2027-01-01T06:24:38Z | slot=2027-01-01T06:00Z | action=skip-posted at +25m | posted-today record held the slot: card 8093 at 06:12:57Z (+12.95m)
2027-01-01T06:44:42Z | slot=2027-01-01T06:00Z | action=skip-posted at +45m | posted-today record held the slot: card 8093 at 06:12:57Z
2027-01-01T10:11Z | slot 2027-01-01:10:00 | action=skip-posted | posted-today record held the slot | minsAfterSlot=12
2027-01-01T10:21Z | slot 2027-01-01:10:00 | action=skip-posted | posted-today record held the slot (card at 10:12Z) | minsAfterSlot=12
2027-01-01T10:41Z | slot 2027-01-01:10:00 | action=skip-posted | posted-today record held the slot (card 10:12Z) | minsAfterSlot=41
| 2027-01-01T14:14:55Z | 2027-01-01:14:00 | dispatched | no | run #289 |
| 2027-01-01 16:41Z | 2027-01-01:14:00Z | skip-posted | yes (state held the slot) | card 8095, 14:15:09Z, +15m |
| 2027-01-01 16:48Z | 2027-01-01:14:00Z | skip-posted | yes (state held the slot) | card 8095, 14:15:09Z, +15m |
| 2027-01-01T18:11:51Z | 2027-01-01:18:00 | skip-posted | yes | - | - |
| 2027-01-01T18:23:47Z | 2027-01-01:18:00 | skip-posted | yes | - | - |
| 2027-01-01T18:44:46Z | 2027-01-01:18:00 | skip-posted | yes | - | - |
## 2027-01-02 (UTC) — slot 22:00, pass 22:14:37Z
- pass 22:14:37Z | slot due 2027-01-02 22:00Z | action=dispatched | minsAfterSlot=15 | posted-today record: no card for the 22:00Z slot at pass time
- run: Telegram post workflow_dispatch id 53207797525, created 2027-01-01T22:14:42Z (in_progress at 22:15Z)
- landing: card posted, state commit 1ac90fb at 2027-01-01T22:14:57Z, run completed 22:15:01Z success, minsAfterSlot ≈ 15 (slot 22:00Z). Next pass 22:24:38Z recorded skip-posted.
- pass 22:41:xxZ (run 22:42Z) | slot 2027-01-02:22:00 | action=skip-posted | posted-today held the slot | minsAfterSlot=43
- pass 02:13:xxZ | slot 2027-01-02:02:00Z | action=dispatched | minsAfterSlot=14 | posted-today record: no card for the 02:00Z slot at pass time
- landing: run 53234340695 completed success, state commit 572e6d5 at 2027-01-02T02:14:13Z (minsAfterSlot ≈ 14). Next pass 02:21Z: action=skip-closed-day.
- pass 02:41:xxZ | slot 2027-01-02:02:00Z | action=skip-closed-day | card already posted at 02:14:13Z | minsAfterSlot=41 (no new card, closed day)
- pass 06:11:03Z | slot 2027-01-02:06:00Z | action=dispatched | minsAfterSlot=11 | run #300 (53258439807)
- landing: run #300 completed success, state commit 9b1e0f6 at 2027-01-02T06:11:09Z (minsAfterSlot ≈ 11). Next pass 06:13:xxZ: action=skip-closed-day (weekend).
- pass 06:21:xxZ | slot 2027-01-02:06:00Z | action=skip-closed-day | card posted 06:11:09Z | minsAfterSlot=21 (no new card, weekend)
| 2027-01-02T06:42Z | 2027-01-02:06:00 | skip-closed-day | yes (card 06:11:09Z) | 11m |
| 2027-01-02T10:13Z | 2027-01-02:10:00 | skip-closed-day (weekend; card posted 10:12Z by guard dispatch #304) | yes | 12m |
| 2027-01-02T10:21Z | 2027-01-02:10:00 | skip-closed-day (weekend; card posted 10:12Z #304) | yes | 12m |
| 2027-01-02T10:41Z | 2027-01-02:10:00 | skip-closed-day (weekend; card posted 10:12Z #304) | yes | 12m |
| 2027-01-02T14:11Z | 2027-01-02:14:00 | skip-closed-day (weekend; card posted 14:00:08Z by growth run #241? no - gold card is telegram.yml; see note) | yes | - |
| 2027-01-02T14:12Z | 2027-01-02:14:00 | correction to the line above: action was dispatched, not skip-closed-day | yes | 13m |
| 2027-01-02T14:21Z | 2027-01-02:14:00 | skip-closed-day (weekend; card posted 14:12Z by dispatch #306) | yes | 13m |
| 2027-01-02T14:41Z | 2027-01-02:14:00 | skip-closed-day (weekend; card posted 14:12Z #306) | yes | 13m |
- 2027-01-02T18:11Z | slot 18:00Z | action=dispatched, minsAfterSlot=12 | posted-today record: closed day, 8097 from 01 Jan 22:14Z holds it | run #311 created 18:11:44Z success | no card landed (closed day, decline by design)
- 2027-01-02T18:25Z | slot 18:00Z | action=skip-closed-day, minsAfterSlot=26 | posted-today record: closed day, 8097 holds it | run #311 (18:11Z) declined by design | no card (closed day)
- 2027-01-02T18:42Z | slot 18:00Z | action=skip-closed-day, minsAfterSlot=43 | posted-today record: closed day, 8097 holds it | no card (closed day)
