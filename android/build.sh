#!/bin/bash
# Builds dist/Kolom.apk with the plain Android SDK tools (no Gradle).
# Needs: JDK 17 and an Android SDK with platforms;android-35 and build-tools;35.0.0.
set -euo pipefail
export MSYS_NO_PATHCONV=1
TOOLS="${KOLOM_TOOLS:-C:/Users/fc/kolom-build}"
export JAVA_HOME="$(ls -d $TOOLS/jdk/jdk-17* | head -1)"
export PATH="$(cygpath -u "$JAVA_HOME")/bin:$PATH"
SDK="$TOOLS/sdk"
BT="$SDK/build-tools/35.0.0"
JAR="$SDK/platforms/android-35/android.jar"
HERE="$(cd "$(dirname "$0")" && pwd -W)"
ROOT="$HERE/.."
B="$HERE/build"
rm -rf "$B" && mkdir -p "$B/assets/www" "$B/assets/shared" "$B/classes" "$B/gen" "$B/dex"

echo "== assets"
cp -r "$ROOT/src/ui/." "$B/assets/www/"
cp "$ROOT/src/shared/core.js" "$B/assets/shared/"
rm -f "$B/assets/www/popup."* "$B/assets/www/bar."*
python - "$B/assets/www/studio.html" <<'PY'
import re, sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
s = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n?', '', s)
s = s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">')
s = s.replace('<script src="../shared/core.js"></script>', '<script src="android-bridge.js"></script>\n<script src="../shared/core.js"></script>')
open(p, "w", encoding="utf-8").write(s)
PY

echo "== resources"
"$BT/aapt2.exe" compile --dir "$HERE/res" -o "$B/res.zip"
"$BT/aapt2.exe" link -o "$B/base.apk" -I "$JAR" --manifest "$HERE/AndroidManifest.xml" -A "$B/assets" "$B/res.zip" \
  --java "$B/gen" --min-sdk-version 24 --target-sdk-version 35 --version-code 17 --version-name 2.5.5

echo "== java"
find "$HERE/src" "$B/gen" -name "*.java" > "$B/sources.txt"
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -d "$B/classes" @"$B/sources.txt"

echo "== dex"
find "$B/classes" -name "*.class" > "$B/classes.txt"
cmd /c "$BT/d8.bat" --release --min-api 24 --lib "$JAR" --output "$B/dex" $(cat "$B/classes.txt" | tr '\n' ' ')

echo "== package"
python - "$B/base.apk" "$B/dex/classes.dex" "$B/unsigned.apk" <<'PY'
import shutil, sys, zipfile
shutil.copy(sys.argv[1], sys.argv[3])
with zipfile.ZipFile(sys.argv[3], "a", zipfile.ZIP_DEFLATED) as z:
    z.write(sys.argv[2], "classes.dex")
PY
"$BT/zipalign.exe" -p -f 4 "$B/unsigned.apk" "$B/aligned.apk"

echo "== sign"
KS="$TOOLS/kolom-release.keystore"
PASSF="$TOOLS/kolom-release.pass"
if [ ! -f "$KS" ]; then
  python -c "import secrets;print(secrets.token_urlsafe(24))" > "$PASSF"
  keytool -genkeypair -keystore "$KS" -alias kolom -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$(cat $PASSF)" -keypass "$(cat $PASSF)" -dname "CN=Kolom, O=Kolom" > /dev/null
fi
mkdir -p "$ROOT/dist"
cmd /c "$BT/apksigner.bat" sign --ks "$KS" --ks-key-alias kolom --ks-pass "pass:$(cat $PASSF)" --key-pass "pass:$(cat $PASSF)" \
  --out "$ROOT/dist/Kolom.apk" "$B/aligned.apk"
cmd /c "$BT/apksigner.bat" verify --print-certs "$ROOT/dist/Kolom.apk" | head -2
ls -la "$ROOT/dist/Kolom.apk"
