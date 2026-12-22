# MS ACADEMY AI — Android wrapper (WebView)

The installed app is a thin WebView around https://thesalahovic5.github.io/ms-academy-ai/.
It adds three things the web page cannot do on its own: the installed version (MsApp.versionName /
versionCode), the in-app APK update download, and the file picker behind `<input type=file>`.

## Build (no Gradle needed)

    BT=/path/to/android-sdk/build-tools/33.0.2
    AJ=/path/to/android-sdk/platforms/android-33/android.jar
    javac -encoding UTF-8 -classpath $AJ -source 8 -target 8 -d classes3 src/com/msacademy/ai/MainActivity.java
    $BT/d8 --lib $AJ --min-api 21 --output dex3 $(find classes3 -name "*.class")
    $BT/aapt2 compile --dir res -o res3.zip
    $BT/aapt2 link -o base3.apk -I $AJ --manifest AndroidManifest.xml res3.zip
    cp base3.apk unsigned3.apk && (cd dex3 && zip -q -X ../unsigned3.apk classes.dex)
    $BT/zipalign -f -p 4 unsigned3.apk aligned3.apk
    $BT/apksigner sign --ks ms-academy.keystore --ks-key-alias msacademy --out ms-academy-ai-<version>.apk aligned3.apk

`-encoding UTF-8` matters: the sources carry Arabic comments and javac fails without it.
The keystore is the one he already installs over (same certificate), so a new build upgrades in place.

## Version rule

Bump `android:versionCode` and `android:versionName` in AndroidManifest.xml for every build.
Publishing is his call: the app reads version.json, so a new APK is only offered to him once
version.json is updated AND the APK is uploaded next to it.
