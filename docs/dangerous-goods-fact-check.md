# Dangerous goods review notes

## Sources and limits

The air-battery workflow was developed using Labelmaster course materials and selected
U.S. regulations. The licensed IATA Dangerous Goods Regulations (DGR), addenda, and state
and operator variations were unavailable during development. The figures in the application
are tied to the edition used. The application warns when a later edition takes effect.
See the [dated-source decision](adr/0005-dangerous-goods-rules-source-is-dated.md).

## Qualified review

Dangerous goods output is marked unverified. A person qualified to sign the declaration
must check it against the current DGR, the variations for the countries of origin, transit
and destination, and the operating carrier's variations. The application does not supply
those variations. See the
[decision on unverified output](adr/0003-dangerous-goods-unverified.md).

PI 910 and PI 974 remain unconfirmed for the approval cases identified during development.
The application does not supply those instructions on a declaration. Vehicle treatment
also needs a separate determination. A generated checklist or an acknowledgement in the
application does not clear either case.

## Checks in the application

- The [consignment assessment](../src/domain/dangerous-goods/assess.ts) checks the article
  covered by the test evidence, the separate weight inputs, state of charge, carrier and
  overpack information. The [assessment tests](../src/domain/dangerous-goods/assess.test.ts)
  show how the application handles incomplete or inconsistent inputs.
- The [classification rules](../src/domain/dangerous-goods/lithium.ts) and their
  [tests](../src/domain/dangerous-goods/lithium.test.ts) document the implemented air
  workflow. Passing tests demonstrate software behavior within those cases. Regulatory
  verification remains a qualified reviewer's responsibility.
