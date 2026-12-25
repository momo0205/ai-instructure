#!/usr/bin/env bash
set -euo pipefail

PLUGIN_ID="agy-powertools-mods-cli-resume"
DEST_DIR="${HOME}/.gemini/config/plugins/${PLUGIN_ID}"

if [[ -d "${DEST_DIR}" ]]; then
  rm -rf "${DEST_DIR}"
  echo "Uninstalled ${PLUGIN_ID} from ${DEST_DIR}"
else
  echo "${PLUGIN_ID} is not installed at ${DEST_DIR}"
fi
