# state/ — the keeper's committed record

Append-only. Nothing is deleted or rewritten. The copy in `/home/sandbox/.state` is a cache; this
directory is what a reader should trust, because the sandbox is restored from a snapshot and loses
writes since it.

## How to read a row

Every row in a `.jsonl` file carries:

- `id` — unique within its file. Stable; a row keeps its id forever.
- `source` — where the row came from:
  - `measured` — written by the recorder at the time it describes.
  - `backfilled` — reconstructed afterwards from a report or a run list, not observed at the time.
  - `test` — a recorder or schema test. **Not a measurement.**
  - `correction` — a row that supersedes an earlier one. Carries `supersedes`.
  - `note` — an annotation that is not an observation of its own.
- `supersedes` — on a correction only: the `id` of the row it replaces.

**Counting rule: drop every row whose `id` appears in another row's `supersedes`, then count.** A
reader that takes the last row per key gets the correction; a reader that counts rows gets both; both
are confidently wrong. One field, and a reader that does not know about it behaves exactly as before.

The `note` field is prose for a human and is never a field to parse.

## Migration, 2 Jan 2027

`slot-pass-timing.jsonl` was created today and its first seven rows were written before this header
existed. They were re-labelled once, with `id` and `source` added and nothing else changed: no row was
removed, reordered or edited, and row 6 (`supersedes: t-0005`) names the test row it corrects. The
pre-migration version is in git at commit 71c5f48 if you want to diff the two.
