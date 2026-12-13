# 0012. Package the Windows desktop executable as an MSIX for Store qualification

- **Status:** Accepted for engineering and testing
- **Date:** 2026-12-13
- **Deciders:** Repository owner, with packaging choices delegated to the release engineer
- **Applies to:** The additional Windows Store channel only

## Context

The desktop app embeds its interface and templates, reads and writes local files and uses
WebView2. The public x64 builds of 1.0.6 have no Authenticode signature. This project has no
budget for a signing service. Existing users must retain access to their direct downloads.

## Decision

Package the x64 Tauri executable with the Windows SDK for Windows 11 desktop, where
[Evergreen WebView2 ships with the OS](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution).
Use a distinct Store identity, preserving the Tauri identifier. Require only
[runFullTrust](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/app-capability-declarations)
for a normal desktop process. A move to AppContainer would require separate design and
testing of WebView2 storage, outputs, the default viewer and the optional Census check.

## Alternatives considered

- The [EXE channel](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/app-package-requirements)
  would require publisher-signed binaries and separate installer hosting and updates.
- A hosted PWA would depend on an origin, a separate browser profile and new provisions
  for offline launch. It would lose the existing native save, reopen and refresh commands.

## Consequences

[Store signing](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)
and Store updates apply to this channel alone. Windows 10 and other architectures are
outside this initial Store target. The existing direct channels keep their current scope.
A package family becomes part of the update and data lifecycle. Windows may redirect new
AppData files while using existing files in place. Treat coexistence and removal as release
risks until tested. Changing the family, OS floor or trust model requires a fresh review.

## Verification

Follow the [packaging and installed test procedure](../store-release.md). Check the
installed bytes, retained records and ability to reopen exports on a disposable client.
Keep publication manual regardless of certification outcome.
