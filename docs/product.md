# FormWaypoint: product

Last changed · 2026-12-15 (carrier profiles and user-reviewed PDF mappings)

## Mission

Help a shipper prepare export paperwork on their own Windows machine. Fill the carrier's
Shipper's Letter of Instruction or draft bill of lading from the CIPL. Check each figure
against the document. Wherever a figure can't be proved, a person supplies it. For lithium
and sodium batteries by air, build a Shipper's Declaration from the person's own answers.

## Users

| User | Comes to | Can't be assumed to |
| --- | --- | --- |
| Shipper preparing export paperwork | Reuse carrier settings and prepare an SLI, BOL or FedEx/UPS keying sheet from a vendor's CIPL | Have a network connection the tool may use for shipment data or know which CIPL layout they hold |
| Shipper with a lithium or sodium battery consignment by air | Classify it and produce the Shipper's Declaration and package checklist | Be DG-certified; know the DGR edition the rules came from (ADR 0003 says they are unverified) |

Not a user: the forwarder or carrier, who receive the forms but never run the tool.

## Non-goals

- A backend, an account, or any upload of shipment data. The two optional desktop
  downloads are the Schedule B refresh and a blank PDF requested by the user (project rule 3).
- Requesting pickup or filing with a carrier. The Yusen Logistics Vantage guide supports
  manual entry from a reviewed draft. The shipper checks and submits in the portal.
- Inferring a compliance value (ECCN, licence, hazardous status, battery chemistry) from a
  description. These are answered by the document or a person (project rule 2).
- DG by ground or vessel. The classification is air-only by design (`roadmap.md`).
- Being the authority for a signed declaration. The tool prepares one, and a qualified person
  checks and signs it (ADR 0003).

## Constraints

- Runs on Windows as a portable executable or per-user Tauri installation, or in the browser.
  The [Store package](adr/0012-store-msix.md) is in qualification. It has its own package
  identity. Preserve the Tauri identifier `com.formwaypoint.app` and test existing IndexedDB
  profiles before recommending any switch.
- DG consignment records are kept at least two years from preparation (the retention obligation
  in `src/store/local-store.ts`).
- DG figures come from the Labelmaster course materials, not the licensed IATA DGR (ADR 0003,
  `docs/dangerous-goods-fact-check.md`).
- Those figures are superseded when a later DGR takes effect, on 1 January 2027. The tool says so
  from that day and goes on working; it does not update them (ADR 0005).
- Require a shipper-supplied original for SLI and BOL output. Never bundle forms or
  preconfigure links. Each saved carrier has a name, a public HTTPS link or local blank,
  and optionally a pickup site or phone number. Local selection works offline.
- Bind mappings to exact PDF revisions and review the populated draft before saving.
  Keep the two fixed SLI layouts and their figure rules separate. Export settings as
  versioned JSON without PDF bytes. An imported file profile requires reattachment of
  the matching original. See [ADR 0014](adr/0014-carrier-profiles.md).

## Glossary

| Term | Means |
| --- | --- |
| CIPL | Combined commercial invoice and packing list, the vendor's shipment document |
| SLI | Shipper's Letter of Instruction, the forwarder's booking form |
| BOL | Bill of lading, prepared as a draft for manual completion and review |
| DGD | Shipper's Declaration for Dangerous Goods |
| Document set | One currency copy of a dual-currency CIPL (FC or TP1) |

## History

| Date | Change | Why |
| --- | --- | --- |
| 2026-10-19 | First version | Drafted for the CIPL-to-DG prefill plan; `prompts/plan-change.md` plans against it |
| 2026-10-20 | Accepted as drafted | The owner's confirmation; no line changed |
| 2026-11-12 | Constraint added: the DG figures' lapse date | ADR 0005; item 3 of `docs/audits/2026-11-external-review/verification.md` |
| 2026-12-13 | Store qualification added to Constraints | ADR 0012 |
| 2026-12-15 | Added saved carriers, BOL drafts and user-reviewed mapping | ADR 0014 |
