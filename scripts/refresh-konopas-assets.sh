#!/usr/bin/env bash
set -euo pipefail

repo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
version=0.9.8
asset_dir="$repo_dir/assets/konopas/$version"
url="https://github.com/dpmott/konopas/releases/download/v$version/konopas-$version.zip"
sha256=2b67fac493f0e4899801cea1ad1f92e7263c94b6b6425698a0d58675b1c5cdfb
tmp_dir=$(mktemp -d)
trap 'find "$tmp_dir" -depth -delete' EXIT

curl --fail --location --silent --show-error --output "$tmp_dir/release.zip" "$url"
if command -v sha256sum >/dev/null 2>&1; then
  checksum=$(sha256sum < "$tmp_dir/release.zip")
else
  checksum=$(shasum -a 256 < "$tmp_dir/release.zip")
fi
if [[ ${checksum%% *} != "$sha256" ]]; then
  printf 'KonOpas %s ZIP checksum mismatch. Expected %s; got %s.\n' \
    "$version" "$sha256" "${checksum%% *}" >&2
  exit 1
fi

unzip -q "$tmp_dir/release.zip" -d "$tmp_dir"
mkdir -p -- "$asset_dir"
cp -R -- "$tmp_dir/dist/." "$asset_dir/"
printf 'Refreshed the KonOpas distribution in assets/konopas/%s.\n' "$version"
