#!/usr/bin/env bash
# Compatibility wrapper — the canonical installer is install.sh at the root.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ ! -f "${ROOT}/install.sh" ]]; then
  printf 'install.sh is missing from %s\n' "$ROOT" >&2
  exit 1
fi

exec bash "${ROOT}/install.sh" "$@"
