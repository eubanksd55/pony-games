#!/usr/bin/env bash
# Stores the App Store Connect key in GitHub for the TestFlight build,
# switches the build on, and starts the first one. Run once, after the
# Apple steps in SETUP.md. Nothing it asks for is written to disk.
set -euo pipefail

REPO="eubanksd55/pony-games"
# The repo is on the personal account. Use its token for these calls
# without changing which gh account is active.
export GH_TOKEN="$(gh auth token --user eubanksd55)"

# Values can be passed in order as arguments; any left out are asked for.
TEAM_ID="${1:-}"; KEY_ID="${2:-}"; ISSUER_ID="${3:-}"; P8="${4:-}"
[[ -n $TEAM_ID ]]   || read -rp "Team ID (Membership details, 10 characters): " TEAM_ID
[[ -n $KEY_ID ]]    || read -rp "Key ID (Integrations > Team Keys, 10 characters): " KEY_ID
[[ -n $ISSUER_ID ]] || read -rp "Issuer ID (shown above the key list, a long ID with dashes): " ISSUER_ID
[[ -n $P8 ]]        || read -rp "Path to the downloaded AuthKey_${KEY_ID}.p8 file: " P8
P8="${P8/#\~/$HOME}"

[[ ${#TEAM_ID} -eq 10 ]] || { echo "Team ID should be 10 characters."; exit 1; }
[[ ${#KEY_ID} -eq 10 ]]  || { echo "Key ID should be 10 characters."; exit 1; }
[[ -f "$P8" ]]           || { echo "No file at $P8"; exit 1; }
[[ $ISSUER_ID =~ ^[0-9a-f-]{36}$ ]] || { echo "Issuer ID should look like 12345678-abcd-..."; exit 1; }
grep -q "BEGIN PRIVATE KEY" "$P8" || { echo "$P8 does not look like an App Store Connect key."; exit 1; }

gh secret set APPLE_TEAM_ID --repo "$REPO" --body "$TEAM_ID"
gh secret set ASC_KEY_ID    --repo "$REPO" --body "$KEY_ID"
gh secret set ASC_ISSUER_ID --repo "$REPO" --body "$ISSUER_ID"
gh secret set ASC_KEY_P8    --repo "$REPO" < "$P8"
gh variable set TESTFLIGHT  --repo "$REPO" --body "on"
echo "Secrets stored and the build is switched on."

gh workflow run testflight.yml --repo "$REPO" --ref main
echo "First build started. Watch it with:"
echo "  GH_TOKEN=\$(gh auth token --user eubanksd55) gh run watch --repo $REPO"
echo
echo "The .p8 file can be moved somewhere safe now. Apple will not let you download it again."
