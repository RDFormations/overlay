# Titre en cours dans Spotify, lu dans la session multimédia de Windows (celle des touches lecture/pause).
# Spotify, et le navigateur seulement si le streamer l'a activé (Windows ne dit pas de quel site vient la vidéo).
# Ce qui joue passe avant ce qui est en pause ; à égalité, Spotify d'abord.
# Une ligne par changement : JSON en UTF-8 puis base64 (la console Windows abîme les accents).
$ErrorActionPreference = 'SilentlyContinue'
$parentId = __PID__
$useSpotify = __SPOTIFY__
$useBrowser = __BROWSER__
# 308046B0AF4A39CB : identifiant de Firefox dans Windows
$browsers = 'chrome|msedge|firefox|308046B0AF4A39CB|brave|opera|vivaldi'
function Send($o) {
  $json = $o | ConvertTo-Json -Compress
  [Console]::Out.WriteLine([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)))
  [Console]::Out.Flush()
}
$asTask = $null
function Wait-Op($op, $type) {
  $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
  if (-not $t.Wait(4000)) { throw 'delai' }
  return $t.Result
}
$manager = $null
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime -ErrorAction Stop
  $managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
  $streamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $inputType = [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
  $manager = Wait-Op ($managerType::RequestAsync()) $managerType
} catch { $manager = $null }

function Read-Cover($props) {
  try {
    if (-not $props.Thumbnail) { return '' }
    $ras = Wait-Op ($props.Thumbnail.OpenReadAsync()) $streamType
    $open = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@($inputType))
    $in = $open.Invoke($null, @($ras))
    $mem = New-Object System.IO.MemoryStream
    $in.CopyTo($mem)
    $in.Dispose()
    if ($mem.Length -gt 2000000) { return '' }
    return [Convert]::ToBase64String($mem.ToArray())
  } catch { return '' }
}

# Secours : le titre de la fenêtre de Spotify, « Artiste - Titre » pendant la lecture
function Read-Window {
  $w = Get-Process -Name Spotify | Where-Object { $_.MainWindowTitle } | Select-Object -First 1
  if (-not $w) { return @{ open = $false } }
  $i = $w.MainWindowTitle.IndexOf(' - ')
  if ($i -le 0) { return @{ open = $true; playing = $false } }
  return @{ open = $true; playing = $true; artist = $w.MainWindowTitle.Substring(0, $i); title = $w.MainWindowTitle.Substring($i + 3) }
}

$lastSig = $null; $lastTrack = $null; $lastCover = ''; $age = 0
while ($true) {
  if (-not (Get-Process -Id $parentId)) { exit }
  $o = $null; $props = $null
  if ($manager) {
    try {
      $s = $null; $source = 'spotify'; $best = 9
      foreach ($x in $manager.GetSessions()) {
        $id = [string]$x.SourceAppUserModelId
        $isSpotify = $id -match 'spotify'
        if ($isSpotify) { if (-not $useSpotify) { continue } } elseif (-not $useBrowser -or $id -notmatch $browsers) { continue }
        $rank = 0
        if ([string]$x.GetPlaybackInfo().PlaybackStatus -ne 'Playing') { $rank += 2 }
        if (-not $isSpotify) { $rank += 1 }
        if ($rank -lt $best) { $best = $rank; $s = $x; $source = $(if ($isSpotify) { 'spotify' } else { 'navigateur' }) }
      }
      if ($s) {
        $props = Wait-Op ($s.TryGetMediaPropertiesAsync()) $propsType
        $o = @{ open = $true; playing = ([string]$s.GetPlaybackInfo().PlaybackStatus -eq 'Playing'); title = [string]$props.Title; artist = [string]$props.Artist; album = [string]$props.AlbumTitle; source = $source }
        $tl = $s.GetTimelineProperties()
        if ($tl -and $tl.EndTime.TotalMilliseconds -gt 0) {
          $o.duration = [long]$tl.EndTime.TotalMilliseconds
          $o.position = [long]$tl.Position.TotalMilliseconds
          $o.at = $tl.LastUpdatedTime.ToUnixTimeMilliseconds()
        }
      }
    } catch { $o = $null; $props = $null }
  }
  if (-not $o -or -not $o.title) {
    $props = $null
    if ($useSpotify) { $o = Read-Window } else { $o = @{ open = $false } }
  }
  $track = "$($o.title)|$($o.artist)"
  if ($track -ne $lastTrack) { $lastTrack = $track; $age = 0; $lastCover = '' }
  $sig = "$track|$($o.open)|$($o.playing)|$($o.position)|$($o.duration)|$($o.at)"
  # La pochette arrive souvent après le titre : on la relit pendant quelques secondes
  $cover = $null
  if ($props -and $age -lt 5) {
    $c = Read-Cover $props
    if ($c -and $c -ne $lastCover) { $lastCover = $c; $cover = $c }
  }
  $age++
  if ($sig -ne $lastSig -or $cover) {
    $lastSig = $sig
    if ($cover) { $o.cover = $cover }
    Send $o
  }
  Start-Sleep -Milliseconds 1000
}
