set -e
D=/tmp/e/Essai.app; mkdir -p $D; cp /tmp/e/app.js /tmp/e/app2.js $D/
SDK=$(xcrun --sdk iphonesimulator --show-sdk-path); xcrun --sdk iphonesimulator swiftc -parse-as-library -sdk "$SDK" -target arm64-apple-ios16.0-simulator outils/safari/App.swift -o $D/Essai
cat > $D/Info.plist <<P
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>com.embelliemeteo.essai</string><key>CFBundleExecutable</key><string>Essai</string><key>CFBundleName</key><string>Essai</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleVersion</key><string>1</string><key>CFBundleShortVersionString</key><string>1</string><key>UILaunchScreen</key><dict/></dict></plist>
P
xcrun simctl list runtimes | grep iOS
for R in $(xcrun simctl list runtimes -j | python3 -c "import json,sys;print(' '.join(r['identifier'] for r in json.load(sys.stdin)['runtimes'] if r.get('isAvailable') and 'iOS' in r['identifier']))"); do
  T=$(xcrun simctl list devicetypes | grep -oE "com.apple.CoreSimulator.SimDeviceType.iPhone-1[56]\b" | head -1)
  U=$(xcrun simctl create essai "$T" "$R") || continue
  echo "ESSAI ======== $R"; xcrun simctl boot $U; xcrun simctl bootstatus $U -b >/dev/null
  xcrun simctl install $U $D
  (xcrun simctl launch --console-pty $U com.embelliemeteo.essai > /tmp/e/log.txt 2>&1 &) ; sleep 140
  grep RESULTAT /tmp/e/log.txt | sed 's/.*RESULTAT/ESSAI/' || tail -5 /tmp/e/log.txt
  xcrun simctl shutdown $U; xcrun simctl delete $U
done
