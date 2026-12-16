# 0014. Keep carrier settings local and bind mappings to a specific PDF

- **Status** · Accepted
- **Date** · 2026-12-15
- **Deciders** · Repository owner
- **Applies to** · Carrier selection, blank verification, saved settings and shipping outputs

## Context

**Statically reviewed.** [ADR 0013](0013-store-blank-forms.md) allows two known originals
and stores only a label and a link. The same label can describe several revisions or
different services. The shipper needs to reuse a locally supplied blank, keep a pickup
contact, and configure additional forwarders without redistributing their documents.

## Decision

Use the existing local profile store. Accept a name and a public HTTPS source or an
explicitly supplied local original. Allow an optional pickup URL or phone number.
Export a versioned JSON configuration. Include mapping data and a fingerprint in
place of embedded documents. Ask for a matching local original on another machine.
Keep downloads and external navigation explicit. Preserve the two existing adapters.

Treat custom mappings as unverified until the shipper checks the source and destination
for this shipment. Bind each to the exact blank by SHA-256. Offer a fixed set of data
sources, without expressions or code. Never infer charges, dimensions, service, hazardous
status, export authority or signature. Keep the existing figure and reconciliation rules.

## Alternatives considered

### INI file edited by hand

Simple labels fit well. Per-field choices and revision information need a nested
structure and clear validation. JSON can be read by both builds without a parser dependency.

### Match by carrier name or PDF field name

Two forms can use the same identifier for different boxes. Require the exact revision
and a human review of values and destinations instead.

## Consequences

This changes ADR 0013 for intentionally retained local blanks and explicit custom maps.
Local storage can fill up and a carrier can revise a blank. Explain failures and let the
shipper replace or remove a profile. Protect exported contact details and back up original
files separately. The publisher does not distribute templates or receive shipment data.

## Verification

Follow the [carrier plan](../changes/2026-12-15-carrier-profiles.md). Verify stored
links, portability, stale form rejection, PDF readback and complete application flows
with synthetic records. Test against official originals privately without committing them.
