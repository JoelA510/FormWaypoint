# Save carriers and map user-supplied shipping forms

Kind · Feature · Drawn up 2026-12-15 · Owner · Repository owner · Status · Approved

## Why

**Statically reviewed.** The prior branch stores only labels and links. Its local picker
accepts two exact originals. A shipper has to find the file again for each shipment
and has no place to keep pickup instructions or map a broker's form.

## Behavior

Add, edit, select or remove a named carrier. Require a public HTTPS form link or a
locally selected blank. Allow a pickup site or phone number for reference. Keep earlier
links, start empty for new users and offer JSON import and export. Show what a mapping
will write. Confirm the correct document for each shipment. Identify output as an SLI
or bill of lading. Keep local originals, link fallback, both approved layouts, offline
workbooks, separate DG flow, reconciliation and draft checks.

## Out of scope

No embedded third-party blanks or links, automated booking, signatures, filing with
a carrier, guessing values, OCR or network service. A carrier's name never selects a
field map. Qualification of a new Store binary is separate from this change.

## Against the rules

The owner approved stored data, mappings and the one-time Windows release hold.
[ADR 0014](../adr/0014-carrier-profiles.md) amends ADR 0013 for explicitly saved local blanks and user-reviewed custom mapping.
Preserve ADRs 0001 and 0002 for existing layouts, 0006 through 0010 for decisions
and 0011 for history. Do not change the meaning of gross and net or reuse an old
layout's rounding exception. No new app service or automated request.

## Design

Use LocalStore and versioned JSON with validated, bounded values, explicit import
review and no executable expressions. Keep local blanks out of the exported settings.
Require the same original to reactivate a mapping. For verified public revisions
test the actual blank privately and retain field and readback tests without shipping
the original. Allow explicit document-bound mapping of known values to custom PDF
fields or positions. Keep unmapped and signature fields manual. Use visible labels,
keyboard controls, clear errors, format checks and an output preview.

### Evidence and coverage

**Executed.** [The DHL Global Forwarding US SLI](https://www.dhl.com/content/dam/dhl/local/us/dhl-global-forwarding/documents/pdf/us-dgf-shippers-letter-of-instruction.pdf)
is one flat 612 × 792 point page, revision 03/2020 v.04. Test the exporter, recipient,
EIN, reference, origin and destination by position. Its service defaults and the
difference between shipping and net weight require explicit human review. Do not
auto-select a service, mark an authorization or apply another layout's rounding rule.

**Statically reviewed.** For a US BOL use average shipments per day in the
[Journal of Commerce comparison of the top 25 US LTL carriers](https://jindel.com/wp-content/uploads/2025/06/top25_us_LTL_2025.pdf).
Among the remaining carriers R+L had the highest count in 2024 at 61,000. This
measures US less-than-truckload shipments. It does not rank global forwarders.
**Executed.** The [straight BOL](https://rl-cdn.com/docs/rlc/shipping-forms/blank-bill-of-lading.pdf)
has 134 fields. Verify names, contact and references. Keep shipping-unit counts,
class, dimensions, freight terms, gross pounds and authorization manual. A commodity's
unit count is not the number of shipping units.

**Statically reviewed.** [Yusen Vantage's shipping instructions](https://intercom.help/yusen-vantage--focus---book/en/articles/9929026-how-to-submit-si)
describe a booking-dependent web form. Offer an offline entry guide for parties,
routing, cargo, bill type and references. Keep booking-only fields manual. No public
US original was verified for this carrier. Allow a shipper to map a supplied blank
separately. Do not claim live portal integration or an official PDF test.

## Risks and rollback

A wrong revision or a stale async result can put data in the wrong place. Bind maps to
exact bytes and invalidate selection on changes. Make omissions visible. Keep exports
and existing data, and withhold the new build on any mismatch. Follow the release
hold on direct and Store distribution. Preserve the known-good source revision.

## Tasks

- [x] Validate old links, source requirements, pickup and import boundaries in
  src/store/form-links.test.ts. Reject malformed input without partial writes.
- [x] Inspect authoritative carrier layouts and test filled synthetic values and
  changed originals against src/carriers/mapped-form.test.ts and private originals.
- [x] Exercise editing, reuse, custom mapping, stale selections and document downloads
  in the application tests. Recheck both prior layouts and keying sheets.
- [x] Reproduce a pending response restoring a blank after data deletion in
  src/App.test.tsx and discard the response with the rest of the panel. The new case
  failed before the fix and passed alongside cancellation and PDF confirmation.
- [x] Run the local gate, review the resulting diff, update user guidance and
  check the release workflow. Keep temporary originals out of version control.

**Fully validated.** Local checks passed with 1,311 tests. The 104 private shipment
tests were skipped without fixtures. With synthetic data, read back all 11 placements
on the original SLI and eight text fields on the original BOL. Both maps rejected a
changed PDF. Checked navigation and review across two pages in Chrome.

Before merge, verify CI on the final revision. Use the approved squash commit marker
`[hold-desktop-release-110]` for this merge only. Check the Windows build and withheld
release on that commit afterward. Keep Store publication on manual hold.

## Done when

A shipper can reuse and transfer carrier settings, prepare a reviewed form with an
explicit mapping and tell exactly which fields need manual work. Record the metric
used to choose additional coverage and any unavailable or unverified form separately.
