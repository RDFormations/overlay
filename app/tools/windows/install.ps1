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
Titre '1/5  Node.js'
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
Titre '2/5  Steam et CS2'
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
Titre '3/5  Fichier de réglages (config.json)'
$cfgFile = Join-Path $App 'config.json'
$sauvegardes = Join-Path $App 'data\backups\reglages'
$cfgAvant = $null
if (Test-Path $cfgFile) {
  $cfgAvant = Get-Content $cfgFile -Raw -Encoding UTF8
  try {
    $cfg = $cfgAvant.TrimStart([char]0xFEFF) | ConvertFrom-Json -ErrorAction Stop
  } catch {
    # Jamais écraser un config.json qu'on n'arrive pas à lire
    New-Item -ItemType Directory -Force -Path $sauvegardes | Out-Null
    Copy-Item $cfgFile (Join-Path $sauvegardes ('config-illisible-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.json'))
    Alerte "config.json est illisible : je n'y touche pas. Une copie est dans $sauvegardes."
    Alerte 'Corrige-le (ou renomme-le pour repartir de zéro), puis relance Installer.bat.'
    Read-Host 'Entrée pour fermer'
    exit 1
  }
  Ok 'config.json existe déjà : on le complète sans rien effacer'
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

# Dossier cfg du jeu : la page Configuration s'en sert pour réécrire le fichier GSI
if (-not ($cfg.PSObject.Properties.Name -contains 'cs2GsiDir')) { $cfg | Add-Member -NotePropertyName cs2GsiDir -NotePropertyValue '' }
if ($gsiDir -and (-not $cfg.cs2GsiDir -or -not (Test-Path $cfg.cs2GsiDir))) { $cfg.cs2GsiDir = $gsiDir }  # un dossier déjà choisi est gardé

$cfgTexte = $cfg | ConvertTo-Json -Depth 10
if ($cfgAvant -ne $null -and $cfgAvant -ne $cfgTexte) {
  # Copie de l'ancien config.json avant de le compléter
  New-Item -ItemType Directory -Force -Path $sauvegardes | Out-Null
  Copy-Item $cfgFile (Join-Path $sauvegardes ('config-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.json'))
  Info "Ancien config.json copié dans $sauvegardes"
}
if ($cfgAvant -ne $cfgTexte) { Ecrire $cfgFile $cfgTexte }
Ok 'config.json enregistré (il reste sur ton PC, jamais envoyé ailleurs)'

# ---------- 4. Fichier GSI pour CS2 ----------
Titre '4/5  Liaison avec CS2 (GSI)'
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
Titre '5/5  Raccourcis'
$sh = New-Object -ComObject WScript.Shell
$lancer = Join-Path $Root 'Lancer.bat'
$lnk = $sh.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Overlay CS2.lnk'))
$lnk.TargetPath = $lancer
$lnk.WorkingDirectory = $Root
$lnk.IconLocation = "$env:SystemRoot\System32\shell32.dll,137"
$lnk.Save()
Ok 'Raccourci « Overlay CS2 » sur le Bureau'

Info 'Démarrage automatique avec Windows : page Configuration, étape 7.'

Write-Host ''
Write-Host '  C EST INSTALLÉ.' -ForegroundColor Green
Info 'L overlay se lance et la page Configuration s ouvre dans ton navigateur :'
Info 'Twitch, clés Faceit/Leetify, Streamlabs (scènes créées automatiquement), Nightbot.'
Info 'Ensuite, lance-le avec le raccourci « Overlay CS2 » du Bureau.'
if ($steam64) { Info "Ton Steam64 (à mettre dans le panneau, onglet Comptes) : $steam64" }
Write-Host ''
Start-Process -FilePath $lancer -WorkingDirectory $Root
