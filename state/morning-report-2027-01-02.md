# Staged for the 2 Jan morning report (quiet window, written 02:40Z)
## World index and corpus (daily check, 02:40Z)
- Corpus: 5,314 jobs, for 2027-01-02.
- 2026-12-31: first_seen 144, new16 1, max_batch 42.
- 2027-01-01: first_seen 26, new16 0, max_batch 12.
- world-index: last run 2027-01-01T08:52:56Z (#45, schedule, success), 17.8h before the pass. The 2027-01-02T01:41Z slot had passed with no run since, so the guard dispatched #46 (53237115614). Reason given: "daily slot passed with no successful run since".
- No PHASE workable-time line in this run's log, so there is no read/median/p95 to report.
- Growth is not flat: first_seen 144 then 26, so no "flat" lead.
## Jobs site freshness (guard passes, quiet window)
- Scheduled fires for refresh.yml on 1 Jan: 00:35 success, 08:19 failure, 17:24 success, 23:37 success. The 23:37 one is the first after a 6h13m gap and landed ~2h20m after its :17 slot. So the scheduler is erratic, not stopped.
- With the scheduler unreliable, the guard carried freshness: jobs dispatched #513 (21:07Z, 1.08h), #514 (22:38Z, 1.36h), #516 (01:09Z, 1.39h), #517 (02:39Z, 1.38h). Every one delivered: stamps moved 20:03 -> 21:16 -> 22:45 -> 23:45 -> 01:16 (and #517 in flight at 02:40).
- Pattern for the band decision: with the concurrency group free, the guard acts in the early window at 1.0-1.4h, not at 1.5h. Four of four dispatches were early-window, none threshold-crossing.
- Mobiles: #418 (20:07Z, 6.9h) and #420 (02:39Z, 6.4h), both the safety net under the dropped 3-hourly cron; both delivered.
- Gold card: slot 2027-01-02:22:00Z dispatched at +15m, landed 22:14:57Z; slot 02:00Z dispatched at +14m, landed 02:14:13Z, then skip-closed-day.
## Owed to Main in the morning message
1. The cron finding: erratic, not dead (4 scheduled fires in 24h against 24 configured, one of them 2h20m late).
2. The band evidence: early window fires at 1.0-1.4h when the group is free; threshold path still untested.
3. The 24-hour added-vs-cleared volume pair for the translation queue (queue emptied at batch 88; 184 lines now, 1 untranslated).
4. The three digitless lines that stay, and the four-entry source-debris list.
## KSA deals producer (04:43Z)
- The gold guard dispatched KSA deals daily producer #32 (53249781840): "no card queued for 2027-01-02 and it is past 06:00 Riyadh". That is the backstop path working - the on-slot wake did not queue a card for today, the guard did. Run was in_progress at 04:43Z; I will confirm the card when it completes.
