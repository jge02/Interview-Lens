# Build the Windows x64 app in the original project. Use Node 22.12+ and Python 3.12.
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$env:NEXT_TELEMETRY_DISABLED='1'
function Assert-LensBuild {if($LASTEXITCODE -ne 0){throw "Build failed ($LASTEXITCODE)"}}
function Receive-LensDependency($url,$file,$digest) {
    if(!(Test-Path $file)){curl.exe -fLsS --retry 2 $url -o $file;Assert-LensBuild}
    if((Get-FileHash $file).Hash -ne $digest){throw "Checksum mismatch: $file"}
}
New-Item -ItemType Directory -Force .local/runtime-desktop,.local/desktop-tools,.local/asr | Out-Null
Copy-Item desktop/tools/package*.json .local/desktop-tools
if(!(Test-Path node_modules/next)){
    npm.cmd ci;Assert-LensBuild
}
npm.cmd ci --prefix desktop --ignore-scripts --no-audit --no-fund;Assert-LensBuild
npm.cmd ci --prefix .local/desktop-tools --ignore-scripts --no-audit --no-fund;Assert-LensBuild
$version=(Get-Content desktop/package.json -Raw|ConvertFrom-Json).build.electronVersion
$zip="electron-v$version-win32-x64.zip"
$hash=(Get-Content .local/desktop-tools/node_modules/electron/checksums.json -Raw | ConvertFrom-Json).$zip
Receive-LensDependency "https://github.com/electron/electron/releases/download/v$version/$zip" ".local/$zip" $hash
Receive-LensDependency 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip' '.local/python.zip' '4ACBED6DD1C744B0376E3B1CF57CE906F9DC9E95E68824584C8099A63025A3C3'
Expand-Archive .local/python.zip .local/python -Force
if(!(Test-Path .local/asr/sherpa_onnx)){
    python -m pip install --target .local/asr sherpa-onnx==2.0.4 numpy==2.5.5 --only-binary=:all:
    Assert-LensBuild
}
if(!(Test-Path .local/asr/model.int8.onnx)){
    $name='sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17'
    curl.exe -fLsS --retry 2 "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$name.tar.bz2" -o .local/model.tar.bz2;Assert-LensBuild
    tar.exe -xf .local/model.tar.bz2 -C .local/asr --strip-components 1 "$name/model.int8.onnx" "$name/tokens.txt" "$name/test_wavs/zh.wav";Assert-LensBuild
}
if((Get-FileHash .local/asr/model.int8.onnx).Hash -ne 'C71F0CE00BEC95B07744E116345E33D8CBBE08CEF896382CF907BF4B51A2CD51'){throw "Bad ASR model"}
if((Get-FileHash .local/asr/tokens.txt).Hash -ne 'F449EB28DC567533D7FA59BE34E2ABCA8784F771850C78A47FB731A31429A1DC'){throw "Bad ASR tokens"}
Copy-Item (Get-Command node.exe).Source .local/runtime-desktop/node.exe
$v=node -v
curl.exe -fsSL "https://raw.githubusercontent.com/nodejs/node/$v/LICENSE" -o .local/runtime-desktop/Node-LICENSE.txt;Assert-LensBuild
node desktop/icon.cjs;Assert-LensBuild
$env:LENS_BUNDLE=1
try{npm.cmd run build;Assert-LensBuild}finally{Remove-Item Env:LENS_BUNDLE}
Push-Location desktop
try{../.local/desktop-tools/node_modules/.bin/electron-builder.cmd --win --x64 --publish never;Assert-LensBuild}finally{Pop-Location}
