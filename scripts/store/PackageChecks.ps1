# Package family suffix: first 64 bits of SHA-256 over UTF-16LE, encoded in Windows base32.
function Get-StorePublisherId([string]$Publisher) {
    $digest = [Security.Cryptography.SHA256]::HashData([Text.Encoding]::Unicode.GetBytes($Publisher))
    $bits = (-join ($digest[0..7] | ForEach-Object { [Convert]::ToString($_, 2).PadLeft(8, '0') })) + '0'
    $alphabet = '0123456789abcdefghjkmnpqrstvwxyz'
    -join (0..12 | ForEach-Object { $alphabet[[Convert]::ToInt32($bits.Substring(5 * $_, 5), 2)] })
}

function Assert-StoreIdentity($Identity) {
    if ($Identity.Name -isnot [string] -or $Identity.Publisher -isnot [string] -or
        $Identity.PackageFamilyName -isnot [string] -or
        $Identity.Name -cnotmatch '^[A-Za-z0-9.-]{1,37}\.FormWaypoint\z' -or
        $Identity.Publisher -cnotmatch '^CN=[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}\z' -or
        $Identity.PublisherDisplayName -isnot [string] -or [string]::IsNullOrWhiteSpace($Identity.PublisherDisplayName)) {
        throw 'Expected a FormWaypoint Store name, publisher CN and publisher display name.'
    }
    $family = $Identity.Name + '_' + (Get-StorePublisherId $Identity.Publisher)
    if ($Identity.PackageFamilyName -cne $family) { throw 'Package family does not match Name and Publisher.' }
    foreach ($version in $Identity.Version, $Identity.PreviousVersion) {
        if ($version -isnot [string] -or $version -cnotmatch '^(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){3}\z' -or
            $version.Split('.').Where({ [int]$_ -gt 65535 }).Count) {
            throw 'Invalid Windows version.'
        }
    }
    $next = [version]$Identity.Version
    if (!$next.Major -or $next.Revision -or $next -le [version]$Identity.PreviousVersion) {
        throw 'Store version must increase, start above zero and end in .0.'
    }
}

function Assert-StoreExecutable([IO.FileInfo]$File, [string]$ExpectedHash, [string]$Version) {
    if ((Get-FileHash -LiteralPath $File.FullName).Hash -ne $ExpectedHash) { throw 'Executable hash mismatch.' }
    if ($File.Name -ne 'FormWaypoint.exe' -or $File.VersionInfo.ProductName -cne 'FormWaypoint' -or
        "$($File.VersionInfo.ProductVersion).0" -cne $Version -or "$($File.VersionInfo.FileVersion).0" -cne $Version) {
        throw 'Expected the FormWaypoint executable with matching product and file versions.'
    }
    $reader = [IO.BinaryReader]::new($File.OpenRead())
    try {
        if ($reader.ReadUInt16() -ne 0x5a4d) { throw 'Expected a Windows executable.' }
        $reader.BaseStream.Position = 0x3c
        $reader.BaseStream.Position = $reader.ReadUInt32()
        if ($reader.ReadUInt32() -ne 0x4550 -or $reader.ReadUInt16() -ne 0x8664) { throw 'Expected an x64 PE.' }
    } finally { $reader.Dispose() }
}

function Assert-StoreContents($Stage, $Unpacked, $ExpectedHash, $Identity) {
    $files = 'AppxManifest.xml', 'FormWaypoint.exe', 'LICENSE.txt', 'Assets\Logo44.png', 'Assets\Logo50.png', 'Assets\Logo150.png'
    $actual = Get-ChildItem -LiteralPath $Unpacked -Recurse -File -Force |
        ForEach-Object { [IO.Path]::GetRelativePath($Unpacked, $_.FullName) }
    # MakeAppx emits the block map during packing and includes it when unpacking.
    if (Compare-Object ($files + 'AppxBlockMap.xml') @($actual) -CaseSensitive) { throw 'Unexpected or missing package files.' }
    foreach ($file in $files) {
        $hash = (Get-FileHash -LiteralPath (Join-Path $Stage $file)).Hash
        if ((Get-FileHash -LiteralPath (Join-Path $Unpacked $file)).Hash -ne $hash) { throw "Changed payload file $file." }
    }
    if ((Get-FileHash -LiteralPath "$Unpacked\FormWaypoint.exe").Hash -ne $ExpectedHash) { throw 'Packaged hash mismatch.' }
    [xml]$manifest = Get-Content -LiteralPath "$Unpacked\AppxManifest.xml" -Raw
    $package = $manifest.Package
    $app = $package.Applications.Application
    $visual = $app.VisualElements
    if ($package.Identity.Name -cne $Identity.Name -or $package.Identity.Publisher -cne $Identity.Publisher -or
        $package.Identity.Version -cne $Identity.Version -or $package.Identity.ProcessorArchitecture -cne 'x64' -or
        $package.Properties.PublisherDisplayName -cne $Identity.PublisherDisplayName -or
        $package.Properties.DisplayName -cne 'FormWaypoint' -or $package.Resources.Resource.Language -cne 'en-US' -or
        $package.Dependencies.TargetDeviceFamily.Name -cne 'Windows.Desktop' -or
        $package.Dependencies.TargetDeviceFamily.MinVersion -cne '10.0.22000.0' -or
        $package.Properties.Logo -cne 'Assets\Logo50.png' -or $visual.DisplayName -cne 'FormWaypoint' -or
        $visual.Square44x44Logo -cne 'Assets\Logo44.png' -or $visual.Square150x150Logo -cne 'Assets\Logo150.png' -or
        $package.Applications.ChildNodes.Count -ne 1 -or $app.Id -cne 'FormWaypoint' -or
        $app.Executable -cne 'FormWaypoint.exe' -or
        $app.EntryPoint -cne 'Windows.FullTrustApplication' -or $package.Capabilities.ChildNodes.Count -ne 1 -or
        $package.Capabilities.Capability.Name -cne 'runFullTrust') { throw 'Unexpected manifest or capabilities.' }
}
