#!/usr/bin/env bash
# Copyright (c) 2026 Hans Valerie (Yoruxyv)
# SPDX-License-Identifier: AGPL-3.0-only
# Original implementation only. See docs/licensing.md for exclusions.
set -euo pipefail

# The checkout and release jobs use the same pinned scanner in separate runners.
(
  cd "$RUNNER_TEMP"
  version=8.30.1
  file="gitleaks_${version}_linux_x64.tar.gz"
  digest=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
  url="https://github.com/gitleaks/gitleaks/releases/download/v$version/$file"
  curl --fail --silent --show-error --location --retry 2 --max-time 60 --output "$file" "$url"
  printf '%s  %s\n' "$digest" "$file" | sha256sum --check
  tar -xzf "$file" gitleaks
)

if [[ ${1:-} == dist ]]; then
  # Use built-in rules outside the checkout allowlist that skips generated files.
  cd dist
  if [[ -e .gitleaks.toml || -e .gitleaksignore ]]; then
    echo 'Generated output must not configure the release scanner.' >&2
    exit 1
  fi
  "$RUNNER_TEMP/gitleaks" dir --redact --no-banner --ignore-gitleaks-allow .
fi
