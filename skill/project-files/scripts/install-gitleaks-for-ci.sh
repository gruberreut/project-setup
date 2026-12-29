#!/usr/bin/env bash
# Installs a fixed version of Gitleaks on a GitHub Actions runner (Linux, x64), for
# the job's next steps. To update it, change both lines: the checksum is in the
# release's gitleaks_<version>_checksums.txt.
set -euo pipefail
version=8.30.1
sha256=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb

archive="$RUNNER_TEMP/gitleaks.tar.gz"
folder="$RUNNER_TEMP/gitleaks"
curl -sSfL --retry 3 -o "$archive" "https://github.com/gitleaks/gitleaks/releases/download/v$version/gitleaks_${version}_linux_x64.tar.gz"
echo "$sha256  $archive" | shasum -a 256 --check
mkdir -p "$folder"
tar -xzf "$archive" -C "$folder" gitleaks
echo "$folder" >> "$GITHUB_PATH"
