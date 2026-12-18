# Early Detection Domain

This folder contains the provider-independent early-detection workflow.

The current phase supports testing without a trained oncology model. AI outputs
must remain provisional and must be labelled `AI_TEST_RESULT` when testing mode
is enabled.

## Flow

```text
parser output -> normalized facts -> patient history -> rules -> ML adapter
-> LLM provider -> response validation -> test result
```

The parser and database integrations are deliberately kept behind contracts so
that providers can be replaced without changing the clinical workflow.
