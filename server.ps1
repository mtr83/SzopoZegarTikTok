param(
    [int]$Port = 8765
)

$ErrorActionPreference = 'Stop'
$BaseDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ConfigPath = Join-Path $BaseDir 'config.json'
$V2ConfigPath = Join-Path $BaseDir 'config-v2.json'
$PacksDir = Join-Path $BaseDir 'packs'
$Prefix = "http://localhost:$Port/"
$AppUrl = "http://localhost:$Port/config.html"

$MimeTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.htm'  = 'text/html; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.gif'  = 'image/gif'
    '.webp' = 'image/webp'
    '.svg'  = 'image/svg+xml'
    '.ico'  = 'image/x-icon'
    '.woff2'= 'font/woff2'
}

# Shared live timer state across Browser Control Panel and TikTok LIVE Studio / OBS
function Get-NowMs {
    return [long][DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
}

$LiveState = @{
    version        = 0
    configVersion  = 0
    hasStarted     = $false
    running        = $false
    currentSeconds = 600
    maxSeconds     = 600
    bankedCoins    = 0
    updatedAtMs    = (Get-NowMs)
    lastEvent      = $null
    radio          = $null
    events         = (New-Object System.Collections.ArrayList)
}
$RecentEventKeys = @{}
$script:LastOverlaySeenMs = [long]0

$V2State = @{
    serverVersion = 0
    v2State       = $null
    events        = (New-Object System.Collections.ArrayList)
    lastEvent     = $null
    telemetry     = @{}
}
if (Test-Path -LiteralPath $V2ConfigPath) {
    try {
        $V2State.v2State = ConvertFrom-Json -InputObject ([System.IO.File]::ReadAllText($V2ConfigPath, [System.Text.Encoding]::UTF8))
        $V2State.serverVersion = 1
    } catch {}
}

function Invoke-MaterializeTime {
    param([long]$NowMs)
    if ($LiveState.running -and [int]$LiveState.currentSeconds -gt 0) {
        $elapsed = [int][Math]::Floor(([double]($NowMs - [long]$LiveState.updatedAtMs)) / 1000.0)
        if ($elapsed -lt 0) { $elapsed = 0 }
        $LiveState.currentSeconds = [Math]::Max(0, [int]$LiveState.currentSeconds - $elapsed)
        $LiveState.updatedAtMs = [long]$LiveState.updatedAtMs + ([long]$elapsed * 1000)
    } else {
        $LiveState.updatedAtMs = $NowMs
    }
}

function Get-EffectiveStateJson {
    param([switch]$Duplicate)
    $nowMs = Get-NowMs
    $eff = [int]$LiveState.currentSeconds
    if ($LiveState.running -and $eff -gt 0) {
        $elapsed = [int][Math]::Floor(([double]($nowMs - [long]$LiveState.updatedAtMs)) / 1000.0)
        if ($elapsed -lt 0) { $elapsed = 0 }
        $eff = [Math]::Max(0, $eff - $elapsed)
    }
    $snap = [ordered]@{
        version          = $LiveState.version
        configVersion    = $LiveState.configVersion
        hasStarted       = $LiveState.hasStarted
        running          = $LiveState.running
        currentSeconds   = $LiveState.currentSeconds
        effectiveSeconds = $eff
        maxSeconds       = $LiveState.maxSeconds
        bankedCoins      = $LiveState.bankedCoins
        updatedAtMs      = $LiveState.updatedAtMs
        serverNowMs      = $nowMs
        overlayConnected = (($nowMs - $script:LastOverlaySeenMs) -lt 4500)
        lastEvent        = $LiveState.lastEvent
        radio            = $LiveState.radio
        events           = @($LiveState.events)
        duplicate        = [bool]$Duplicate
    }
    return ($snap | ConvertTo-Json -Depth 6 -Compress)
}

# Check if already running on this port
try {
    $tcp = New-Object System.Net.Sockets.TcpClient
    $tcp.Connect('127.0.0.1', $Port)
    $tcp.Close()
    Write-Host ''
    Write-Host 'SzopoZegar jest juz uruchomiony! Otwieram przegladarke...' -ForegroundColor Green
    Start-Process $AppUrl
    Start-Sleep -Seconds 2
    exit 0
} catch {
    # Port is free, continue starting server
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($Prefix)

try {
    $listener.Start()
} catch {
    Write-Host ''
    Write-Host "Nie udalo sie uruchomic serwera na porcie $Port." -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Yellow
    Write-Host 'Sprobuj zamknac inne programy uzywajace tego portu lub uruchom ponownie.'
    Read-Host 'Nacisnij Enter, aby zamknac'
    exit 1
}

Clear-Host
Write-Host '========================================================' -ForegroundColor Magenta
Write-Host '              SZOPOZEGAR - URUCHOMIONY!                 ' -ForegroundColor White
Write-Host '========================================================' -ForegroundColor Magenta
Write-Host ''
Write-Host '  Panel sterowania w przegladarce:' -ForegroundColor Gray
Write-Host "    $AppUrl" -ForegroundColor Cyan
Write-Host ''
Write-Host '  Link do TikTok LIVE Studio / OBS (zrodlo przegladarki):' -ForegroundColor Gray
Write-Host "    http://localhost:$Port/overlay.html" -ForegroundColor Green
Write-Host ''
Write-Host '  Twoje ustawienia zapisuja sie automatycznie w:' -ForegroundColor Gray
Write-Host "    $ConfigPath" -ForegroundColor Yellow
Write-Host ''
Write-Host '  WAZNE: Nie zamykaj tego okna podczas transmisji!' -ForegroundColor Yellow
Write-Host '  Aby wylaczyc zegar po streamie, po prostu zamknij to okno.' -ForegroundColor Gray
Write-Host ''

Start-Process $AppUrl

function Send-Bytes {
    param($Response, [int]$StatusCode, [string]$ContentType, [byte[]]$Bytes)
    $Response.StatusCode = $StatusCode
    $Response.ContentType = $ContentType
    $Response.Headers['Cache-Control'] = 'no-store, must-revalidate'
    $Response.Headers['Access-Control-Allow-Origin'] = '*'
    $Response.Headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
    $Response.Headers['Access-Control-Allow-Headers'] = 'Content-Type'
    $Response.ContentLength64 = $Bytes.Length
    $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
    $Response.OutputStream.Close()
}

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $req = $context.Request
        $res = $context.Response
        $path = $req.Url.AbsolutePath

        try {
            if ($req.HttpMethod -eq 'OPTIONS') {
                Send-Bytes -Response $res -StatusCode 204 -ContentType 'text/plain' -Bytes ([byte[]]@())
                continue
            }

            if ($path -eq '/api/v2/telemetry' -and $req.HttpMethod -eq 'POST') {
                $ms = New-Object System.IO.MemoryStream
                $req.InputStream.CopyTo($ms)
                $msg = ConvertFrom-Json -InputObject ([System.Text.Encoding]::UTF8.GetString($ms.ToArray()))
                $ms.Dispose()
                if ($null -ne $msg -and $null -ne $msg.type) {
                    $V2State.telemetry[[string]$msg.type] = $msg
                }
                Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes('{"ok":true}'))
                continue
            }

            if ($path -eq '/api/v2/packs') {
                if ($req.HttpMethod -eq 'GET') {
                    $list = New-Object System.Collections.ArrayList
                    if (Test-Path -LiteralPath $PacksDir) {
                        Get-ChildItem -LiteralPath $PacksDir -Directory | ForEach-Object {
                            $mp = Join-Path $_.FullName 'pack.json'
                            if (Test-Path -LiteralPath $mp) {
                                try {
                                    $obj = ConvertFrom-Json -InputObject ([System.IO.File]::ReadAllText($mp, [System.Text.Encoding]::UTF8))
                                    [void]$list.Add($obj)
                                } catch {}
                            }
                        }
                    }
                    $out = ([ordered]@{ packs = @($list) }) | ConvertTo-Json -Depth 12 -Compress
                    Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes($out))
                    continue
                }
                if ($req.HttpMethod -eq 'POST') {
                    $ms = New-Object System.IO.MemoryStream
                    $req.InputStream.CopyTo($ms)
                    $body = ConvertFrom-Json -InputObject ([System.Text.Encoding]::UTF8.GetString($ms.ToArray()))
                    $ms.Dispose()
                    $manifest = $body.manifest
                    $packId = ([string]$manifest.id).Trim().ToLower()
                    if ($packId -notmatch '^[a-z0-9][a-z0-9_-]{1,62}$') {
                        Send-Bytes -Response $res -StatusCode 400 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes('{"ok":false,"error":"Invalid pack id"}'))
                        continue
                    }
                    $packDir = Join-Path $PacksDir $packId
                    New-Item -ItemType Directory -Path $packDir -Force | Out-Null
                    if ($null -ne $body.PSObject.Properties['assets'] -and $null -ne $body.assets) {
                        foreach ($prop in $body.assets.PSObject.Properties) {
                            $fname = ([string]$prop.Name).Trim().ToLower()
                            if ($fname -match '^[a-z0-9][a-z0-9_.-]{1,62}\.(png|webp|svg)$') {
                                $val = [string]$prop.Value
                                $idx = $val.IndexOf(',')
                                if ($idx -ge 0) {
                                    $raw = [Convert]::FromBase64String($val.Substring($idx + 1))
                                    [System.IO.File]::WriteAllBytes((Join-Path $packDir $fname), $raw)
                                }
                            }
                        }
                    }
                    $manifest | Add-Member -NotePropertyName 'updatedAtMs' -NotePropertyValue (Get-NowMs) -Force
                    $mp = Join-Path $packDir 'pack.json'
                    [System.IO.File]::WriteAllText($mp, ($manifest | ConvertTo-Json -Depth 12), (New-Object System.Text.UTF8Encoding($false)))
                    $resp = ([ordered]@{ ok = $true; manifest = $manifest }) | ConvertTo-Json -Depth 12 -Compress
                    Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes($resp))
                    continue
                }
            }

            if ($path -eq '/api/v2/packs/delete' -and $req.HttpMethod -eq 'POST') {
                $ms = New-Object System.IO.MemoryStream
                $req.InputStream.CopyTo($ms)
                $body = ConvertFrom-Json -InputObject ([System.Text.Encoding]::UTF8.GetString($ms.ToArray()))
                $ms.Dispose()
                $packId = ([string]$body.id).Trim().ToLower()
                if ($packId -match '^[a-z0-9][a-z0-9_-]{1,62}$') {
                    $packDir = Join-Path $PacksDir $packId
                    if (Test-Path -LiteralPath $packDir) { Remove-Item -LiteralPath $packDir -Recurse -Force }
                }
                Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes('{"ok":true}'))
                continue
            }

            if ($path.StartsWith('/api/v2/packs/') -and $req.HttpMethod -eq 'GET') {
                $packId = $path.Substring('/api/v2/packs/'.Length).Trim('/')
                $mp = Join-Path (Join-Path $PacksDir $packId) 'pack.json'
                if (($packId -match '^[a-z0-9][a-z0-9_-]{1,62}$') -and (Test-Path -LiteralPath $mp)) {
                    $bytes = [System.IO.File]::ReadAllBytes($mp)
                    Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes $bytes
                } else {
                    Send-Bytes -Response $res -StatusCode 404 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes('{"error":"Pack not found"}'))
                }
                continue
            }

            if ($path -eq '/api/v2/gemini/generate' -and $req.HttpMethod -eq 'POST') {
                $ms = New-Object System.IO.MemoryStream
                $req.InputStream.CopyTo($ms)
                $body = ConvertFrom-Json -InputObject ([System.Text.Encoding]::UTF8.GetString($ms.ToArray()))
                $ms.Dispose()
                $apiKey = ([string]$body.apiKey).Trim()
                $task = if ($body.task) { ([string]$body.task).Trim().ToLower() } else { 'image' }
                $prompt = ([string]$body.prompt).Trim()
                if (-not $apiKey) {
                    Send-Bytes -Response $res -StatusCode 400 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes('{"ok":false,"fallbackToManual":true,"error":"Brak klucza Google AI Studio API."}'))
                    continue
                }
                try {
                    if ($task -eq 'plan') {
                        $url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$apiKey"
                        $payload = @{ contents = @(@{ parts = @(@{ text = $prompt }) }); generationConfig = @{ responseMimeType = 'application/json'; temperature = 0.6 } } | ConvertTo-Json -Depth 8
                    } else {
                        $url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=$apiKey"
                        $payload = @{ contents = @(@{ parts = @(@{ text = $prompt }) }); generationConfig = @{ responseModalities = @('IMAGE', 'TEXT') } } | ConvertTo-Json -Depth 8
                    }
                    $apiRes = Invoke-RestMethod -Uri $url -Method Post -ContentType 'application/json' -Body ([System.Text.Encoding]::UTF8.GetBytes($payload)) -TimeoutSec 60
                    $parts = $apiRes.candidates[0].content.parts
                    if ($task -eq 'plan') {
                        $txt = ($parts | ForEach-Object { $_.text }) -join ''
                        $out = ([ordered]@{ ok = $true; text = $txt }) | ConvertTo-Json -Depth 6 -Compress
                        Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes($out))
                        continue
                    }
                    $foundImg = $null
                    foreach ($p in $parts) {
                        if ($null -ne $p.inlineData -and $p.inlineData.data) {
                            $mime = if ($p.inlineData.mimeType) { $p.inlineData.mimeType } else { 'image/png' }
                            $foundImg = "data:$mime;base64,$($p.inlineData.data)"
                            break
                        }
                    }
                    if ($foundImg) {
                        $out = ([ordered]@{ ok = $true; imageDataUrl = $foundImg }) | ConvertTo-Json -Depth 4 -Compress
                        Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes($out))
                    } else {
                        Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes('{"ok":false,"fallbackToManual":true,"error":"Model nie zwrocil obrazu. Uzyj darmowego trybu Asystenta Nano Banana."}'))
                    }
                } catch {
                    $errObj = ([ordered]@{ ok = $false; fallbackToManual = $true; error = "Blad Google AI Studio: $($_.Exception.Message)" }) | ConvertTo-Json -Compress
                    Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes($errObj))
                }
                continue
            }

            if ($path -eq '/api/v2/state') {
                if ($req.HttpMethod -eq 'GET') {
                    $snap = [ordered]@{
                        serverVersion = $V2State.serverVersion
                        v2State       = $V2State.v2State
                        events        = @($V2State.events)
                        lastEvent     = $V2State.lastEvent
                        telemetry     = $V2State.telemetry
                    }
                    $jsonOut = $snap | ConvertTo-Json -Depth 12 -Compress
                    Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes($jsonOut))
                    continue
                }
                if ($req.HttpMethod -eq 'POST') {
                    $ms = New-Object System.IO.MemoryStream
                    $req.InputStream.CopyTo($ms)
                    $patch = ConvertFrom-Json -InputObject ([System.Text.Encoding]::UTF8.GetString($ms.ToArray()))
                    $ms.Dispose()
                    if ($null -ne $patch.PSObject.Properties['v2State'] -and $null -ne $patch.v2State) {
                        $V2State.v2State = $patch.v2State
                        $V2State.serverVersion = [int]$V2State.serverVersion + 1
                        $tmp = "$V2ConfigPath.tmp"
                        $txt = $patch.v2State | ConvertTo-Json -Depth 12
                        [System.IO.File]::WriteAllText($tmp, $txt, (New-Object System.Text.UTF8Encoding($false)))
                        Move-Item -LiteralPath $tmp -Destination $V2ConfigPath -Force
                    }
                    if ($null -ne $patch.PSObject.Properties['event'] -and $null -ne $patch.event) {
                        $nextId = if ($null -ne $V2State.lastEvent) { [int]$V2State.lastEvent.id + 1 } else { 1 }
                        $patch.event | Add-Member -NotePropertyName 'id' -NotePropertyValue $nextId -Force
                        $V2State.lastEvent = $patch.event
                        [void]$V2State.events.Add($patch.event)
                        while ($V2State.events.Count -gt 30) { $V2State.events.RemoveAt(0) }
                    }
                    $resp = ([ordered]@{ ok = $true; serverVersion = $V2State.serverVersion; lastEvent = $V2State.lastEvent }) | ConvertTo-Json -Depth 8 -Compress
                    Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes($resp))
                    continue
                }
            }

            if ($path -eq '/api/state') {
                if ($req.HttpMethod -eq 'GET') {
                    if ($req.QueryString['role'] -eq 'overlay') { $script:LastOverlaySeenMs = Get-NowMs }
                    $jsonOut = Get-EffectiveStateJson
                    Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes($jsonOut))
                    continue
                }

                if ($req.HttpMethod -eq 'POST') {
                    $ms = New-Object System.IO.MemoryStream
                    $req.InputStream.CopyTo($ms)
                    $rawBytes = $ms.ToArray()
                    $ms.Dispose()

                    $patch = ConvertFrom-Json -InputObject ([System.Text.Encoding]::UTF8.GetString($rawBytes))
                    $nowMs = Get-NowMs

                    # Deduplicate identical gift events from multiple tabs within 5s
                    if ($null -ne $patch.event -and $null -ne $patch.event.dedupeKey -and $patch.event.dedupeKey -ne '') {
                        $dk = [string]$patch.event.dedupeKey
                        $cutoff = $nowMs - 5000
                        $oldKeys = @($RecentEventKeys.Keys | Where-Object { $RecentEventKeys[$_] -lt $cutoff })
                        foreach ($ok in $oldKeys) { $RecentEventKeys.Remove($ok) }
                        if ($RecentEventKeys.ContainsKey($dk)) {
                            $jsonOut = Get-EffectiveStateJson -Duplicate
                            Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes($jsonOut))
                            continue
                        }
                        $RecentEventKeys[$dk] = $nowMs
                    }

                    $props = $patch.PSObject.Properties
                    if ($null -ne $props['running'] -or $null -ne $props['currentSeconds'] -or $null -ne $props['addSeconds']) {
                        Invoke-MaterializeTime -NowMs $nowMs
                    }

                    if ($null -ne $props['hasStarted'])     { $LiveState.hasStarted     = [bool]$patch.hasStarted }
                    if ($null -ne $props['running'])        { $LiveState.running        = [bool]$patch.running }
                    if ($null -ne $props['currentSeconds']) { $LiveState.currentSeconds = [Math]::Max(0, [int]$patch.currentSeconds); $LiveState.updatedAtMs = $nowMs }
                    if ($null -ne $props['maxSeconds'])     { $LiveState.maxSeconds     = [Math]::Max(1, [int]$patch.maxSeconds) }
                    if ($null -ne $props['addSeconds']) {
                        $newVal = [int]$LiveState.currentSeconds + [Math]::Max(0, [int]$patch.addSeconds)
                        $allowEx = $true
                        if ($null -ne $props['allowExceed']) { $allowEx = [bool]$patch.allowExceed }
                        if ($allowEx) {
                            if ($newVal -gt [int]$LiveState.maxSeconds) { $LiveState.maxSeconds = $newVal }
                        } else {
                            $newVal = [Math]::Min($newVal, [int]$LiveState.maxSeconds)
                        }
                        $LiveState.currentSeconds = $newVal
                    }
                    if ($null -ne $props['bankedCoins'])    { $LiveState.bankedCoins    = [Math]::Max(0, [int]$patch.bankedCoins) }
                    if ($null -ne $props['radio'])          { $LiveState.radio          = $patch.radio }
                    if ($null -ne $patch.PSObject.Properties['event'] -and $null -ne $patch.event) {
                        $ev = $patch.event
                        $LiveState.lastEvent = [ordered]@{
                            id           = ($LiveState.version + 1)
                            giftName     = if ($ev.giftName) { [string]$ev.giftName } else { 'Prezent' }
                            sender       = if ($ev.sender)   { [string]$ev.sender }   else { '' }
                            coins        = [int]$ev.coins
                            count        = [int]$ev.count
                            addedSeconds = [int]$ev.addedSeconds
                            originId     = if ($ev.originId) { [string]$ev.originId } else { '' }
                            ts           = $nowMs
                        }
                        [void]$LiveState.events.Add($LiveState.lastEvent)
                        while ($LiveState.events.Count -gt 25) { $LiveState.events.RemoveAt(0) }
                    }
                    $LiveState.version = [int]$LiveState.version + 1

                    $jsonOut = Get-EffectiveStateJson
                    Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes ([System.Text.Encoding]::UTF8.GetBytes($jsonOut))
                    continue
                }
            }

            if ($path -eq '/api/config') {
                if ($req.HttpMethod -eq 'GET') {
                    if (Test-Path -LiteralPath $ConfigPath) {
                        $bytes = [System.IO.File]::ReadAllBytes($ConfigPath)
                        Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes $bytes
                    } else {
                        $bytes = [System.Text.Encoding]::UTF8.GetBytes('{"exists":false}')
                        Send-Bytes -Response $res -StatusCode 404 -ContentType 'application/json; charset=utf-8' -Bytes $bytes
                    }
                    continue
                }

                if ($req.HttpMethod -eq 'POST') {
                    $ms = New-Object System.IO.MemoryStream
                    $req.InputStream.CopyTo($ms)
                    $rawBytes = $ms.ToArray()
                    $ms.Dispose()

                    $jsonText = [System.Text.Encoding]::UTF8.GetString($rawBytes)
                    $null = ConvertFrom-Json -InputObject $jsonText

                    $tmpPath = "$ConfigPath.tmp"
                    [System.IO.File]::WriteAllText($tmpPath, $jsonText, (New-Object System.Text.UTF8Encoding($false)))
                    Move-Item -LiteralPath $tmpPath -Destination $ConfigPath -Force

                    $LiveState.configVersion = [int]$LiveState.configVersion + 1
                    $okBytes = [System.Text.Encoding]::UTF8.GetBytes(('{"ok":true,"path":"config.json","configVersion":' + $LiveState.configVersion + '}'))
                    Send-Bytes -Response $res -StatusCode 200 -ContentType 'application/json; charset=utf-8' -Bytes $okBytes
                    continue
                }
            }

            # Static file serving
            $relPath = if ($path -eq '/' -or [string]::IsNullOrEmpty($path)) { 'config.html' } elseif ($path -eq '/overlay' -or $path -eq '/overlay.html') { 'raccoon-cake-timer.html' } else { $path.TrimStart('/') }
            $relPath = [System.Uri]::UnescapeDataString($relPath) -replace '/', [System.IO.Path]::DirectorySeparatorChar
            $fullPath = [System.IO.Path]::GetFullPath((Join-Path $BaseDir $relPath))

            if (-not $fullPath.StartsWith($BaseDir, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
                $notFound = [System.Text.Encoding]::UTF8.GetBytes('Not Found')
                Send-Bytes -Response $res -StatusCode 404 -ContentType 'text/plain; charset=utf-8' -Bytes $notFound
                continue
            }

            $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
            $ctype = if ($MimeTypes.ContainsKey($ext)) { $MimeTypes[$ext] } else { 'application/octet-stream' }
            $fileBytes = [System.IO.File]::ReadAllBytes($fullPath)
            Send-Bytes -Response $res -StatusCode 200 -ContentType $ctype -Bytes $fileBytes
        } catch {
            try {
                $errBytes = [System.Text.Encoding]::UTF8.GetBytes(('{"ok":false,"error":"' + ($_.Exception.Message -replace '"', '\"') + '"}'))
                Send-Bytes -Response $res -StatusCode 500 -ContentType 'application/json; charset=utf-8' -Bytes $errBytes
            } catch {}
        }
    }
} finally {
    if ($listener.IsListening) { $listener.Stop() }
    $listener.Close()
}
