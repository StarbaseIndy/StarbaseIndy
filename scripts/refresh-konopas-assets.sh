#!/usr/bin/env bash
set -euo pipefail

repo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
version=0.9.9
asset_dir="$repo_dir/assets/konopas/$version"
url="https://github.com/dpmott/konopas/releases/download/v$version/konopas-$version.zip"
sha256=956599dabdaead21dc1b779bc564d83d8f4ae8b1cccbfd2afcf64d316f78ee5f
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
