# 0013. Require a user-supplied blank SLI across builds

- **Status** · Accepted, amended by [ADR 0014](0014-carrier-profiles.md) for saved blanks and mappings
- **Date** · 2026-12-13
- **Decider** · Repository owner
- **Applies to** · All new builds, including the Microsoft Store channel in [ADR 0012](0012-store-msix.md)

## Context

**Statically reviewed.** The Store packaging script takes an executable whose web assets
already include the two blank forms. The registry, adapters, draft and UI supply company
names independently of those PDFs. The [release plan](../audits/2026-10-complete/remediation-plan.md)
identifies user-supplied blanks as the alternative when redistribution rights are unresolved.

**Executed.** Inspection of both current PDFs with pdf-lib found one prefilled forwarding
agent in box 5a on one original. Its value matches the one the current adapter writes.
The other original has no prefilled text fields. A test that rejects every nonempty field
would incorrectly refuse a supported original.

## Decision

For all new builds, let a shipper select a supported original PDF locally. Match its
bytes to a reviewed layout and verify the fields before filling it. Keep one selection in
memory per shipment. Preserve the original forwarding agent where present. Ship neither
PDF, no app-supplied company names for the two layouts and no sample booking reference.
Retain the existing filing logic. Keep both existing originals only as test fixtures.

Save only user-supplied labels and public HTTPS links locally in a new optional profile
entry. Ship an empty list. On the owner’s approval under rule 14, the desktop app may
request a blank explicitly from the selected link. Send no shipment data. Restrict the
resolved destination, response size and duration, refuse redirects, and verify returned
bytes exactly as for a file. Offer a separate action to open the URL in the browser.
The browser version uses this fallback and the local file picker.

## Alternatives considered

### Keep the forms and remove visible names

This would still distribute the original documents. Names would remain in the documents
and in the embedded application assets.

### Accept any PDF with familiar field names

This would tolerate more revisions. Similar names can refer to a different box, option
or precision, and a previously filled file can carry someone else’s entries.

### Save the blank for later shipments

This would reduce repeated selection. It would also create another local copy and require
retention, deletion and stale-revision handling. Leave this for a separate decision.

## Consequences

Shippers supply an original for each new shipment. A re-saved file can fail verification.
A newer form requires a reviewed digest, mapping and output tests. A form host can see the
requested path and network metadata. The browser can send cookies. A shipper may remove
saved links individually. No account or publisher service is required. Keep user-supplied names intact in the user’s own documents and
records. The Store version needs separate build and installation evidence.

## Verification

Follow the [change plan](../changes/2026-12-13-store-blank-forms.md). Demonstrate a
failing asset check on the previous build, test both original layouts and near misses,
compare completed forms box by box and inspect a fresh offline installation. Keep
workbook generation available without a blank and test direct builds independently.
