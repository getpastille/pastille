# Benchmarks

How Pastille compares with the free clipboard managers for macOS, measured on one machine with the
same 1,000 copies. **Pastille's own author wrote and ran this benchmark**: read it with that in mind,
run it yourself, and open an issue if a competitor deserves a better setting.

## What is measured

| Metric | How |
|---|---|
| Startup | `timing.swift startup`: from launch to the app's menu bar item existing (through accessibility: macOS 26 draws menu bar items itself), 10 runs |
| Palette opening | `timing.swift palette`: from the shortcut to a window of the app on screen, 20 runs |
| Memory | physical footprint (`footprint`, as Activity Monitor counts it), all of the app's processes, idle after 30 s, then after the palette was opened 20 times |
| CPU at rest | CPU seconds used over 60 s, idle |
| Disk | the app's data folder, with the 1,000 copies |
| Network | open connections while idle (`lsof -i`) |
| Privacy | `privacy.sh`: is a copy found in clear in the data folder; is a copy marked concealed (as password managers mark theirs) kept |

Times are reported as median (p50) and p95, never as a mean: what people live with is the tail.

## The rules

- **Same copies, same path.** `corpus.mjs` writes copies from a fixed seed (text of every length,
  links, code, e-mails, colours, JSON, and one 800×600 image every 100 copies); no personal data. The
  run published here used its first 1,000. `copier.swift` puts them on the real pasteboard, with every
  app running: each app captures them as it would capture a person's copies. Maccy, Clipy and CopyQ
  then held 1,001, 1,001 and 997 copies (CopyQ missed four while its default timer tolerance was on).
- **Each app in its best documented setting.** History limits raised where the default is lower
  (Maccy 200 → `historySize` 10,000; Clipy 30 → `kCPYPrefMaxHistorySizeKey` 10,000; CopyQ 200 →
  `config maxitems 10000`). CopyQ checks the clipboard every 500 ms with a 5 s timer tolerance and missed
  one copy in five at 0.6 s apart: it ran with `COPYQ_CLIPBOARD_MONITOR_TOLERANCE_MS=0` while copies
  were made. CopyQ's official build ships with a broken signature on macOS (Homebrew disabled its cask):
  it was re-signed ad hoc locally. Everything else at its default. CopyQ gets a global shortcut (⌃⌥V) to show
  its history, since it has none by default.
- **One app at a time** for timings, memory and CPU: the others quit.
- **Everything published**: the scripts here, the raw `results.tsv` and `privacy.tsv`.

## Limits

- One machine (below). Your Mac will differ in absolute numbers, less in the order.
- "Window on screen" is when macOS shows the window, not when every pixel is drawn.
- Search speed is not measured yet: timing it through accessibility proved unreliable (CopyQ does not
  expose its filtered list to accessibility at all).
- Startup could not be timed for Clipy and CopyQ (their menu bar item is not exposed the same way),
  nor the palette for Clipy (it shows a window at launch that the run did not close; `measure.sh` now
  presses Escape first). These are marked "not measured", never estimated.
- Two figures were taken again right after the run, and the raw files say so: Pastille's palette
  (it too shows its palette at launch, so the first 20 runs found it already open) and CopyQ's disk
  (the first run read the wrong folder, `~/.config/copyq`, instead of `~/Library/Application Support/copyq`).
- Raycast is free but is a launcher that does far more than a clipboard history, and the paid apps
  (Paste, Pastebot, Alfred's Powerpack) are left out: the comparison is between free clipboard managers.

## Run it

```bash
node benchmarks/corpus.mjs > benchmarks/out/corpus.jsonl
swiftc -O -o benchmarks/out/copier benchmarks/copier.swift
# quit every other clipboard manager, start the ones measured, then (about 15 minutes, keep the Mac awake):
head -1000 benchmarks/out/corpus.jsonl > benchmarks/out/corpus-1000.jsonl
caffeinate -dimsu benchmarks/out/copier benchmarks/out/corpus-1000.jsonl 0.6
benchmarks/privacy.sh
benchmarks/measure.sh
```

Your terminal needs the Accessibility permission (the scripts press the apps' shortcuts). While the
copier runs, do not copy anything yourself.

## Results — 30 November 2026

MacBook Air M1, 16 GB, macOS 26.5, on mains power. Pastille 0.6.1, Maccy 2.8.0, Clipy 1.4.2, CopyQ 17.0.0.
Raw data: [`results/`](results/).

| | Pastille | Maccy | Clipy | CopyQ |
|---|---|---|---|---|
| Startup, p50 / p95 | 328 / 367 ms | 655 / 696 ms | not measured | not measured |
| Palette opening, p50 / p95 | 117 / 123 ms | 81 / 89 ms | not measured | 155 / 166 ms |
| Memory at rest | 35 MB | 48 MB | 23 MB | 65 MB |
| Memory after 20 openings | 33 MB | 99 MB | not measured | 85 MB |
| CPU at rest | 0.03 % | 0.03 % | 0.02 % | 0.03 % |
| Disk, 1,000 copies | 2.4 MB | 6.0 MB | 8.1 MB | 3.3 MB |
| App size | 5.6 MB | 11 MB | 37 MB | 92 MB |
| Network connections at rest | 0 | 0 | 0 | 0 |
| A copy found in clear in the data folder | no | yes | yes | yes |
| A copy marked concealed found in clear | no¹ | no | yes | yes |

¹ Pastille's history is encrypted, so this check cannot see inside it; Pastille does not keep concealed
copies by design (see the README, *Private by design*).

Maccy opens its window fastest; Clipy uses the least memory at rest; Pastille starts fastest, takes the
least disk and is the only one of the four whose history is not readable on disk.
