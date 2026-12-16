# Windows Store release procedure

This is a separate distribution channel. Source changes and MSIX builds grant no authority
to reserve names, upload, save declarations, submit, merge or publish. Keep identity records,
artifacts, screenshots, test certificates, reports and dashboard links outside the repository.
See [ADR 0012](adr/0012-store-msix.md), [support](support.md) and [privacy](privacy.md).

## Build from a reviewed commit

Use a fresh checkout on Windows with Node 24, the npm version from package.json, the pinned
Rust toolchain, PowerShell 7.4 or later and Windows SDK 10.0.26100.0. Use the release build
environment without local dotenv files or unexpected Vite inputs. Record the commit, tools,
audit and checks in the private release folder. Run `npm ci`, `npm run check` and
`npm audit --audit-level=high`. In src-tauri run `cargo fmt --check`,
`cargo clippy --locked --all-targets -- -D warnings` and `cargo test --locked`.
Review all CI results, including Rust advisories. Do not ship with a missing gate.

Use the existing desktop stamp in a disposable export. The numeric argument is the desired
patch plus 51. For example, 59 sets 1.0.8 on the 1.0 line. This is a local input and does
not dispatch a desktop job. Stop at any failed command.

```powershell
git archive -o "$release\source.tar" HEAD
New-Item -ItemType Directory -Path "$release\source"
tar -xf "$release\source.tar" -C "$release\source"
Push-Location "$release\source"
node scripts/stamp-desktop-version.mjs 59
npm ci
.\node_modules\.bin\tauri.cmd build --no-bundle --ci -- --locked
Copy-Item -LiteralPath src-tauri\target\release\FormWaypoint.exe -Destination "$release\FormWaypoint.exe"
Get-FileHash -LiteralPath "$release\FormWaypoint.exe"
Pop-Location
```

Keep the compiler's `tauri-codegen-assets` directory beside the build through packaging.
The string scan can set aside compressed bytes only after exact comparison to scanned
frontend content. Without those files, it scans raw bytes including compressed data.

Record the SHA-256 in the build receipt. Test that exact file. Never infer its digest from
another build, installer or a matching version. This procedure fixes the inputs, without
assuming identical timestamps or byte-for-byte reproducibility between builds.

Use the Windows SDK for Windows Store Apps Tools component in addition to Signing Tools
and WACK. Confirm that the matching x64 `appxpackaging.dll` is beside SignTool. A
missing DLL can make SignTool reject an otherwise valid MSIX as unrecognized.

The web check records a digest of the frontend assets in a marker filename embedded
by Tauri. Keep that exact dist tree with the executable. Packaging rechecks the files
and requires that marker in the binary. Run the installed tests on this same payload.

## Check the identity and package

Check the active publisher, all products including hidden ones, reservations, submissions and
flights. Use only the FormWaypoint identity shown in Product identity. Confirm the owner's
rights to the name and bundled third-party materials. Exclude original blanks and links.
Obtain authorization before reserving a name. Record these six strings in a private JSON file.

| Key | Value to verify |
| --- | --- |
| Name | Package/Identity/Name |
| Publisher | Package/Identity/Publisher, including the CN prefix |
| PublisherDisplayName | Exact publisher display name |
| PackageFamilyName | Full package family name |
| Version | Executable product version with a fourth component of zero |
| PreviousVersion | Highest prior Store or flight version, or 0.0.0.0 for a confirmed new product |

[Microsoft reserves the fourth component](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/package-version-numbering).
Compare the record manually with the dashboard. Family consistency alone cannot verify the
owner or display name. Set `$release` to the absolute private directory and `$testedHash`
to the independently recorded executable SHA-256. Start with new output directories.

```powershell
.\scripts\store\Test-StorePackage.ps1 -Frontend "$release\source\dist" -Executable "$release\FormWaypoint.exe" -Output "$release\lab"
.\scripts\store\New-StorePackage.ps1 -IdentityFile "$release\identity.json" -Frontend "$release\source\dist" -Executable "$release\FormWaypoint.exe" -ExpectedHash $testedHash -Output "$release\candidate"
```

The test deliberately damages copies. Never upload a lab artifact. The candidate must have a
verified.json receipt and a matching package hash. Inspect the unpacked manifest, English
resources and logos, file list, executable hash, x64 architecture, WebView2 prerequisite,
Windows 11 desktop minimum and sole runFullTrust capability. Keep the unsigned candidate
unchanged for Store signing. Sign only a separate lab copy inside a disposable client.
Never add a test certificate to a working PC or distribute a lab signature.

## Qualify an installed copy

Use a fresh Windows 11 x64 client snapshot, a second Windows account and invented documents.
Record the OS, runtime version, app version and hashes. Verify the installed executable
against the original. Keep the following results separately for the predecessor and candidate.

| Exercise | Evidence required |
| --- | --- |
| Install and launch | Clean launch, user scope, missing-runtime behavior in a separate image, recovery, readable layout at display scaling, keyboard focus and theme |
| Workflows | Synthetic CIPL totals, a blocked document, correction and cancel, both fixed SLI layouts, two duplicate workbook saves, item import and export, unverified DG notice, viewer and print preview, restart and reopen outputs |
| Saved carriers | Upgrade earlier links, save a local blank, restart offline and reuse it. Verify pickup phone display and explicit pickup navigation, desktop Fetch PDF, browser fallback, confirmed JSON import without PDF bytes, matching reattachment, changed revision refusal, stale edits, removal and clearing |
| Mapped documents | Check the DHL US SLI and R+L straight BOL originals privately against synthetic drafts. Verify both custom text fields and flat positions, omissions, signature blanks, service and charge defaults, preview confirmation and History. Exercise the offline Yusen Vantage guide without submitting anything |
| Storage | Locate WebView2 and app data, Downloads and logs under each account. Exercise direct-first and Store-first installation, upgrade, removal in each order and rollback by restoring the snapshot. Verify original records and files after each step |
| Disconnection | Establish a positive control with a known request, disconnect the guest before first launch and record launch and export separately. Check failed refresh and later recovery. Separate Windows and WebView2 activity from app requests. Missing capture or a missed control is inconclusive |
| Certification | Run the [Windows App Certification Kit](https://learn.microsoft.com/en-us/windows/uwp/debug-test-perf/windows-app-certification-kit) against the installed package. Retain original XML and HTML, mandatory and optional results, warnings and skips. Verify automation failures interactively. Repeat after changes |

Changing carrier behavior requires a new build, hashes and installed qualification.
Keep approved test originals and outputs bearing third-party artwork private. Exclude
them and saved profiles from Store packages, reviewer attachments and listing images.
Use a synthetic blank for reviewer mapping exercises. Verify carrier JSON and original
blanks separately during profile recovery. JSON alone cannot restore local attachments.

Capture real screenshots of the installed build using only synthetic data. Inspect legibility
and privacy at the [Store sizes](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/screenshots-and-images).
Check that privacy and support links work without a login. Provide reproducible private
review instructions. Never present a browser or server test as installed client evidence.

## Certification and recovery

Obtain separate approvals for saving the draft and uploading, age-rating declarations and
certification. Review free pricing, markets, audience, English (US) listing, requirements,
permissions, notices and processed package identity. Save and reload **Don't publish this
submission until I select Publish now** under [Submission options](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/manage-submission-options).
The default can publish automatically. Stop if the hold cannot be verified or a material risk
remains unresolved. After submission record the dashboard status, reference, hold and date.

- For a rejection, preserve the report, diagnose it and requalify every replacement.
- For approval, keep the hold until the owner explicitly authorizes publication.
- After an authorized release, check the public link, Store-delivered signature, clean install,
  upgrade and recovery. Keep the direct downloads available with their own signature status.
- If something fails, stop distribution work and preserve the last working build and profile
  snapshot. A lower version is not a Store update. Rebuild a reviewed fix at a higher version.
