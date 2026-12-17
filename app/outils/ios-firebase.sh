#!/bin/bash
# iOS : ajoute Firebase (Core + Messaging) au paquet CapApp-SPM, que « npx cap sync ios » régénère sans lui.
# Même correctif que l'appli Entre Potes (codemagic.yaml). Sans effet s'il est déjà là. À lancer depuis app/ après chaque « cap sync ios ».
set -euo pipefail
PKG="ios/App/CapApp-SPM/Package.swift"
SED=(sed -i); [ "$(uname)" = Darwin ] && SED=(sed -i '')
if ! grep -q 'firebase-ios-sdk' "$PKG"; then
  "${SED[@]}" '/capacitor-swift-pm.git/a\
        .package(url: "https://github.com/firebase/firebase-ios-sdk.git", exact: "11.6.0"),
' "$PKG"
fi
if ! grep -q 'FirebaseMessaging' "$PKG"; then
  "${SED[@]}" '/name: "Cordova"/a\
                .product(name: "FirebaseCore", package: "firebase-ios-sdk"),\
                .product(name: "FirebaseMessaging", package: "firebase-ios-sdk"),
' "$PKG"
fi
grep -c 'firebase-ios-sdk' "$PKG" >/dev/null && echo "Firebase présent dans $PKG"
