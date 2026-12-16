#!/usr/bin/env bash
#
# Runs Playwright with the container's local Chromium libraries when they exist,
# and falls back to a normal run on any machine that already has them.
#
# Build the libraries once with: pnpm exec bash scripts/fetch-browser-libs.sh
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
prefix="$(cd "$here/../../.." && pwd)/.cache/pwlibs/root"

if [ -d "$prefix/usr/lib/x86_64-linux-gnu" ]; then
	export LD_LIBRARY_PATH="$prefix/usr/lib/x86_64-linux-gnu:$prefix/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
	export FONTCONFIG_FILE="$prefix/etc/fonts/fonts.conf"
	export GSETTINGS_SCHEMA_DIR="$prefix/usr/share/glib-2.0/schemas"
fi

exec pnpm exec playwright test "$@"
