# Builds dist\Islamify.apk directly with the Android SDK tools (no Gradle needed).
# Bundles ..\web as the offline copy of the app (live updates replace it later).
param([int]$VersionCode = 2, [string]$VersionName = "2.0")
$ErrorActionPreference = "Continue"
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$bt = "$sdk\build-tools\36.0.0"
$jar = "$sdk\platforms\android-35\android.jar"
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
$root = $PSScriptRoot
$proj = Split-Path $root -Parent
$out = "$root\build"

function Check($step) { if ($LASTEXITCODE -ne 0) { Write-Host "FAILED: $step" -ForegroundColor Red; exit 1 } }

if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force "$out\gen", "$out\classes", "$out\dex", "$out\assets" | Out-Null

# Fresh web manifest, then bundle the web app as assets/www
& node "$proj\tools\manifest.mjs"; Check "web manifest"
Copy-Item -Recurse "$proj\web" "$out\assets\www"
Remove-Item -Recurse -Force "$out\assets\www\apk" -ErrorAction SilentlyContinue

& "$bt\aapt2.exe" compile --dir "$root\res" -o "$out\res.zip"; Check "aapt2 compile"
& "$bt\aapt2.exe" link -o "$out\base.apk" -I $jar --manifest "$root\AndroidManifest.xml" --java "$out\gen" `
    --min-sdk-version 26 --target-sdk-version 35 `
    --version-code $VersionCode --version-name $VersionName "$out\res.zip"; Check "aapt2 link"

$srcs = (Get-ChildItem -Recurse "$root\src", "$out\gen" -Filter *.java).FullName
& javac --release 11 -nowarn -encoding UTF-8 -cp $jar -d "$out\classes" $srcs; Check "javac"

$classes = (Get-ChildItem -Recurse "$out\classes" -Filter *.class).FullName
& "$bt\d8.bat" --release --min-api 26 --lib $jar --output "$out\dex" $classes; Check "d8"

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open("$out\base.apk", "Update")
[System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, "$out\dex\classes.dex", "classes.dex") | Out-Null
# Add assets ourselves: aapt2 -A on Windows writes backslash entry names, which Android can't open
$assetsRoot = (Resolve-Path "$out\assets").Path
foreach ($f in Get-ChildItem -Recurse -File $assetsRoot) {
    $name = "assets/" + $f.FullName.Substring($assetsRoot.Length + 1).Replace('\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $name) | Out-Null
}
$zip.Dispose()

& "$bt\zipalign.exe" -f -p 4 "$out\base.apk" "$out\aligned.apk"; Check "zipalign"

# Keep this keystore! Updates must be signed with the same key or Android refuses to install them.
$ks = "$root\islamify.keystore"
if (-not (Test-Path $ks)) {
    & keytool -genkeypair -keystore $ks -storepass islamify -keypass islamify -alias islamify `
        -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Islamify"; Check "keytool"
}
New-Item -ItemType Directory -Force "$proj\dist" | Out-Null
& "$bt\apksigner.bat" sign --ks $ks --ks-pass pass:islamify --key-pass pass:islamify `
    --out "$proj\dist\Islamify.apk" "$out\aligned.apk" 2>$null; Check "apksigner"
Remove-Item "$proj\dist\Islamify.apk.idsig" -ErrorAction SilentlyContinue

Write-Host "Built $proj\dist\Islamify.apk (versionCode $VersionCode)" -ForegroundColor Green
