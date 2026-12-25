param([Parameter(Mandatory)][string]$Installer)
$ErrorActionPreference = 'Stop'
$setup = (Get-Item -LiteralPath $Installer).FullName
$build = Split-Path -Parent $setup
$target = Join-Path $build ("install check " + [guid]::NewGuid())
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\merodev-coder.CORTEX_is1'
if (Test-Path -LiteralPath $key) { throw 'Pixel already installed. Use a clean account for verification.' }
$expected = (Get-Content -LiteralPath "$setup.sha256" -Raw).Split(' ')[0]
if ((Get-FileHash -LiteralPath $setup).Hash -ne $expected) { throw 'Installer checksum mismatch' }

function Invoke-SetupCheck([string]$File, [string]$Options) {
    $process = Start-Process -FilePath $File -WindowStyle Hidden -Wait -PassThru -ArgumentList (
        "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /NOCLOSEAPPLICATIONS " + $Options
    )
    if ($process.ExitCode -ne 0) { throw "$File failed with exit code $($process.ExitCode)" }
}

Invoke-SetupCheck $setup ('/NOICONS /DIR="' + $target + '"')
try {
    $registration = Get-ItemProperty -LiteralPath $key
    if ($registration.InstallLocation.TrimEnd('\') -ne $target) { throw 'Incorrect install location' }
    foreach ($file in @(
        'Pixel.exe', 'resources\app\out\main\index.js',
        'resources\app\out\native\speech\ggml-small.en-q5_1.bin',
        'resources\app\out\native\speech\whisper-cli.exe',
        'resources\app\out\native\editor-bridge\extension.cjs',
        'resources\app\out\renderer\index.html', 'resources\app\out\native\WindowsInput.exe',
        'resources\app\backend\dist\main.js', 'resources\app\backend\drizzle\meta\_journal.json',
        'resources\app\node_modules\@libsql\win32-x64-msvc\index.node'
    )) {
        $source = Get-FileHash -LiteralPath (Join-Path "$build\Pixel" $file)
        $installed = Get-FileHash -LiteralPath (Join-Path $target $file)
        if ($installed.Hash -ne $source.Hash) { throw "Incorrect installed file $file" }
    }
    Write-Output "Verified Pixel $($registration.DisplayVersion) installation and installed file hashes."
    if ($env:GITHUB_ACTIONS -eq 'true') {
        node "$PSScriptRoot/verify-runtime.mjs" "$target/Pixel.exe" "$setup"
        if ($LASTEXITCODE -ne 0) { throw 'Installed runtime check failed' }
    }
} finally {
    Invoke-SetupCheck (Join-Path $target 'unins000.exe') ''
}
if ((Test-Path -LiteralPath $key) -or (Test-Path -LiteralPath $target)) {
    throw 'Uninstall left a registration or installation folder behind'
}
Write-Output 'Uninstall verified.'
