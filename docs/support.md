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
and reopen outputs, fetch a blank on request and check for commodity updates. It does not request
administrator elevation. See the [privacy policy](privacy.md).

## Save a carrier

These steps apply to versions with **Saved carriers**. Earlier versions may have
**Saved SLI links** or bundled forms. Existing saved links remain available when
the same local profile is used.

1. Open **Saved carriers**. Choose **Add carrier** if the editor is closed.
   Enter a name and choose a **Form source**. For pickup reference you can add a
   public HTTPS site or a phone number with 7 to 15 digits and an optional extension.
   **Open pickup site** uses your browser.
   FormWaypoint does not call, request pickup or send booking details.
2. For a link, use a public HTTPS address without credentials, query strings,
   fragments or private data. For a local blank, choose **Blank PDF on this machine**
   and **Choose carrier PDF**. Use a trusted original you have permission to use.
   Inspect every page for prior entries. Confirm it is blank before saving.
3. Choose **Save carrier**. A local blank stays in this profile. A link stores the
   address and any mapping without the PDF. Use **Edit** to update a carrier or
   **Remove** to forget it. Save up to 50 carriers, 2 MiB per PDF and 20 MiB of blanks
   in total, subject to available local storage.

## Map and review a form

For a custom SLI or bill of lading, supply the PDF in the carrier editor. For a link,
use **Choose PDF for mapping** with a downloaded original or **Fetch for mapping**
on desktop. Select the document type,
choose a **Shipment value** and match it to a **PDF text field**. On flat forms,
click where text starts or enter the page, left and bottom position and width in
PDF points measured from the lower left. Use **Add mapping** for each entry.
Check the labels on the page before saving. The two fixed SLI layouts keep their
own field rules.

Use an unencrypted, unrotated, uncropped PDF of up to 20 pages. Custom forms with
scripts, actions, attachments or XFA may be refused. The editor supports up to 100
non-overlapping mappings. A new revision needs fresh review. **Replace source** lets
you start again with a different original.

After loading your invoice, select **SLI or BOL — saved carrier or blank PDF**.
Choose **Use PDF** for a saved blank or **Fetch PDF** on desktop for a direct link.
For a redirect or a site requiring sign-in, choose **Open in browser**, download
the original and select **Use downloaded PDF**. To use a recognized original
without saving a carrier, select **Choose blank PDF**.

Confirm the form for this shipment. Resolve blocking checks. For a mapped form,
select **Preview SLI** or **Preview BOL**. Compare the preview and list of placed
values against your documents. Missing or oversized values can leave boxes blank.
Check printed defaults, units and service choices. After confirming the review,
save the draft and complete all remaining fields and signatures before use.
Text drawn on a flat PDF may require a PDF editor to change.

For Yusen Logistics, expand **Vantage shipping instructions** in **Generate**.
Use the offline guide alongside a confirmed booking. Check each value before copying
it into Vantage. Confirm routing, cargo, bill type and references, add any required
documents and submit there yourself. The guide has no portal connection.

## Try it offline

With the runtime and app already installed, close the app. On a test computer, disconnect
from the network and launch it again. Select a supported sample invoice, check the totals,
save an output and reopen it from History. For SLI or BOL output, keep your own original blank locally.
The optional Census check and link downloads need connectivity.
If it fails, verify the date of the installed dataset before continuing. This exercise
checks your workflow. It cannot measure every background connection.

## Protect your work before changing installations

1. Keep original inputs, signed documents, completed exports and item master files in
   protected storage. Check Downloads and the locations the app reports. Copy any item
   changes or diagnostics you need from app data. Open the copies to verify them.
2. Record important settings and corrections securely. In **Saved carriers**, choose
   **Export JSON**. Protect this file and keep your original blank PDFs separately.
   Settings include carrier names, links, pickup contacts, fingerprints and mappings.
   They exclude PDF bytes, shipment history and the exporter profile. To restore,
   choose **Import JSON** with a trusted file up to 1 MiB. Check the list and choose
   **Confirm import** to add carriers. Duplicate name and source pairs are rejected.
   For local blanks, use **Edit** and reattach the exact original. Check mappings
   before use. If another tab changed your carriers, reload before retrying.

   History links to files by path.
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
