#!/bin/sh
# Builds dist/: every round runs in a fresh copy of the core, because the 1993 design keeps its state in globals.
cd "$(dirname "$0")"; mkdir -p dist
../../ts/node_modules/.bin/esbuild core.ts --bundle --format=iife --global-name=R2 --define:process.env.HDBG=undefined --define:process.env.PDBG=undefined --outfile=/tmp/core.iife.js --log-level=warning
{ echo '// Built by build.sh from core.ts, ../../ai and ../../ts (GPL v2).'; echo 'window.makeCore = function () {'; cat /tmp/core.iife.js; echo 'return R2; };'; } > dist/core.js
cp index.html dist/; cp ../dist/wad.js dist/wad.js
