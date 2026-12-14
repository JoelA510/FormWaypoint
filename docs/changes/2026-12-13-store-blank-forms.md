# Use shipper-supplied blank SLIs across builds

Kind · Feature · Drawn up 2026-12-13 · Owner · Repository owner · Status · IN PROGRESS

## Why

A shipper should be able to fill a supported Shipper’s Letter of Instruction (SLI)
without FormWaypoint redistributing blank documents. The owner chose the user-supplied
option in [M5.12](../audits/2026-10-complete/remediation-plan.md), extended it to all
future builds and approved local links, explicit desktop fetch and browser fallback.

## Behavior

**Previously, statically reviewed.** Vite copied both originals from `public/templates`.
The registry recognized forwarders by name. The UI loaded a packaged blank and included
a company ID in the output filename. Source history shows that the old sample reference
was removed in 22d61ce. A regression check guards against its return.

**New workflow, executed in tests.** Open a CIPL and choose **Use a blank SLI**.
Select an original file or fetch it from a link the shipper saved. Verify the detected
layout against the shipment, confirm it and save an editable PDF. The label of a link
never determines a filed value. Workbook generation remains available independently.
FedEx and UPS detection, dangerous goods, figures and checks remain in place.

## Out of scope

No general PDF mapper, revised mappings, automatic lookups, shipped links, PDF library
for later reuse, new dependencies, migration, data removal or editing of past releases.
Names in a person’s documents, saved files and existing history remain their own data.

## Against the rules

The owner approved selection, agent handling, the new saved record and both explicit
link actions under rule 14 on December 13. [ADR 0013](../adr/0013-store-blank-forms.md)
updates the previous single-network-call boundary. ADRs 0001–0010 still govern figures,
warnings and the air workflow. ADR 0011 governs delivered paths. ADR 0012 still governs
Store packaging, identity and publication. Keep `com.formwaypoint.app` unchanged.

## Design

- Move both existing PDFs to test fixtures outside the build inputs. Use one Vite
  pipeline for desktop and browser. Scan the complete asset list and lazy chunks for
  PDFs, forwarder names and sample references. Bind its digest to the executable asset
  index and verify the inventory again at packaging.
- Match exact length and SHA-256 first, then verify the fields and types on the same
  bytes. Require a single reviewed revision. Preserve the original agent in box 5a.
  Use only sourced values in booking text. Keep the blank in memory per shipment.
  Clear confirmation on replacement. Ignore obsolete results after cancellation or reset.
- Save up to 50 label and public HTTPS URL pairs through LocalStore. Start empty.
  Validate at save, load and native invocation. Only the explicit desktop action requests
  a file directly. Require a public destination, no redirects, bounded time and size.
  Apply the same verification as a local file. Opening the system browser is a separate
  choice with its own cookies and privacy settings. Never append shipment data.

## Risks and rollback

A re-saved or changed file may look identical. Require the original. Review new revisions
and run the field tests before supporting them. Sites may redirect or require sign-in.
Offer the browser and local file path when direct retrieval fails. Reviewers without an
original can test the workbook and recovery paths. Supply no third-party blanks to them.
Withhold an unqualified build, preserve the evidence and fix the branch. Keep existing
downloads available. Never fall back to uploading a package containing the original forms.

## Tasks

- [x] Run `scripts/test-web-assets.mjs` against missing, renamed, contaminated and
  mismatched inputs. Reject the superseded assets and accept clean output.
- [x] Exercise both originals, damaged and re-saved inputs, stale results, confirmation
  and workbook independence in `blank-form.test.ts`, `App.test.tsx` and the SLI golden tests.
- [x] Verify saved link validation and UI, browser fallback, native URL restrictions,
  public address checks and response limits with Vitest and the Rust tests.
- [x] Update privacy, support and packaging guidance. Run the full repo checks using
  synthetic data. Record missing private fixtures separately.
- [ ] Rebuild from a reviewed commit, inspect the unpacked MSIX, repeat installed client
  qualification and WACK, and capture new screenshots with neutral examples.
- [ ] Verify the public policies. Obtain draft, declarations and submission decisions.
  Confirm manual hold before submitting for certification.

## Done when

All builds exclude the blanks and baked-in branding for these layouts. Both originals
work offline and saved links are optional. Account for residual risks and skipped checks
before submission. Keep publication under separate owner control.
