param(
    [string]$SdkRoot = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }),
    [string]$OutputDirectory = (Join-Path ([IO.Path]::GetTempPath()) 'SafePassAndroid')
)

$ErrorActionPreference = 'Stop'

function Invoke-BuildTool([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$(Split-Path -Leaf $Command) failed with exit code $LASTEXITCODE."
    }
}

$buildTools = Join-Path $SdkRoot 'build-tools\36.0.0'
$sdkJar = Join-Path $SdkRoot 'platforms\android-36\android.jar'
if (!(Test-Path -LiteralPath $sdkJar) -or !(Test-Path -LiteralPath (Join-Path $buildTools 'aapt2.exe'))) {
    throw 'Install Android SDK Platform 36 and Build Tools 36.0.0, then pass -SdkRoot if needed.'
}

$output = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory)
$work = Join-Path ([IO.Path]::GetTempPath()) ('SafePassBuild-' + [guid]::NewGuid().ToString('N'))
$assets = Join-Path $work 'assets'
$classes = Join-Path $work 'classes'
$dex = Join-Path $work 'dex'
New-Item -ItemType Directory -Path $output,$assets,$classes,$dex -Force | Out-Null
$androidJar = Join-Path $work 'android.jar'
Copy-Item -LiteralPath $sdkJar -Destination $androidJar

$web = Split-Path -Parent $PSScriptRoot
foreach ($name in @('index.html', 'styles.css', 'app.js')) {
    Copy-Item -LiteralPath (Join-Path $web $name) -Destination $assets
}

$resources = Join-Path $work 'resources.zip'
$unsigned = Join-Path $work 'unsigned.apk'
$aligned = Join-Path $work 'aligned.apk'
$apk = Join-Path $output 'SafePass-Android.apk'
$key = Join-Path $output 'safepass-debug.p12'

Invoke-BuildTool "$buildTools\aapt2.exe" @('compile', '--dir', "$PSScriptRoot\res", '-o', $resources)
Invoke-BuildTool "$buildTools\aapt2.exe" @('link', '-o', $unsigned, '-I', $androidJar, '--manifest', "$PSScriptRoot\AndroidManifest.xml", '-A', $assets, $resources)
Invoke-BuildTool 'javac.exe' @('--release', '11', '-classpath', $androidJar, '-d', $classes, "$PSScriptRoot\MainActivity.java")
$classFiles = (Get-ChildItem -LiteralPath $classes -Recurse -Filter '*.class').FullName
Invoke-BuildTool "$buildTools\d8.bat" (@('--min-api', '30', '--lib', $androidJar, '--output', $dex) + $classFiles)
Invoke-BuildTool 'jar.exe' @('uf', $unsigned, '-C', $dex, 'classes.dex')
Invoke-BuildTool "$buildTools\zipalign.exe" @('-f', '4', $unsigned, $aligned)

if (!(Test-Path -LiteralPath $key)) {
    Invoke-BuildTool 'keytool.exe' @('-genkeypair', '-keystore', $key, '-storetype', 'PKCS12', '-storepass', 'android', '-alias', 'safepass', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '3650', '-dname', 'CN=SafePass Test')
}

Invoke-BuildTool "$buildTools\apksigner.bat" @('sign', '--ks', $key, '--ks-pass', 'pass:android', '--ks-key-alias', 'safepass', '--v4-signing-enabled', 'false', '--out', $apk, $aligned)
Invoke-BuildTool "$buildTools\apksigner.bat" @('verify', '--verbose', $apk)
Invoke-BuildTool "$buildTools\zipalign.exe" @('-c', '4', $apk)
Write-Output $apk
