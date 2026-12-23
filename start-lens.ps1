param([switch]$NoBrowser, [int]$Port = 3211)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$address = "http://127.0.0.1:$Port"
$localDir = Join-Path $PSScriptRoot '.local'
[IO.Directory]::CreateDirectory($localDir) | Out-Null
$env:NEXT_TELEMETRY_DISABLED = '1'

function Test-LensReady {
    try {
        $page = Invoke-WebRequest $address -UseBasicParsing -TimeoutSec 2
        return $page.Content -match 'Interview Lens'
    } catch { return $false }
}
function Open-Lens {
    Write-Host "Interview Lens  $address" -ForegroundColor Green
    if (!$NoBrowser) { Start-Process $address }
}
function Invoke-LensNpm {
    & npm.cmd @args
    if ($LASTEXITCODE) { throw "npm $args 失败，请检查网络，重新双击启动。" }
}

if (Test-LensReady) { Open-Lens; exit 0 }
if ([System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains $Port) {
    throw "端口 $Port 已被占用，请关闭占用该端口的应用后重试。"
}

Write-Host '[1/3] 检查 Node.js 环境'
$runtime = Join-Path $localDir 'runtime'
$versionFile = Join-Path $localDir 'node-version'
if (Test-Path $versionFile) {
    $version = Get-Content $versionFile
    if ($version -match '^node-v22\.\d+\.\d+-win-x64$') { $runtime = Join-Path $localDir $version }
}
$env:Path = "$runtime;$env:Path"
$node = Get-Command node.exe -ErrorAction SilentlyContinue
$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (!$node -or !$npm -or [version](& node.exe -p 'process.versions.node') -lt [version]'22.12.0') {
    Write-Host '正在从 nodejs.org 下载 Node.js 22 到项目目录…'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $ProgressPreference = 'SilentlyContinue'
    $base = 'https://nodejs.org/dist/latest-v22.x'
    $manifest = (Invoke-WebRequest "$base/SHASUMS256.txt" -UseBasicParsing).Content
    if ($manifest -is [byte[]]) { $manifest = [Text.Encoding]::UTF8.GetString($manifest) }
    $match = [regex]::Match($manifest, '(?m)^([a-f0-9]{64})\s+(node-v22\.\d+\.\d+-win-x64\.zip)\s*$')
    if (!$match.Success) { throw '无法取得 Node.js 下载地址。' }
    $filename = $match.Groups[2].Value
    $archive = Join-Path $localDir $filename
    Invoke-WebRequest "$base/$filename" -UseBasicParsing -OutFile $archive
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $match.Groups[1].Value) { throw 'Node.js 下载校验失败，请重试。' }
    Expand-Archive -LiteralPath $archive -DestinationPath $localDir -Force
    $runtime = Join-Path $localDir ([IO.Path]::GetFileNameWithoutExtension($filename))
    $env:Path = "$runtime;$env:Path"
    Set-Content -LiteralPath (Join-Path $localDir 'node-version') -Value (Split-Path $runtime -Leaf) -Encoding ASCII
}
Write-Host '[2/3] 安装依赖并准备应用，首次运行可能需要几分钟'
$stamp = Join-Path $localDir 'build.txt'
$files = Get-ChildItem app,lib,prisma -Recurse -File
$files += Get-Item package-lock.json,package.json,next.config.mjs,assets.mjs,tsconfig.json,postcss.config.js,tailwind.config.js
$signature = (($files | Sort-Object FullName | Get-FileHash).Hash -join '') + (& node.exe -v)
$lock = (Get-FileHash package-lock.json).Hash
$installed = Join-Path $localDir 'lock.txt'
if (!(Test-Path node_modules/next/dist/bin/next) -or !(Test-Path $installed) -or (Get-Content $installed) -ne $lock) {
    if (!$env:HTTPS_PROXY -and !$env:npm_config_https_proxy) {
        $registry = [uri]'https://registry.npmjs.org'
        $proxy = [Net.WebRequest]::DefaultWebProxy
        if ($proxy -and !$proxy.IsBypassed($registry)) {
            $env:HTTPS_PROXY = $proxy.GetProxy($registry).AbsoluteUri
        }
    }
    Invoke-LensNpm ci --prefer-offline --no-audit --no-fund
    Invoke-LensNpm exec -- prisma generate
    Set-Content $installed $lock
    $rebuild = $true
}
if ($rebuild -or !(Test-Path .next/BUILD_ID) -or !(Test-Path $stamp) -or (Get-Content $stamp) -ne $signature) {
    Invoke-LensNpm run build
    Set-Content $stamp $signature
}
$config = Get-ChildItem -Force -File | Where-Object { $_.Name -in @('.env','.env.local','.env.production','.env.production.local') }
$database = $config | Select-String -Pattern '^\s*DATABASE_URL\s*=\s*.+$'
if (!$env:DATABASE_URL -and !$database) {
    $env:LENS_LOCAL_DIR = $localDir
}
Write-Host '[3/3] 正在启动，请保留此窗口。按 Ctrl+C 停止服务。'
$nodeArgs = @('node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',"$Port")
if ([version](& node.exe -p 'process.versions.node') -lt [version]'22.13.0') {
    $nodeArgs = @('--experimental-sqlite') + $nodeArgs
}
$server = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList $nodeArgs -NoNewWindow -PassThru
try {
    for ($i=0; $i -lt 60; $i++) {
        if ($server.HasExited) { throw '服务启动失败，请查看上方错误。' }
        if (Test-LensReady) { Open-Lens; $server.WaitForExit(); exit $server.ExitCode }
        Start-Sleep -Milliseconds 500
    }
    throw '启动超时，请重试。'
} finally {
    if (!$server.HasExited) { $server.Kill() }
}
