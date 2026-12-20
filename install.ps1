$ErrorActionPreference = 'Stop'

$SrcDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$DstDir = Join-Path $env:LOCALAPPDATA 'SzopoZegar'
$OldDstDir = Join-Path $env:LOCALAPPDATA 'ZegarCiastaSzopa'

Clear-Host
Write-Host '========================================================' -ForegroundColor Magenta
Write-Host '          INSTALATOR: SZOPOZEGAR (TikTok Live)          ' -ForegroundColor White
Write-Host '========================================================' -ForegroundColor Magenta
Write-Host ''
Write-Host 'Instalacja nie wymaga uprawnien administratora ani' -ForegroundColor Gray
Write-Host 'zadnych dodatkowych programow.' -ForegroundColor Gray
Write-Host ''

New-Item -ItemType Directory -Path $DstDir -Force | Out-Null

$Files = @(
    'config.html',
    'layer-border-alerts.html',
    'layer-szopozegar.html',
    'layer-background.html',
    'raccoon-cake-timer.html',
    'raccoon.png',
    'paw.png',
    'cake-body.png',
    'cake-plate.png',
    'server.ps1',
    'server.py',
    'Uruchom_Zegar.bat',
    'Uruchom_Zegar.sh',
    'Uruchom_Zegar.command',
    'instrukcja.html',
    'INSTRUKCJA.txt'
)

foreach ($f in $Files) {
    $srcPath = Join-Path $SrcDir $f
    if (Test-Path -LiteralPath $srcPath) {
        Copy-Item -LiteralPath $srcPath -Destination (Join-Path $DstDir $f) -Force
    }
}

foreach ($sub in @('css', 'js', 'docs')) {
    $subSrc = Join-Path $SrcDir $sub
    if (Test-Path -LiteralPath $subSrc) {
        Copy-Item -LiteralPath $subSrc -Destination $DstDir -Recurse -Force
    }
}

# Preserve existing config.json on upgrade; migrate from old ZegarCiastaSzopa folder if present
$cfgSrc = Join-Path $SrcDir 'config.json'
$cfgOld = Join-Path $OldDstDir 'config.json'
$cfgDst = Join-Path $DstDir 'config.json'
if (-not (Test-Path -LiteralPath $cfgDst)) {
    if (Test-Path -LiteralPath $cfgSrc) {
        Copy-Item -LiteralPath $cfgSrc -Destination $cfgDst -Force
    } elseif (Test-Path -LiteralPath $cfgOld) {
        Copy-Item -LiteralPath $cfgOld -Destination $cfgDst -Force
    }
}

# Create clean uninstaller in install directory
$uninstScript = @"
@echo off
title Odinstaluj - SzopoZegar
echo Usuwanie skrotow SzopoZegara...
powershell -NoProfile -ExecutionPolicy Bypass -Command "`$d=[Environment]::GetFolderPath('Desktop'); Remove-Item (Join-Path `$d 'SzopoZegar.lnk') -ErrorAction SilentlyContinue; `$s=Join-Path `$env:APPDATA 'Microsoft\Windows\Start Menu\Programs\SzopoZegar.lnk'; Remove-Item `$s -ErrorAction SilentlyContinue"
echo.
echo Skroty zostaly usuniete z Pulpitu i menu Start.
echo Jesli chcesz usunac takze zapisane ustawienia, usun folder:
echo   %LOCALAPPDATA%\SzopoZegar
echo.
pause
"@
[System.IO.File]::WriteAllText((Join-Path $DstDir 'Odinstaluj.bat'), $uninstScript, (New-Object System.Text.UTF8Encoding($false)))

# Create Desktop and Start Menu shortcuts (and remove old Zegar Ciasta Szopa shortcuts if present)
$wsh = New-Object -ComObject WScript.Shell
$desktop = [Environment]::GetFolderPath('Desktop')
$startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'

foreach ($dir in @($desktop, $startMenu)) {
    if ($dir -and (Test-Path -LiteralPath $dir)) {
        Remove-Item (Join-Path $dir 'Zegar Ciasta Szopa.lnk') -ErrorAction SilentlyContinue
        $lnk = $wsh.CreateShortcut((Join-Path $dir 'SzopoZegar.lnk'))
        $lnk.TargetPath = (Join-Path $DstDir 'Uruchom_Zegar.bat')
        $lnk.WorkingDirectory = $DstDir
        $lnk.Description = 'SzopoZegar - nakladka zegara TikTok Live'
        $lnk.Save()
    }
}

Write-Host 'Zainstalowano pomyslnie!' -ForegroundColor Green
Write-Host "  Folder programu: $DstDir" -ForegroundColor Cyan
Write-Host '  Utworzono skrot: "SzopoZegar" na Pulpicie i w menu Start.' -ForegroundColor Green
Write-Host ''

$ans = Read-Host 'Czy uruchomic SzopoZegar teraz? (T/N)'
if ($ans -match '^[tTyY]') {
    Start-Process -FilePath (Join-Path $DstDir 'Uruchom_Zegar.bat') -WorkingDirectory $DstDir
}
