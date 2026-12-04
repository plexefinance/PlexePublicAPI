# Agent instructions

## Code Review Rules

- Flag authentication or authorization bypasses, cross-tenant data access, and exposure of credentials or customer data.
- Flag changes that introduce unbounded queries, N+1 calls, or blocking work on request paths.
- Flag correctness regressions, breaking API or event changes, and missing regression tests for changed behavior.
