#!/bin/sh
# Browser tests. They drive Chrome against a copy of the app with a stand-in database,
# so nothing touches the real one. Needs python3 with playwright, Chrome and node.
# arvr also starts VR and AR sessions on an emulated headset when IWER points at iwer.min.js (npm i iwer);
# without it those steps are skipped. Its USDZ size check needs python usd-core.
# Each test prints numbered results and ends with "ERRORS []" when the page raised none.
set -e
here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../.." && pwd); KT=${KT:-/tmp/kings-test}; export KT
rm -rf "$KT"; mkdir -p "$KT/site"
(cd "$root" && cp *.js *.html *.json *.png *.pdf *.webmanifest "$KT/site/")
cp "$here/fake-supabase.js" "$KT/site/supabase.js"
echo "window.KCLOUD = { url: 'http://fake', key: 'fake' };" > "$KT/site/config.js"
cp "$here"/fixtures/* "$KT/"
fail=0
for t in sync records qa documents playback tender matrix load arvr arphoto live dwgqr dwgset pwsign roles update; do
  python3 "$here/srv.py" "$KT/site" >/dev/null 2>&1 & pid=$!; sleep 1.5
  echo "== $t"; python3 -u "$here/$t.py" || fail=1
  kill $pid 2>/dev/null || true; wait $pid 2>/dev/null || true
done
echo "== planner"; node "$root/tests/planner-test.cjs" || fail=1
echo "== holes"; node "$root/tests/holes-test.cjs" || fail=1
exit $fail
