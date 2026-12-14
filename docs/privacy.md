# FormWaypoint privacy policy

Effective December 13, 2026 · Windows desktop and browser versions

FormWaypoint reads the files you choose and the values you enter to prepare shipment
paperwork. You can use the app without a FormWaypoint account. The publisher does not
receive your documents, saved records or diagnostics through the app. The app has no
advertising, analytics service or remote backup.

## What stays on the device

- **Files and previews.** The app reads selected invoices, packing lists, blank forms and item workbooks
  into memory. It parses, checks and previews them locally. It does not keep a separate
  archive of original files. Starting over clears the active draft. Saved information
  can remain after the draft closes.
- **Saved records.** The local database can include exporter and signer details, tax and
  consignee identifiers, addresses, item data, overrides and approvers, shipment lines,
  checks, settings and dangerous goods answers. History can include source names,
  destinations, totals and the names and locations of exported documents. Preferences,
  saved SLI labels and links, and the latest Census check are also saved locally.
- **Output files.** The desktop app normally writes forms, checklists, spreadsheets
  and exported diagnostics to Downloads. If Windows cannot locate that folder the app
  can use its data folder. Item update reports, updated commodity data and change logs
  can reside in the app data folder. The browser uses its download settings.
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

**Saved SLI links** starts empty. Saving a link stores its label and address locally.
On desktop, pressing **Fetch PDF** sends a request for that address to the site you chose.
The site receives the URL path, connection information such as your IP address and request
headers. The app attaches no shipment details, label, browser cookies or account credentials.
Use only public addresses without private data. The blank is held in memory for the active
shipment. You can supply a local PDF without contacting the site. **Open in browser** hands
the link to your browser, which may use cookies, redirects, download history and its own
privacy settings. Earlier versions with bundled forms do not have these link features.

Loading a hosted web version requests the page, scripts and data from
its host. Viewing the download site or using GitHub or Microsoft Store involves those
services. Windows, WebView2, the Store and your browser may make their own service or
update requests. Opening or printing an export gives it to your chosen software.
If you use a network folder, cloud sync, a printer, backups or a support service, those
providers may receive data according to your settings and their policies.

## Your choices and retention

Review your profile, item library and History in the app. Saved data stays until changed,
cleared or removed with the profile. Remove individual links in Saved SLI links.
Clearing data from History removes saved links, the profile,
consignees, overrides, item library and shipment history. It retains prepared dangerous
goods records through at least two years from preparation. Eligible records are removed
on a later clear. Keep signed records separately for as long as required.

Clearing History leaves exported files, diagnostics, local error storage and some preferences
and data files. Delete unwanted copies separately wherever you stored or synced them.
Removing browser site data, resetting an app or uninstalling a package can destroy records,
including retained ones. Read the [backup and removal guide](support.md) first.

For privacy questions use [FormWaypoint support](support.md). Public reports are visible
to everyone. Share only invented examples. The publisher has no server copy to retrieve,
correct or erase for you.
