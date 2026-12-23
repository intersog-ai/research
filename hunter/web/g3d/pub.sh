#!/bin/sh
# Hosted copy: build, then OUTDIR/live and OUTDIR/deploy, ready for the bucket. The HUNT_API line switches the server on.
set -e; D=$(cd "$(dirname "$0")" && pwd); sh "$D/build.sh"; mkdir -p "$1/live" "$1/deploy"; cp -r "$D/dist/." "$1/live/"; cp "$D/../../worker/worker.js" "$1/deploy/"
sed -i 's#<script src="core.js">#<script>window.HUNT_API=""</script><script src="core.js">#' "$1/live/index.html"; grep -q HUNT_API "$1/live/index.html"
