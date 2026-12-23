#!/bin/sh
# Generate every golden demo and record the oracle's per-tic hashes (one process per run).
set -e
cd "$(dirname "$0")"; mkdir -p demos hashes-zeroed
W=../oracle/wad
grep -v '^#' runs.txt | while read id map skill tics seed style flags; do
  python3 mkdemo.py demos/$id.lmp $map $skill $tics $seed $style $flags
  cp demos/$id.lmp $W/$id.lmp
  (cd $W && HOME=/tmp/r2home DOOMWADDIR=. ORACLE_OUT=../../golden/hashes-zeroed/$id.txt ../build/oracle-zeroed -config oracle.cfg -playdemo $id >/dev/null 2>&1)
  rm $W/$id.lmp
  echo "$id $(tail -1 hashes-zeroed/$id.txt) $(sha256sum demos/$id.lmp | cut -c1-16)"
done
