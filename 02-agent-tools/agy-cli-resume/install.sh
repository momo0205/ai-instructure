#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_ID="agy-powertools-mods-cli-resume"
DEST_DIR="${HOME}/.gemini/config/plugins/${PLUGIN_ID}"

mkdir -p "${DEST_DIR}"

# Copy as plain files (never symlink) to comply with Antigravity & Agy Powertools companion plugin checks.
rm -rf "${DEST_DIR:?}/lib" "${DEST_DIR:?}/scripts" "${DEST_DIR:?}/sidecars" "${DEST_DIR:?}/skills"
cp -R "${SCRIPT_DIR}/plugin.json" "${SCRIPT_DIR}/package.json" "${SCRIPT_DIR}/README.md" "${DEST_DIR}/"
cp -R "${SCRIPT_DIR}/lib" "${SCRIPT_DIR}/scripts" "${SCRIPT_DIR}/sidecars" "${SCRIPT_DIR}/skills" "${DEST_DIR}/"
chmod +x "${DEST_DIR}/scripts/export-resume.mjs"

echo "Installed ${PLUGIN_ID} to ${DEST_DIR}"
