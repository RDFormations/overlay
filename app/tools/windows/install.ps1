# Installation de l'overlay CS2 sous Windows.
# Lancé par Installer.bat. On peut le relancer autant de fois qu'on veut :
# il garde ce qui est déjà rempli et ne change que ce que tu retapes.
# Compatible Windows PowerShell 5.1 (celui livré avec Windows).

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))  # dossier qui contient Installer.bat
$App = Join-Path $Root 'app'
$Utf8 = New-Object System.Text.UTF8Encoding($false)  # UTF-8 sans BOM

function Titre($t) { Write-Host ''; Write-Host "== $t ==" -ForegroundColor Yellow }
function Ok($t) { Write-Host "  OK  $t" -ForegroundColor Green }
function Info($t) { Write-Host "      $t" }
function Alerte($t) { Write-Host "  !!  $t" -ForegroundColor Red }
function Ecrire($chemin, $texte) { [System.IO.File]::WriteAllText($chemin, $texte, $Utf8) }

function Demander($question, $actuel, $secret) {
  $montre = $actuel
  if ($secret -and $actuel) { $montre = 'déjà rempli' }
  if ($montre) { $q = "$question [$montre, Entrée pour garder]" } else { $q = "$question [Entrée pour passer]" }
  $r = Read-Host "  $q"
  if ([string]::IsNullOrWhiteSpace($r)) { return $actuel }
  return $r.Trim()
}

function Version-Node {
  $v = $null
  try { $v = (& node -v) 2>$null } catch {}
  if ($v -match '^v(\d+)\.') { return [int]$Matches[1] }
  return 0
}

Write-Host ''
Write-Host '  OVERLAY CS2 - installation' -ForegroundColor Yellow
Write-Host "  Dossier : $Root"

# ---------- 1. Node.js ----------
Titre '1/6  Node.js'
$major = Version-Node
if ($major -ge 22) {
  Ok "Node.js $major déjà installé"
} else {
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    Info 'Installation de Node.js (LTS) avec winget. Windows peut demander une autorisation : accepte.'
    & winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
    $major = Version-Node
  }
  if ($major -ge 22) {
    Ok "Node.js $major installé"
  } else {
    Alerte "Node.js 22 ou plus est nécessaire et n'a pas pu être installé tout seul."
    Info 'La page de téléchargement va s ouvrir : prends la version LTS, installe-la, puis relance Installer.bat.'
    Start-Process 'https://nodejs.org/fr/download'
    exit 1
  }
}

# ---------- 2. Steam et CS2 ----------
Titre '2/6  Steam et CS2'
$steam = $null
try { $steam = (Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction Stop).SteamPath } catch {}
if (-not $steam) { $steam = Join-Path ${env:ProgramFiles(x86)} 'Steam' }
$steam = $steam -replace '/', '\'
if (Test-Path $steam) { Ok "Steam : $steam" } else { Alerte "Steam introuvable ($steam)" }

# Bibliothèques Steam (CS2 peut être sur un autre disque)
$libs = @($steam)
$vdf = Join-Path $steam 'steamapps\libraryfolders.vdf'
if (Test-Path $vdf) {
  foreach ($m in [regex]::Matches((Get-Content $vdf -Raw), '"path"\s+"([^"]+)"')) {
    $libs += ($m.Groups[1].Value -replace '\\\\', '\')
  }
}
$gsiDir = $null
foreach ($l in ($libs | Select-Object -Unique)) {
  $d = Join-Path $l 'steamapps\common\Counter-Strike Global Offensive\game\csgo\cfg'
  if (Test-Path $d) { $gsiDir = $d; break }
}
if ($gsiDir) { Ok "CS2 : $gsiDir" } else { Alerte 'Dossier de CS2 introuvable : le fichier GSI sera à copier à la main (voir README).' }

# Dossier des réglages CS2 du compte Steam utilisé en dernier
$cfgDir = $null
$steam64 = $null
$ud = Join-Path $steam 'userdata'
if (Test-Path $ud) {
  $cands = Get-ChildItem $ud -Directory -ErrorAction SilentlyContinue |
    Where-Object { Test-Path (Join-Path $_.FullName '730\local\cfg') } |
    Sort-Object { (Get-Item (Join-Path $_.FullName '730\local\cfg')).LastWriteTime } -Descending
  if ($cands) {
    $c = @($cands)[0]
    $cfgDir = (Join-Path $c.FullName '730\local\cfg') -replace '\\', '/'
    $steam64 = ([decimal]$c.Name + [decimal]76561197960265728).ToString()
    Ok "Réglages CS2 : $cfgDir"
    if (@($cands).Count -gt 1) { Info "Plusieurs comptes Steam trouvés : j'ai pris celui qui a joué à CS2 en dernier." }
  }
}

# ---------- 3. config.json ----------
Titre '3/6  Tes réglages (config.json)'
$cfgFile = Join-Path $App 'config.json'
if (Test-Path $cfgFile) {
  $cfg = (Get-Content $cfgFile -Raw -Encoding UTF8).TrimStart([char]0xFEFF) | ConvertFrom-Json
  Ok 'config.json existe déjà : on le complète'
} else {
  $cfg = (Get-Content (Join-Path $App 'config.example.json') -Raw -Encoding UTF8) | ConvertFrom-Json
}
# Champs absents d'un vieux config.json : on les ajoute
foreach ($k in 'gsiToken', 'twitchChannel', 'streamerName', 'faceitApiKey', 'leetifyApiKey', 'cs2CfgDir') {
  if (-not ($cfg.PSObject.Properties.Name -contains $k)) { $cfg | Add-Member -NotePropertyName $k -NotePropertyValue '' }
}
if (-not $cfg.obs) { $cfg | Add-Member -Force -NotePropertyName obs -NotePropertyValue ([pscustomobject]@{ url = 'ws://127.0.0.1:4455'; password = '' }) }
if (-not $cfg.streamlabs) { $cfg | Add-Member -Force -NotePropertyName streamlabs -NotePropertyValue ([pscustomobject]@{ url = 'ws://127.0.0.1:59650/api/websocket'; token = '' }) }
foreach ($o in @(@($cfg.obs, 'password'), @($cfg.streamlabs, 'token'))) {
  if (-not ($o[0].PSObject.Properties.Name -contains $o[1])) { $o[0] | Add-Member -NotePropertyName $o[1] -NotePropertyValue '' }
}
if (-not $cfg.gsiToken -or $cfg.gsiToken -like 'change-moi*') {
  $cfg.gsiToken = -join ((48..57) + (97..122) | Get-Random -Count 32 | ForEach-Object { [char]$_ })
}
if ($cfgDir -and (-not $cfg.cs2CfgDir -or $cfg.cs2CfgDir -like '*XXXXXXXX*')) { $cfg.cs2CfgDir = $cfgDir }

Info 'Tout est facultatif : Entrée pour passer. Relance Installer.bat plus tard pour changer.'
$cfg.twitchChannel = (Demander 'Ta chaîne Twitch (le pseudo)' $cfg.twitchChannel $false)
if ($cfg.twitchChannel) { $cfg.twitchChannel = $cfg.twitchChannel.ToLower() }
$cfg.streamerName = Demander 'Nom affiché sur le cadre cam' $cfg.streamerName $false
$cfg.faceitApiKey = Demander 'Clé API Faceit (developers.faceit.com, type Server side)' $cfg.faceitApiKey $true
$cfg.leetifyApiKey = Demander 'Clé API Leetify' $cfg.leetifyApiKey $true
$cfg.obs.password = Demander 'Mot de passe WebSocket OBS (si tu utilises OBS)' $cfg.obs.password $true
$cfg.streamlabs.token = Demander 'Jeton Contrôle à distance Streamlabs (si tu utilises Streamlabs)' $cfg.streamlabs.token $true

# ---------- Nightbot : mise en ligne du port 4178 ----------
Titre '4/6  Nightbot (mettre les commandes en ligne)'
if (-not $cfg.tunnel) { $cfg | Add-Member -Force -NotePropertyName tunnel -NotePropertyValue ([pscustomobject]@{ mode = 'aucun'; token = ''; url = ''; exe = '' }) }
foreach ($k in 'mode', 'token', 'url', 'exe') {
  if (-not ($cfg.tunnel.PSObject.Properties.Name -contains $k)) { $cfg.tunnel | Add-Member -NotePropertyName $k -NotePropertyValue '' }
}
if (-not $cfg.tunnel.mode) { $cfg.tunnel.mode = 'aucun' }
Info 'Nightbot est dans le cloud : il lui faut une adresse Internet pour lire tes stats.'
Info 'Seules les réponses Nightbot sont mises en ligne, rien d autre (ni le panneau, ni tes clés).'
Info '  1 = adresse FIXE avec ton domaine sur Cloudflare (recommandé, voir README)'
Info '  2 = adresse temporaire, sans compte (pour tester : elle change à chaque lancement)'
Info '  3 = pas de Nightbot / je m en occupe moi-même'
$actuel = @{ fixe = '1'; rapide = '2'; aucun = '3' }[$cfg.tunnel.mode]
$choix = Demander 'Ton choix (1, 2 ou 3)' $actuel $false
switch ($choix) {
  '1' { $cfg.tunnel.mode = 'fixe' }
  '2' { $cfg.tunnel.mode = 'rapide' }
  default { $cfg.tunnel.mode = 'aucun' }
}
if ($cfg.tunnel.mode -eq 'fixe') {
  Info 'Colle le token du tunnel (ou toute la commande « cloudflared ... install eyJ... » copiée depuis Cloudflare).'
  $t = Demander 'Token Cloudflare' $cfg.tunnel.token $true
  if ($t -match '(eyJ[A-Za-z0-9+/=_\-]+)') { $t = $Matches[1] }
  $cfg.tunnel.token = $t
  $u = Demander 'Adresse publique choisie dans Cloudflare (ex. nightbot.ton-domaine.fr)' $cfg.tunnel.url $false
  if ($u) { $u = $u.Trim().TrimEnd('/'); if ($u -notmatch '^https?://') { $u = "https://$u" } }
  $cfg.tunnel.url = $u
}
if ($cfg.tunnel.mode -ne 'aucun') {
  $cf = Get-Command cloudflared -ErrorAction SilentlyContinue
  $exe = $null
  if ($cf) { $exe = $cf.Source }
  foreach ($p in @("${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe", "$env:ProgramFiles\cloudflared\cloudflared.exe")) { if (-not $exe -and (Test-Path $p)) { $exe = $p } }
  if (-not $exe -and (Get-Command winget -ErrorAction SilentlyContinue)) {
    Info 'Installation de cloudflared (outil officiel Cloudflare) avec winget...'
    & winget install -e --id Cloudflare.cloudflared --accept-source-agreements --accept-package-agreements
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
    $cf = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($cf) { $exe = $cf.Source }
    foreach ($p in @("${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe", "$env:ProgramFiles\cloudflared\cloudflared.exe")) { if (-not $exe -and (Test-Path $p)) { $exe = $p } }
  }
  if ($exe) {
    $cfg.tunnel.exe = $exe
    Ok "cloudflared : $exe (l overlay le lance et l arrête tout seul)"
  } else {
    Alerte 'cloudflared n a pas pu être installé. Télécharge-le sur github.com/cloudflare/cloudflared/releases puis relance Installer.bat.'
  }
}

Ecrire $cfgFile ($cfg | ConvertTo-Json -Depth 5)
Ok 'config.json enregistré (il reste sur ton PC, jamais envoyé ailleurs)'

# ---------- 4. Fichier GSI pour CS2 ----------
Titre '5/6  Liaison avec CS2 (GSI)'
$gsiSrc = Get-Content (Join-Path $App 'cs2\gamestate_integration_overlay.cfg') -Raw -Encoding UTF8
$gsi = $gsiSrc -replace '"token"\s+"[^"]*"', ('"token" "' + $cfg.gsiToken + '"')
if ($gsiDir) {
  Ecrire (Join-Path $gsiDir 'gamestate_integration_overlay.cfg') $gsi
  Ok 'gamestate_integration_overlay.cfg copié dans CS2 (relance CS2 s il était ouvert)'
} else {
  $out = Join-Path $App 'gamestate_integration_overlay.cfg'
  Ecrire $out $gsi
  Alerte "Copie $out dans ...\Counter-Strike Global Offensive\game\csgo\cfg\"
}

# ---------- 5. Raccourcis ----------
Titre '6/6  Raccourcis'
$sh = New-Object -ComObject WScript.Shell
$lancer = Join-Path $Root 'Lancer.bat'
$lnk = $sh.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Overlay CS2.lnk'))
$lnk.TargetPath = $lancer
$lnk.WorkingDirectory = $Root
$lnk.IconLocation = "$env:SystemRoot\System32\shell32.dll,137"
$lnk.Save()
Ok 'Raccourci « Overlay CS2 » sur le Bureau'

$startup = Join-Path ([Environment]::GetFolderPath('Startup')) 'Overlay CS2.lnk'
$auto = Read-Host '  Lancer l overlay tout seul au démarrage de Windows ? (o/N)'
if ($auto -match '^[oOyY]') {
  $s = $sh.CreateShortcut($startup)
  $s.TargetPath = $lancer
  $s.Arguments = '--silencieux'
  $s.WorkingDirectory = $Root
  $s.WindowStyle = 7  # réduit
  $s.Save()
  Ok 'Démarrage automatique activé'
} elseif (Test-Path $startup) {
  Remove-Item $startup
  Ok 'Démarrage automatique retiré'
}

Write-Host ''
Write-Host '  C EST INSTALLÉ.' -ForegroundColor Green
Info 'Double-clique « Overlay CS2 » sur le Bureau. Le panneau s ouvre dans ton navigateur.'
Info 'Dans Streamlabs/OBS : ajoute une source Navigateur http://127.0.0.1:4177/overlay.html en 1920x1080.'
if ($steam64) { Info "Ton Steam64 (à mettre dans le panneau, onglet Comptes) : $steam64" }
Write-Host ''
