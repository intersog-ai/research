#!/bin/sh
# Builds dist/: the 1993 simulation as a fresh-per-round bundle, the three.js client, level data and sounds.
cd "$(dirname "$0")"; mkdir -p dist; ES=${ES:-../../ts/node_modules/.bin/esbuild}
$ES src/core.ts --bundle --minify --format=iife --global-name=R2 --define:process.env.HDBG=undefined --define:process.env.PDBG=undefined --outfile=/tmp/core3.js --log-level=warning || exit 1
{ echo '// GPL v2. Source: core.ts, ai/, ts/ in the r2-ai-mobs repository.'; echo 'window.makeCore=function(){'; cat /tmp/core3.js; echo 'return R2;};'; } > dist/core.js
NODE_PATH=${THREE_DIR:-../../ts/node_modules} $ES src/main.js --bundle --minify --format=iife --outfile=dist/app.js --log-level=warning || exit 1
cp index.html log.html dist/; mkdir -p dist/assets; cp assets/home.webp assets/LICENSE-FREEDOOM.txt dist/assets/; python3 pack.py
