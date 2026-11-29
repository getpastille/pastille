#!/usr/bin/env bash
# CI only: puts Pastille's self-signed code-signing certificate in a throwaway keychain and prints
# its SHA-1, to be used as APPLE_SIGNING_IDENTITY. Signing every release with the same certificate
# gives Pastille the same identity from one version to the next, so macOS keeps the keychain answer
# and the Accessibility permission across updates. No Apple Developer account is involved: the
# certificate is trusted for code signing on the build machine only (sudo, as CI runners allow).
# MACOS_CERT_P12: the .p12 in base64. MACOS_CERT_PASSWORD: its password.
set -euo pipefail
: "${MACOS_CERT_P12:?the MACOS_CERT_P12 secret is missing}"
: "${MACOS_CERT_PASSWORD:?the MACOS_CERT_PASSWORD secret is missing}"
WORK="${RUNNER_TEMP:-$(mktemp -d)}"
KC="$WORK/pastille-signing.keychain-db"
KC_PASS=$(openssl rand -hex 16)

printf '%s' "$MACOS_CERT_P12" | base64 --decode > "$WORK/cert.p12"
openssl pkcs12 -in "$WORK/cert.p12" -passin env:MACOS_CERT_PASSWORD -clcerts -nokeys -legacy -out "$WORK/cert.pem" 2>/dev/null ||
  openssl pkcs12 -in "$WORK/cert.p12" -passin env:MACOS_CERT_PASSWORD -clcerts -nokeys -out "$WORK/cert.pem"

security create-keychain -p "$KC_PASS" "$KC"
security set-keychain-settings -lut 3600 "$KC"
security unlock-keychain -p "$KC_PASS" "$KC"
security import "$WORK/cert.p12" -k "$KC" -P "$MACOS_CERT_PASSWORD" -T /usr/bin/codesign >/dev/null
security set-key-partition-list -S apple-tool:,apple: -s -k "$KC_PASS" "$KC" >/dev/null
# codesign only picks identities it can find and trusts for code signing.
security list-keychains -d user -s "$KC" $(security list-keychains -d user | tr -d '"')
sudo security add-trusted-cert -d -r trustRoot -p codeSign -k /Library/Keychains/System.keychain "$WORK/cert.pem"
rm -f "$WORK/cert.p12"

HASH=$(openssl x509 -in "$WORK/cert.pem" -noout -fingerprint -sha1 | cut -d= -f2 | tr -d :)
security find-identity -v -p codesigning "$KC" | grep -q "$HASH" || {
  echo "error: the certificate is not usable for code signing" >&2
  security find-identity -p codesigning "$KC" >&2
  exit 1
}
echo "$HASH"
