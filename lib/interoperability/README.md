# Interoperability switching layer

This module provides a standards boundary for healthcare exchanges. The mapper
functions remain database-independent. Database-backed authorization is exposed
through `lib/abdm/secure-export.ts` and must be used by future ABDM export/API
routes.

## Current behavior

The `internal` adapter is registered and is the safe default. It passes through
the application's existing representation as JSON.

The `abdm` adapter currently supports a typed diagnostic-lab input and produces
an initial FHIR R4 document bundle with ABDM profile metadata. It is not yet a
full HIP/HIU integration or a compliance claim. The generic `fhir` adapter
produces FHIR R4 resources and collection bundles without external API calls.

`validateAbdmDiagnosticLabBundle` performs deterministic structural checks. It
must be followed by validation against the official ABDM FHIR profiles; the
local validator is intentionally not presented as a certification validator.

`mapLabReportToAbdmInput` maps the current application's report shape
(`extractedData.results[].tests[]`, report metadata, patient, practitioner, and
document URL) into the ABDM adapter input. It is read-only and does not access
or modify the database by itself.

## Configuration

Set the server-side environment variable when an adapter is available:

```env
INTEROPERABILITY_STANDARD=internal
```

Valid values are `internal`, `abdm`, and `fhir`.

For generic FHIR R4 mode:

```env
INTEROPERABILITY_STANDARD=fhir
```

The adapter accepts a raw FHIR resource, a `fhir-resource` input, or a
`fhir-bundle` input containing multiple resources. It does not call an external
FHIR server or change the database.

## Adding an adapter

An adapter converts the application's internal model into one standard and
must be registered during server startup:

```ts
import { registerInteroperabilityAdapter } from '@/lib/interoperability';

registerInteroperabilityAdapter(myAbdmAdapter);
```

The ABDM adapter still needs the remaining clinical-artifact mappers and
official profile validation for each artifact. The database readiness migrations
store provider/facility identity, canonical FHIR resource snapshots, consent
artefacts, identifier verification history, document versions, and transaction
metadata without rewriting existing clinical tables.
