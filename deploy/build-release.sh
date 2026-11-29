#!/usr/bin/env -S bash -euo pipefail
# Builds rel/release.tar.gz containing the SvelteKit static build (build/).

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

rm -rf rel
mkdir -p rel

pnpm install --frozen-lockfile
pnpm run check
pnpm test
pnpm run build

tar_opts="--no-xattrs"
if [[ "$(uname)" = "Darwin" ]]; then
  tar_opts="$tar_opts --no-mac-metadata"
fi
tar czf rel/release.tar.gz $tar_opts -C build .
