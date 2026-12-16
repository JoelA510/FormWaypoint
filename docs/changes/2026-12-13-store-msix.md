# Prepare FormWaypoint for the Microsoft Store

Kind: FEATURE · Drawn up: 2026-12-13 · Owner: repository owner · Status: IN PROGRESS

## Why

Shippers need a Windows distribution path with a verifiable publisher and updates that
preserves local processing. The public downloads are independent of the Store.

## Behavior

- Today the desktop workflow produces an x64 executable and per-user NSIS installer.
- Package a reviewed build of that executable as an English (US) Windows 11 desktop MSIX.
  Store certification and manual publication are separate decisions.
- Preserve the direct channels, Tauri identifier, native commands, formats, warnings and
  local storage schema. Do not claim data portability between installations.

## Out of scope

No new runtime service, plugin, installer hook, elevation, migration or change to filing
logic. No changes to the direct release jobs. Milestone 3 remains open.

## Against the rules

Follow ADRs 0003 and 0005 on unverified output and 0011 on local output paths. Keep private
identity and reports outside Git. See ADR 0012 for the distribution decision. No departure
from the operating rules. Changes to a lockfile can trigger a direct build **on merge**.

## Design

Use the existing version stamp in an isolated source export. Check the executable's hash,
version and architecture before packaging. Derive logos from the app icon. Match the package
family to the reserved identity, inspect the unpacked inventory and compare every file.
Keep the sole restricted capability tied to the desktop process. Provide accessible text
instructions for setup, recovery and removal.

## Risks and rollback

Windows may redirect new profile files yet share existing ones. Test both installation orders
on snapshots with fake records. Stop on lost records, missing warnings or a broken prerequisite.
Restore the snapshot and keep the previous channel available. Withhold submission if package
identity, installed behavior or manual hold cannot be confirmed. Never recommend uninstall as
a data migration.

## Tasks

- [x] Check the release baseline and resolve blocking build advisories under the existing policy.
  Verify with a clean npm install, audit and the full suite.
- [x] Prove package checks reject invalid input and altered content with the Windows packaging test.
- [x] Verify public support and privacy pages signed out. Both returned the expected content.
- [ ] Confirm the final CI checks, including the Windows dependency advisory gate.
- [ ] Qualify the exact candidate on a disposable Windows client, including offline operation,
  coexistence, restart, recovery and certification kit results. These require an installed app.
- [ ] Verify the saved listing, processed identity, version and manual hold in Partner Center
  before a separately approved submission.

## Done when

The source and packaging checks pass, the installation matrix has evidence and the owner can
verify a certification receipt with publication held. No public release is part of this change.
