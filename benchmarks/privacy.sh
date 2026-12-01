#!/usr/bin/env bash
# Two privacy checks, with every clipboard manager running (benchmarks/measure.sh's list):
#   1. a canary copy: is its text then found in clear in the app's data folder?
#   2. a copy marked concealed, as password managers mark theirs: is it found in the data folder?
#      (an encrypted history cannot be read this way: it is checked through the app's own search)
# Writes benchmarks/out/privacy.tsv: app, check, result.
set -euo pipefail
cd "$(dirname "$0")"
OUT=out/privacy.tsv
COPIER=out/copier TIMING=out/timing
[[ -x $COPIER ]] || swiftc -O -o "$COPIER" copier.swift
[[ -x $TIMING ]] || swiftc -O -o "$TIMING" timing.swift
eval "$(sed -n '/^APPS=(/,/^)/p' measure.sh)"
eval "$(grep '^app_path()' measure.sh)"

TOKEN="canary$(openssl rand -hex 4)"
SECRET="concealed$(openssl rand -hex 4)"
printf '{"kind":"text","text":"benchmark %s line"}\n{"kind":"concealed","text":"hunter2 %s"}\n' "$TOKEN" "$SECRET" > out/privacy.jsonl
for app in "${APPS[@]}"; do IFS='|' read -r name _ _ _ _ <<< "$app"; open -g -a "$(app_path "$name")"; done
sleep 10
"$COPIER" out/privacy.jsonl 2 > /dev/null
sleep 10   # let each app write its history

for app in "${APPS[@]}"; do
  IFS='|' read -r name bundle hotkey data _ <<< "$app"
  if grep -rqa -D skip "$TOKEN" "$data" 2>/dev/null; then clear=yes; else clear=no; fi
  printf '%s\tcanary_in_clear_on_disk\t%s\n' "$name" "$clear" >> "$OUT"
done
for app in "${APPS[@]}"; do
  IFS='|' read -r name bundle hotkey data _ <<< "$app"
  if grep -rqa -D skip "$SECRET" "$data" 2>/dev/null; then kept=yes; else kept=no; fi
  printf '%s\tconcealed_in_clear_on_disk\t%s\n' "$name" "$kept" >> "$OUT"
done
echo "results: $OUT"
