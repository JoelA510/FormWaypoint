# FormWaypoint privacy policy

Updated December 15, 2026 · Windows desktop and browser versions

FormWaypoint reads the files you choose and the values you enter to prepare shipment
paperwork. You can use the app without a FormWaypoint account. The publisher does not
receive your documents, saved records or diagnostics through the app. The app has no
advertising, analytics service or remote backup.

## What stays on the device

- **Files and previews.** The app reads selected invoices, packing lists, blank forms and
  item workbooks into memory. It parses, checks and previews them locally. Starting over
  clears the active draft. Saved information, including intentionally saved local blanks,
  can remain after the draft closes.
- **Saved carriers.** Versions with this feature store names, public form links or copies
  of local PDFs, optional pickup sites or phone numbers, mappings and PDF fingerprints
  in your local profile. Check each page before saving a blank. A PDF may contain prior
  entries, hidden data or metadata. The whole file is retained if you save it as a local
  source. Choosing a file for a single shipment or mapping a public link does not save
  a copy of that PDF in the carrier list.
- **Saved records.** The local database can include exporter and signer details, tax and
  consignee identifiers, addresses, item data, overrides and approvers, shipment lines,
  checks, settings and dangerous goods answers. History can include source names,
  destinations, totals and the names and locations of exported documents. Preferences
  and the latest Census check are also saved locally.
- **Output files.** The desktop app normally writes forms, checklists, spreadsheets
  and exported settings and diagnostics to Downloads. If Windows cannot locate that folder the app
  can use its data folder. Item update reports, updated commodity data and change logs
  can reside in the app data folder. The browser uses its download settings.
- **Settings and clipboard.** Exported carrier JSON contains names, links, pickup contacts,
  fingerprints and mappings. It excludes PDFs and shipment records. Check imported
  settings and protect exported copies. The offline Vantage guide copies a value to the
  system clipboard when you choose **Copy**. Clipboard history or sync may retain or
  share it depending on device settings.
- **Errors.** The app can keep the latest 200 errors in local browser or WebView2 storage.
  Messages and stack traces can contain file paths, entered values or document text.
  Export diagnostics creates a local file that also includes version, workflow context
  and browser information. Review and redact it before sharing.

FormWaypoint relies on your operating system and browser profile for access controls.
It does not add a separate password or encrypt the records itself. Use a protected account
and approved storage. People with access to your profile or files may be able to read them.
Your device, viewer or browser may keep caches, temporary copies and recent-file entries.

## Connections and other services

Choosing **Check for a new revision** in the desktop app requests a public commodity
file from the [U.S. Census Bureau](https://www.census.gov/foreign-trade/aes/documentlibrary/concordance/expaes.txt).
The request does not include your shipment. The service and any network proxy may see
connection details such as your IP address, request time and headers. You can skip this
check and use the installed data, subject to the date shown in the app.

New carrier lists start empty. Saving or importing a link makes no request to its site.
On desktop, explicitly fetching a PDF for mapping or a shipment requests the chosen URL.
The site receives the URL path, connection information such as your IP address and request
headers. The app attaches no shipment details, label, browser cookies or account credentials.
Use only public addresses without private data. You can supply a local PDF offline.
**Open in browser** and **Open pickup site** hand a link to your browser, which may
use cookies, redirects, download history and its own privacy settings. FormWaypoint
does not submit pickup requests or send instructions to a carrier portal. Information
you enter or paste there is subject to that site's policies. Earlier builds with
**Saved SLI links** retain only the label and URL for each link.

Loading a hosted web version requests the page, scripts and data from
its host. Viewing the download site or using GitHub or Microsoft Store involves those
services. Windows, WebView2, the Store and your browser may make their own service or
update requests. Opening or printing an export gives it to your chosen software.
If you use a network folder, cloud sync, a printer, backups or a support service, those
providers may receive data according to your settings and their policies.

## Your choices and retention

Review your profile, item library and History in the app. Saved data stays until changed,
cleared or removed with the profile. In **Saved carriers**, use **Edit** to change a
source or **Remove** to delete the carrier and its saved blank, contact and mapping.
Clearing data from History removes saved carriers and their blanks, the profile,
consignees, overrides, item library and shipment history. It retains prepared dangerous
goods records through at least two years from preparation. Eligible records are removed
on a later clear. Keep signed records separately for as long as required.

Clearing History leaves exported files including carrier JSON, diagnostics, local error storage and some preferences
and data files. Delete unwanted copies separately wherever you stored or synced them.
Removing browser site data, resetting an app or uninstalling a package can destroy records,
including retained ones. Read the [backup and removal guide](support.md) first.

For privacy questions use [FormWaypoint support](support.md). Public reports are visible
to everyone. Share only invented examples. The publisher has no server copy to retrieve,
correct or erase for you.
