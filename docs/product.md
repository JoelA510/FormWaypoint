# FormWaypoint: product

Last changed: 2026-12-13 (Windows distribution channels and profile compatibility)

## Mission

Let a shipper prepare correct export paperwork on their own Windows machine. That means a
carrier's Shipper's Letter of Instruction filled from the CIPL with every figure proved against
the document, and, for lithium and sodium batteries by air, a Shipper's Declaration built from the
person's own answers. Wherever a figure can't be proved, a person supplies it.

## Users

| User | Comes to | Can't be assumed to |
| --- | --- | --- |
| Shipper preparing export paperwork | Turn a vendor's CIPL into the forwarder's SLI or a FedEx/UPS keying sheet without retyping it | Have a network connection the tool may use for shipment data; know which CIPL layout they hold |
| Shipper with a lithium or sodium battery consignment by air | Classify it and produce the Shipper's Declaration and package checklist | Be DG-certified; know the DGR edition the rules came from (ADR 0003 says they are unverified) |

Not a user: the forwarder or carrier, who receive the forms but never run the tool.

## Non-goals

- A backend, an account, or any upload of shipment data. The two optional desktop
  downloads are the Schedule B refresh and a blank SLI requested by the user (project rule 3).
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

- All new distributions require a user-supplied original SLI. The desktop app can
  fetch the original from a saved public HTTPS link. Local selection works offline.
  Never bundle blank forms or ship preconfigured form links.

## Glossary

| Term | Means |
| --- | --- |
| CIPL | Combined commercial invoice and packing list, the vendor's shipment document |
| SLI | Shipper's Letter of Instruction, the forwarder's booking form |
| DGD | Shipper's Declaration for Dangerous Goods |
| Document set | One currency copy of a dual-currency CIPL (FC or TP1) |

## History

| Date | Change | Why |
| --- | --- | --- |
| 2026-10-19 | First version | Drafted for the CIPL-to-DG prefill plan; `prompts/plan-change.md` plans against it |
| 2026-10-20 | Accepted as drafted | The owner's confirmation; no line changed |
| 2026-11-12 | Constraint added: the DG figures' lapse date | ADR 0005; item 3 of `docs/audits/2026-11-external-review/verification.md` |
| 2026-12-13 | Store qualification added to Constraints | ADR 0012 |
