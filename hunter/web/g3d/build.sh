#!/bin/sh
# Builds dist/: the 1993 simulation as a fresh-per-round bundle, the three.js client, level data and sounds.
cd "$(dirname "$0")"; mkdir -p dist; ES=${ES:-../../ts/node_modules/.bin/esbuild}
$ES src/core.ts --bundle --minify --format=iife --global-name=R2 --inject:./src/fixmath.js --define:Math.sin=fmSin --define:Math.cos=fmCos --define:Math.atan2=fmAtan2 --define:Math.hypot=fmHypot --define:Math.exp=fmExp --define:process.env.HDBG=undefined --define:process.env.PDBG=undefined --outfile=/tmp/core3.js --log-level=warning || exit 1
{ echo '// GPL v2. Source: core.ts, ai/, ts/ in the r2-ai-mobs repository.'; echo 'window.makeCore=function(){'; cat /tmp/core3.js; echo 'return R2;};'; } > dist/core.js
NODE_PATH=${THREE_DIR:-../../ts/node_modules} $ES src/main.js --bundle --minify --format=iife --define:DEV=${DEV:-false} --outfile=dist/app.js --log-level=warning || exit 1
cp index.html log.html dist/; mkdir -p dist/assets; cp assets/home.webp assets/LICENSE-FREEDOOM.txt dist/assets/; python3 pack.py

# the server's replay: the same core.js, byte for byte, and only the level data
mkdir -p dist/replay-data ../../functions; python3 replay_data.py; $ES src/replay_fn.js --bundle --minify --format=esm --define:RELEASE="\"${RELEASE:-dev}\"" --outfile=/tmp/replay_fn.js --log-level=warning || exit 1
{ echo 'const window = {};'; cat dist/core.js /tmp/replay_fn.js; } > ../../functions/replay.js
