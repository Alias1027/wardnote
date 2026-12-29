[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$ToolsDirectory,
    [Parameter(Mandatory)][string]$OutDir,
    [switch]$Unsigned
)
$ErrorActionPreference='Stop'
$tools=[IO.Path]::GetFullPath($ToolsDirectory)
$source=$PSScriptRoot
$dist=[IO.Path]::GetFullPath($OutDir)
if ($dist.StartsWith($source,[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $dist)) {throw 'Choose a new output directory outside the source tree.'}
if ($tools.StartsWith($source,[StringComparison]::OrdinalIgnoreCase)) {throw 'Keep tools outside the source tree.'}
$build=Join-Path $dist 'build'
$release=[pscustomobject]@{version='0.1.8-preview';androidVersionCode=9}
$JavaHome=Join-Path $tools 'jdk\jdk-17.0.20.1+1'
$AndroidSdk=Join-Path $tools 'sdk'
$java = Join-Path $JavaHome 'bin\java.exe'
$javac = Join-Path $JavaHome 'bin\javac.exe'
$jar = Join-Path $JavaHome 'bin\jar.exe'
$keytool = Join-Path $JavaHome 'bin\keytool.exe'
$sdkTools = Join-Path $AndroidSdk 'build-tools\35.0.0'
$androidJar = Join-Path $AndroidSdk 'platforms\android-35\android.jar'
$aapt = Join-Path $sdkTools 'aapt2.exe'
$align = Join-Path $sdkTools 'zipalign.exe'
$d8 = Join-Path $sdkTools 'lib\d8.jar'
$signer = Join-Path $sdkTools 'lib\apksigner.jar'
foreach ($file in @($java,$javac,$jar,$keytool,$androidJar,$aapt,$align,$d8,$signer)) {
  if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Required build tool missing: $file" }
}
function Invoke-Checked([string]$Program, [string[]]$Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Build command failed ($LASTEXITCODE): $Program" }
}
foreach($dir in @('assets','gen','classes','dex','tests','tmp')){
    New-Item -ItemType Directory -Path (Join-Path $build $dir) | Out-Null
}
$javaOptions=@('-Djava.io.tmpdir=' + (Join-Path $build 'tmp'))
Invoke-Checked 'node' @((Join-Path $source 'tests\save.mjs'))
Invoke-Checked $javac @('-encoding','UTF-8','--release','8','-d',(Join-Path $build 'tests'),(Join-Path $source 'src\SitePolicy.java'),(Join-Path $source 'tests\PolicyTest.java'))
Invoke-Checked $java ($javaOptions + @('-cp',(Join-Path $build 'tests'),'org.wardnote.connect.preview.PolicyTest'))
Copy-Item -LiteralPath (Join-Path $source 'assets\save.js') -Destination (Join-Path $build 'assets\save.js')
Invoke-Checked $aapt @('compile','--dir',(Join-Path $source 'res'),'-o',(Join-Path $build 'resources.zip'))
Invoke-Checked $aapt @('link','-o',(Join-Path $build 'unsigned.apk'),'-I',$androidJar,'--manifest',(Join-Path $source 'AndroidManifest.xml'),'--min-sdk-version','26','--target-sdk-version','35','--version-code',([string]$release.androidVersionCode),'--version-name',$release.version,'--java',(Join-Path $build 'gen'),(Join-Path $build 'resources.zip'))
# Java's ZIP writer uses Android-compatible '/' asset names on Windows.
Invoke-Checked $jar @('uf',(Join-Path $build 'unsigned.apk'),'-C',$build,'assets')
$sources = @(Get-ChildItem -LiteralPath (Join-Path $source 'src') -Recurse -Filter '*.java' -File) + @(Get-ChildItem -LiteralPath (Join-Path $build 'gen') -Recurse -Filter '*.java' -File)
$sourceList = Join-Path $build 'sources.txt'
[IO.File]::WriteAllLines($sourceList, @($sources | ForEach-Object { '"' + $_.FullName.Replace('\','/') + '"' }), [Text.UTF8Encoding]::new($false))
Invoke-Checked $javac @(('-J-Djava.io.tmpdir=' + (Join-Path $build 'tmp')),'-J-Duser.language=en','-J-Duser.country=US','-encoding','UTF-8','--release','8','-classpath',$androidJar,'-d',(Join-Path $build 'classes'),('@' + $sourceList))
Invoke-Checked $jar @('cf',(Join-Path $build 'classes.jar'),'-C',(Join-Path $build 'classes'),'.')
Invoke-Checked $java ($javaOptions + @('-cp',$d8,'com.android.tools.r8.D8','--lib',$androidJar,'--min-api','26','--output',(Join-Path $build 'dex'),(Join-Path $build 'classes.jar')))
Invoke-Checked $jar @('uf',(Join-Path $build 'unsigned.apk'),'-C',(Join-Path $build 'dex'),'classes.dex')
Invoke-Checked $align @('-f','-p','4',(Join-Path $build 'unsigned.apk'),(Join-Path $build 'aligned.apk'))
function Test-Apk([string]$Path) {
    Invoke-Checked $align @('-c','-p','4',$Path)
    $meta=& $aapt dump badging $Path
    if($LASTEXITCODE -ne 0 -or !($meta -match "^package: name='org\.wardnote\.connect\.preview' versionCode='9' versionName='0\.1\.8-preview'")){throw 'Wrong package or version.'}
    $permissions=@($meta | Where-Object {$_ -match '^uses-permission'})
    if($permissions.Count -ne 1 -or $permissions[0] -notmatch "^uses-permission: name='android.permission.INTERNET'$"){throw 'Unexpected permission set.'}
    $entries=& $jar tf $Path
    if($LASTEXITCODE -ne 0 -or !($entries -contains 'assets/save.js') -or ($entries -match '(\.p12|\.pem|\.jks|password|\.key|\.db|\.wnx|\.wnpart|\.wnmanifest|^assets/(?!save\.js$|$))')){throw 'Unexpected file in APK.'}
    Write-Host 'Connect APK verified: package, version, alignment, resources, INTERNET only.'
}
$inputApk=Join-Path $build 'aligned.apk'
Test-Apk $inputApk
if ($Unsigned){Write-Host 'Unsigned check complete.';return}
$SigningKey=Join-Path $tools 'private-signing\wardnote-android-preview.p12'
$SigningPasswordFile=Join-Path $tools 'private-signing\password.txt'
$apk=Join-Path $dist 'wardnote-connect-android-0.1.8-preview.apk'
Invoke-Checked $java ($javaOptions + @('-jar',$signer,'sign','--v4-signing-enabled','false','--ks',$SigningKey,'--ks-pass',('file:' + $SigningPasswordFile),'--ks-key-alias','wardnote-preview','--out',$apk,$inputApk))
$report=& $java @javaOptions -jar $signer verify --verbose --print-certs $apk
if($LASTEXITCODE -ne 0 -or !($report -match '^Signer #1 certificate SHA-256 digest: 439f90db648ace45e2c7652161f77a06bc9f2c732d9d287f6e9b04faa82df090$') -or ($report -match '^Signer #2')){throw 'Unexpected signer. Do not distribute.'}
Test-Apk $apk
$digest=(Get-FileHash -Algorithm SHA256 -LiteralPath $apk).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$apk.sha256",("$digest  "+[IO.Path]::GetFileName($apk)+[Environment]::NewLine),[Text.Encoding]::ASCII)
Write-Host "Verified signature. SHA-256 $digest"
