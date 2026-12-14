# Run with PowerShell 7 on Windows. The private identity record comes from Partner Center.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$IdentityFile,
    [Parameter(Mandatory)][string]$Executable,
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$ExpectedHash,
    [string]$Frontend = "$PSScriptRoot\..\..\dist",
    [Parameter(Mandatory)][string]$Output
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$makeAppx = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Windows Kits\10\bin\10.0.26100.0\x64\makeappx.exe'
if (!(Test-Path -LiteralPath $makeAppx -PathType Leaf)) { throw 'Windows SDK 10.0.26100.0 x64 is required.' }

. "$PSScriptRoot\PackageChecks.ps1"
$identity = Get-Content -LiteralPath $IdentityFile -Raw | ConvertFrom-Json
Assert-StoreIdentity $identity
$exe = Get-Item -LiteralPath $Executable
Assert-StoreExecutable $exe $ExpectedHash $identity.Version
$webHash = & node "$PSScriptRoot\..\check-web-assets.mjs" $Frontend $exe.FullName
if ($LASTEXITCODE -or $webHash -notmatch '^[0-9a-f]{64}$') { throw 'Store frontend verification failed.' }
if (Test-Path -LiteralPath $Output) { throw 'Use a new output directory for each run.' }
$root = (New-Item -ItemType Directory -Path $Output).FullName
$stage = Join-Path $root 'payload'
$assets = (New-Item -ItemType Directory -Path (Join-Path $stage 'Assets')).FullName
Copy-Item -LiteralPath $exe.FullName -Destination "$stage\FormWaypoint.exe"
Copy-Item -LiteralPath "$PSScriptRoot\..\..\LICENSE" -Destination "$stage\LICENSE.txt"

Add-Type -AssemblyName System.Drawing
$icon = [Drawing.Image]::FromFile((Resolve-Path -LiteralPath "$PSScriptRoot\..\..\src-tauri\icons\512x512.png").Path)
try {
    foreach ($size in 44, 50, 150) {
        $logo = [Drawing.Bitmap]::new($icon, $size, $size)
        try { $logo.Save("$assets\Logo$size.png", [Drawing.Imaging.ImageFormat]::Png) }
        finally { $logo.Dispose() }
    }
} finally { $icon.Dispose() }

$display = [Security.SecurityElement]::Escape($identity.PublisherDisplayName)
@"
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
 xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
 xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
 IgnorableNamespaces="uap rescap">
  <Identity Name="$($identity.Name)" Publisher="$($identity.Publisher)" Version="$($identity.Version)" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>FormWaypoint</DisplayName>
    <PublisherDisplayName>$display</PublisherDisplayName>
    <Logo>Assets\Logo50.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.22000.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Resources><Resource Language="en-US" /></Resources>
  <Applications>
    <Application Id="FormWaypoint" Executable="FormWaypoint.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="FormWaypoint" Description="Prepare export paperwork locally"
        BackgroundColor="transparent" Square44x44Logo="Assets\Logo44.png" Square150x150Logo="Assets\Logo150.png" />
    </Application>
  </Applications>
  <Capabilities><rescap:Capability Name="runFullTrust" /></Capabilities>
</Package>
"@ | Set-Content -LiteralPath "$stage\AppxManifest.xml" -Encoding utf8NoBOM

$package = Join-Path $root "FormWaypoint_$($identity.Version)_x64.msix"
$unpacked = Join-Path $root 'unpacked'
& $makeAppx pack /d $stage /p $package /no /h SHA256
if ($LASTEXITCODE) { throw "MakeAppx pack failed ($LASTEXITCODE)." }
& $makeAppx unpack /p $package /d $unpacked /no
if ($LASTEXITCODE) { throw "MakeAppx unpack failed ($LASTEXITCODE)." }
Assert-StoreContents $stage $unpacked $ExpectedHash $identity

# Record success only after the independent inventory and round-trip checks.
[ordered]@{
    package = [IO.Path]::GetFileName($package)
    sha256 = (Get-FileHash -LiteralPath $package).Hash
    executableSha256 = $ExpectedHash
    frontendSha256 = $webHash
    identity = $identity
    makeAppx = (Get-Item -LiteralPath $makeAppx).VersionInfo.FileVersion
    signed = $false
} | ConvertTo-Json | Set-Content -LiteralPath "$root\verified.json" -Encoding utf8NoBOM
