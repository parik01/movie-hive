#!/usr/bin/env bash
# Run on the existing VPS as the owner of the Movie Hive stage.
# Input must be a git archive from the trusted movie-hive repository and a reviewed commit.
set -Eeuo pipefail
umask 077
archive=$(realpath "${1:?Usage: bash sync-vps-catalog.sh /path/to/reviewed-release.tar [--apply]}")
mode=${2:---check}
[[ "$mode" == --check || "$mode" == --apply ]] || exit 2
live=/home/codex/movie-hive-stage
app=work/original-app-d5acf468
service=movie-hive.service
runtime=/opt/evening-player/runtime/bin
[[ -f "$archive" && -d "$live/$app" && -x "$runtime/node" && -x "$runtime/npm" ]]
[[ "$(id -un)" == codex ]] || { echo 'Run as the existing codex service account.'; exit 1; }
export PATH="$runtime:$PATH"
command -v rsync >/dev/null
# Reject non-release archives, absolute paths, and traversal.
tar -tf "$archive" | awk '(/^\// || /(^|\/)\.\.(\/|$)/) { bad=1 } END { exit bad }'
tar -tf "$archive" > /tmp/movie-hive-release-list.$$
list=/tmp/movie-hive-release-list.$$
grep -Fxq "$app/catalog-data.ts" "$list"
grep -Fxq "$app/lampac-pilot-api.ts" "$list"
grep -Fxq "work/catalog-data/childhood-channel-titles.json" "$list"
rm -f "$list"
candidate=$(mktemp -d /home/codex/movie-hive-candidate.XXXXXXXX)
backup=""
rollback=0
cleanup(){
  code=$?
  trap - EXIT
  if [[ "$rollback" == 1 ]]; then
    echo "Activation failed; restoring previous release." >&2
    if [[ -d "$live" ]]; then mv "$live" "$candidate.failed"; fi
    mv "$backup" "$live"
    sudo -n systemctl restart "$service" || echo "Rollback restart failed; inspect systemctl status." >&2
  fi
  if [[ -d "$candidate" ]]; then rm -rf -- "$candidate"; fi
  exit "$code"
}
trap cleanup EXIT
# Preserve VPS-specific assets and settings, including older atlas versions.
cp -a --reflink=auto "$live/." "$candidate/"
tar --extract --file "$archive" --directory "$candidate" --no-same-owner --no-same-permissions
(
 cd "$candidate/$app"
 npm ci --ignore-scripts
 node scripts/bundle-catalog-server.mjs
 # Verify the same catalog used by the playback API, not just the frontend.
 node --input-type=module -e '
 import {readFileSync} from "node:fs";
 const {localCatalog}=JSON.parse(readFileSync("../catalog-runtime/snapshot.json","utf8"));
 const camp=localCatalog.find(f=>f.imdb_id==="tt0419315"&&!f.catalog_duplicate_of);
 if(!camp||Number(camp.tmdb_id)!==557||camp.tmdb_type!=="tv")throw Error("Camp Lazlo catalog identity is incomplete");
 console.log("Verified Camp Lazlo",camp.id,camp.tmdb_id);
 '
 npm run test
 # The existing VPS serves versioned static assets; keep them after building.
 saved=$(mktemp -d "$candidate/old-dist.XXXXXXXX")
 if [[ -d dist ]]; then mv dist "$saved/dist"; fi
 npm run build
 npm run build:server
 if [[ -d "$saved/dist" ]]; then rsync -a --ignore-existing "$saved/dist/" dist/; fi
 rm -rf -- "$saved"
)
if [[ "$mode" != --apply ]]; then echo "Preflight passed; no service changed. Re-run with --apply to activate."; exit 0; fi
sudo -n true
[[ "$(systemctl show -p WorkingDirectory --value "$service")" == "$live/$app" ]]
systemctl is-active --quiet "$service"
backup="$live.before.$(date -u +%Y%m%dT%H%M%SZ).$$"
mv "$live" "$backup"
rollback=1
mv "$candidate" "$live"
sudo -n systemctl restart "$service"
ok=0
for i in {1..30}; do
 if systemctl is-active --quiet "$service" && curl --silent --fail --max-time 4 'http://127.0.0.1:4189/api/catalog/item?id=-1010575&basic=1' | node --input-type=module -e '
 let body="";for await (const chunk of process.stdin)body+=chunk;
 const f=JSON.parse(body).film;
 if(f?.imdb_id!=="tt0419315"||Number(f?.tmdb_id)!==557)process.exit(1);
 '; then ok=1; break; fi
 sleep 2
done
[[ "$ok" == 1 ]]
rollback=0
echo "Backend catalog synchronized; backup: $backup"
echo "Video availability is a separate check. No database or Caddy configuration changed."
