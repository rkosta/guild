# Guild

The language of the Guild workflows: how a request becomes a plan, and how agents build and check the work against it.

## Language

### Risk

**Risky plan**:
A plan for work that can break in ways acceptance criteria do not catch: timing or ordering, shared state, parts that must cooperate, caching, concurrency or a migration.
_Avoid_: complex plan (complex is a tier), hard ticket

**Situation**:
One sequence of events that can happen to the behaviour under change, with the end state the plan expects.
_Avoid_: scenario, case, ordering

**Situations table**:
The list of every situation in a risky plan. It is the specification the tests are written against.
_Avoid_: matrix, event table

**Plan gap**:
A situation the situations table lacks or gets wrong, or a fact the design relies on without proof. Only a change to the plan closes it, never a code fix.
_Avoid_: gap, missing row, design hole

### Acceptance

**Accepted exception**:
A situation the user agreed may end in a state other than the wanted one. It exists only as a row of the situations table.
_Avoid_: accepted limit, known issue, trade-off

**Accepted list**:
Everything a review must not report as new: the developer's call, every accepted exception and every limit the user accepted during the run.
_Avoid_: ignore list, allowlist
