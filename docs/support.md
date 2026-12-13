# FormWaypoint support

[Report a problem or ask a question](https://github.com/JoelA510/FormWaypoint/issues/new).
GitHub issues are public. Include your app version, Windows version, installation method,
what you did and what you expected. Use invented examples. Leave out documents, identifiers,
addresses, screenshots of real work and unedited diagnostic files. For a security concern
use [private reporting](https://github.com/JoelA510/FormWaypoint/security/advisories/new).

## Install and update

FormWaypoint prepares paperwork for human review. Check every output before use.
Dangerous goods guidance is unverified. The built-in references are dated 2026 and the
app warns from January 1, 2027. Have a qualified person verify current requirements.

- **Direct Windows downloads.** Use the [project release page](https://github.com/JoelA510/FormWaypoint/releases).
  The installer works per Windows user. The portable version runs directly. Both are x64.
  The two version 1.0.6 downloads are unsigned. A matching SHA-256 checks bytes against a
  published digest. It cannot establish publisher identity. Respect Windows security warnings.
- **Microsoft Store channel.** The package targets Windows 11 x64. This guide does not
  announce availability. For a Store installation use the Store Library for updates.
  Microsoft signs Store-distributed MSIX packages. That signature does not cover a separate
  EXE. Avoid sideloading unsigned builds or trusting a test certificate.
- **Runtime.** Windows 11 normally includes the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).
  If launch fails, check that it is present and up to date. Ask your administrator for help
  on a managed computer. A PDF reader or spreadsheet viewer is useful for reviewing and
  printing exports.

The Store package runs a desktop program with the permissions of your signed-in account.
Windows allows it to reach files your account can access beyond those you select, start a
viewer and connect to the network. It uses these permissions to store local records, save
and reopen outputs, and check for commodity updates on request. It does not request
administrator elevation. See the [privacy policy](privacy.md).

## Try it offline

With the runtime and app already installed, close the app. On a test computer, disconnect
from the network and launch it again. Select a supported sample invoice, check the totals,
save an output and reopen it from History. The optional Census check needs connectivity.
If it fails, verify the date of the installed dataset before continuing. This exercise
checks your workflow. It cannot measure every background connection.

## Protect your work before changing installations

1. Keep original inputs, signed documents, completed exports and item master files in
   protected storage. Check Downloads and the locations the app reports. Copy any item
   changes or diagnostics you need from app data. Open the copies to verify them.
2. Record important settings and corrections securely. History links to files by path.
   Moving a file can break **Open**. Restore the original path or open your saved copy
   in its viewer. Re-importing a source workbook does not recreate the full history.
3. Close the app and have your backup administrator verify a restorable profile snapshot
   before removing or replacing it. The browser keeps data per site and profile. The
   desktop uses WebView2 storage and app data under the identifier
   `com.formwaypoint.app`. Windows may redirect packaged files to per-user package
   storage or share existing files with a direct installation. Avoid running both
   simultaneously. There is no supported full database export or automatic migration.
4. Keep your working installation and backup until recovery has been demonstrated on
   a disposable copy. If a switch fails, stop writing data and restore the known working
   snapshot with its original application. Reinstalling alone cannot recover records.

## Removal and troubleshooting

For an installed copy, use **Settings → Apps → Installed apps** and identify the correct
channel before uninstalling. For a portable copy, close it and remove only that executable.
Uninstall, reset or browser storage removal can erase a profile. External downloads and
shared files may remain. Review them separately after meeting your retention obligations.

If a form is blocked, review the reported document and missing inputs. Check for missing
pages or unsupported layouts. A cancelled or failed export should be checked in the output
folder before retrying. Repeated saves can create numbered copies. **Export diagnostics**
creates a local report. Review it privately and reproduce problems with synthetic data
before contacting support.
