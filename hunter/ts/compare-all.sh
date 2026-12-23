#!/bin/sh
# One process per golden run (the core keeps global state, as the C does).
cd "$(dirname "$0")/ts"
for id in $(grep -v '^#' ../golden/runs.txt | cut -d' ' -f1); do npx tsx src/compare.ts $id | head -1; done
