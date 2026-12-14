#!/bin/sh
# Contact sheets of the holds (tools/tests/gestures.js), each power on a fresh page so no power's fire, scorch or
# cloud is left over into the next panel. Serve dist on 8080 first (node tools/serve.mjs 8080 dist).
#   sh tools/sheets.sh OUT_DIR [extra url params, e.g. &dist=1.6&at=1.25&playDist=4.5]
out=${1:-shots/sheets}; extra=$2
mkdir -p "$out"
for c in wind fire.ball water gravity gravity.ball ice storm.orb mist bloom time space; do
  node tools/phys.cjs tools/tests/gestures.js --url "?place=lab&look=prairie&nogov&nofolk&nostream&unroll=0&only=$c$extra" \
    --w 400 --h 400 --out "$out/h.png" 2>&1 | grep -E '"jumps"|errors' | tr -d '\n'; echo " $c"
done
