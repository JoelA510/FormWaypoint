# Exercise the real SDK with a synthetic identity. Never install or upload this test package.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Executable, [Parameter(Mandatory)][string]$Output, [string]$Frontend = "$PSScriptRoot\..\..\dist")
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\PackageChecks.ps1"
& node "$PSScriptRoot\..\test-web-assets.mjs"
if ($LASTEXITCODE) { throw 'Web inventory negative controls failed.' }

function Assert-Rejected([string]$Reason, [scriptblock]$Action) {
    try { & $Action }
    catch {
        if ($_.Exception.Message -notlike "$Reason*") { throw }
        Write-Host "Rejected as expected: $Reason"
        return
    }
    throw "Check accepted a planted defect ($Reason)."
}

$exe = Get-Item -LiteralPath $Executable
$hash = (Get-FileHash -LiteralPath $exe.FullName).Hash
$record = @{
    Name = 'Example.FormWaypoint'
    Publisher = 'CN=00000000-0000-0000-0000-000000000001'
    PublisherDisplayName = 'Example & Test'
    PackageFamilyName = 'Example.FormWaypoint_r4vgwd59xmk72'
    Version = "$($exe.VersionInfo.ProductVersion).0"
    PreviousVersion = '0.0.0.0'
}
$bad = $record.Clone()
$bad.Name = 'Example.Other'
Assert-Rejected 'Expected a FormWaypoint' { Assert-StoreIdentity $bad }
$bad = $record.Clone()
$bad.Publisher = 'CN=00000000-0000-0000-0000-000000000002'
Assert-Rejected 'Package family' { Assert-StoreIdentity $bad }
$bad = $record.Clone()
$bad.Version = '1.0.65536.0'
Assert-Rejected 'Invalid Windows version' { Assert-StoreIdentity $bad }
$bad.Version = '1.0.7.1'
Assert-Rejected 'Store version' { Assert-StoreIdentity $bad }
$bad.Version = $bad.PreviousVersion = $record.Version
Assert-Rejected 'Store version' { Assert-StoreIdentity $bad }
Assert-Rejected 'Executable hash' { Assert-StoreExecutable $exe ('0' * 64) $record.Version }
Assert-Rejected 'Expected the FormWaypoint' { Assert-StoreExecutable $exe $hash '0.0.0.0' }

if (Test-Path -LiteralPath $Output) { throw 'Test output must be new.' }
$root = (New-Item -ItemType Directory -Path $Output).FullName
$record | ConvertTo-Json | Set-Content -LiteralPath "$root\synthetic.json"
& "$PSScriptRoot\New-StorePackage.ps1" -IdentityFile "$root\synthetic.json" -Executable $exe.FullName -ExpectedHash $hash -Frontend $Frontend -Output "$root\fixture"
$receipt = Get-Content -LiteralPath "$root\fixture\verified.json" -Raw | ConvertFrom-Json
if ($receipt.sha256 -ne (Get-FileHash -LiteralPath "$root\fixture\$($receipt.package)").Hash) { throw 'Wrong package digest.' }

# Corrupt disposable copies only. Alter both manifests to challenge the policy even when their bytes agree.
$stage = "$root\staged-copy"
Copy-Item -LiteralPath "$root\fixture\payload" -Destination $stage -Recurse
$copy = "$root\damaged"
Copy-Item -LiteralPath "$root\fixture\unpacked" -Destination $copy -Recurse
$verify = { Assert-StoreContents $stage $copy $hash $record }
& $verify
Assert-Rejected 'Packaged hash' { Assert-StoreContents $stage $copy ('0' * 64) $record }
$wrong = $record.Clone()
$wrong.PublisherDisplayName = 'Another publisher'
Assert-Rejected 'Unexpected manifest' { Assert-StoreContents $stage $copy $hash $wrong }
$logo = "$copy\Assets\Logo44.png"
Add-Content -LiteralPath $logo -Value 'changed'
Assert-Rejected 'Changed payload file Assets\Logo44.png' $verify
Copy-Item -LiteralPath "$stage\Assets\Logo44.png" -Destination $logo
$manifest = (Get-Content -LiteralPath "$copy\AppxManifest.xml" -Raw).Replace('runFullTrust', 'other')
foreach ($dir in $stage, $copy) { Set-Content -LiteralPath "$dir\AppxManifest.xml" -Value $manifest }
Assert-Rejected 'Unexpected manifest' $verify
$binary = "$copy\FormWaypoint.exe"
$bytes = [IO.File]::ReadAllBytes($binary)
$machine = [BitConverter]::ToInt32($bytes, 0x3c) + 4
$bytes[$machine] = 0x4c
$bytes[$machine + 1] = 0x01
[IO.File]::WriteAllBytes($binary, $bytes)
Assert-Rejected 'Expected an x64 PE' { Assert-StoreExecutable (Get-Item $binary) (Get-FileHash $binary).Hash $record.Version }
Assert-Rejected 'Changed payload file FormWaypoint.exe' $verify
Set-Content -LiteralPath "$copy\extra.txt" -Value 'unexpected'
Assert-Rejected 'Unexpected or missing' $verify
Write-Host 'Store packaging checks passed.'
