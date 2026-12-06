# REV-ARCH: Local architecture engineering review

Date: 2026-12-06
Role: systems-architect
Scope: current local foundation; application/API/contracts and domain boundaries
Status: review and authorised REV-FIX-01 correction complete for independent QA

## Findings and current architecture

The modular local design has a clear state authority: simulation owns domain
transitions, AI emits proposals, frontend consumes outcomes, and the application
serialises commands. Contracts centralise IDs/units/revisions and distinguish
structural validation from legality. Maintain these boundaries. No new hosted
service, real provider, deployment or physical-network solver is proposed here.

No unresolved critical/high defect was confirmed in the reviewed snapshot after
the application owner's active-session eviction correction. That defect was
reproduced and independently retested; see `M1-07-architecture-review.md`.
The orchestrator subsequently authorised the compact-cache correction below and a
minimal queued-request isolation subfix. Both are implemented and await independent QA.

The following are three useful, bounded proposals. They are not claims that the
current local prototype has production security, durability or scalability.

## Proposal 1: Compact command retry retention

**Severity: medium. Status: implemented as REV-FIX-01; independent QA pending.**

Problem: `src/application/index.ts` originally defined `CachedCommand.response` as
the full `SimulationApiResponse`, then cloned and retained the whole city snapshot
for every command. Each snapshot contains the growing command/action ledgers.
For N commands this duplicates command-record entries in approximately N(N+1)/2
cached locations, although retry responses already use the fresh current state.

Reproduction: an isolated coordinator executed 25 alternating start/pause commands.
The canonical ledger contained 25 records, while cached snapshots retained **325**
copies of command records. This is code/reproduction evidence for superlinear
retention, not a measured long-run memory benchmark.

Solution: retain only request fingerprint plus success/outcomes or failure/error
metadata. Construct each retry from cloned current canonical state and the original
outcomes/error. Preserve changed-content rejection and outward-mutation isolation.

Benefit: removes redundant historical city snapshots while preserving observable
retry semantics. The remaining canonical run ledger is intentionally run-scoped.

Complexity: low. Dependencies: application owner handoff and existing contract types;
independent QA verifies success/error retry, reset and resource behaviour.
Risks: accidentally dropping original outcomes, sharing mutable cache references,
or returning an old snapshot. Targeted regression and integration checks are required.

## Proposal 2: Explicit run creation and observable lifecycle

**Severity: medium. Status: deferred; no creation/API migration authorised this round.**

Problem: `src/app/api/simulation/route.ts` creates a run when GET has no runId. A
prefetch, repeated read or unrelated request can therefore allocate state. The
application's idle-run cap may then expire another run without an explicit operator
creation decision. This is a lifecycle/HTTP-design concern; no authentication bypass
or production exploit is claimed.

Solution: separate side-effect-free snapshot GETs from an explicit creation request,
and define an operator-visible expiration/quota policy. Keep the interface local;
no database or external service is needed to make lifecycle semantics explicit.

Benefit: prevents accidental allocation and makes missing-run outcomes easier to
understand. Complexity: medium. Dependencies: API/application, frontend initialisation,
contract coordination and independent lifecycle tests.
Risks: breaking initial page loading or reset retries during migration; preserve
generation/idempotency semantics and sequence the coordinated consumer change.

## Proposal 3: Enforce request bounds before full buffering

**Severity: medium. Status: deferred; no route/body-reader change authorised this round.**

Problem: POST checks `body.length > 16384` only after `await request.text()` has
buffered the entire request. The advertised limit therefore bounds parsed content,
not memory consumed during reading; character count is also different from bytes.
Body-read failures occur outside the route's structured error catch.

Solution: read the request stream with a byte counter, stop after a documented
limit, decode only bounded input and return the existing error envelope on read
failure. Content-Length can be an early hint, not the authoritative bound. Parse
the media type precisely rather than accepting an arbitrary substring.

Benefit: predictable local request handling without adding infrastructure.
Complexity: low-to-medium. Dependencies: API owner and independent truncated,
oversized, multibyte and wrong-content-type tests.
Risks: incorrectly rejecting legitimate JSON or mishandling an already-consumed
stream. Keep one body reader and preserve supported JSON encoding semantics.

## Verification and limitations

Read the actual application, API, simulation, AI and contract source. Independent
API/application tests passed **8/8**. A deferred-coordination reproduction confirmed
the active-session fix after 64 other creations. The retention reproduction above
ran in an isolated Node/tsx process and did not change repository files.

Origin handling rejects supplied cross-origin requests but permits absent Origin
headers; do not describe it as authentication. Forwarded-header trust is local-host
configuration, not a reviewed proxy deployment design. Offline provider timeouts
bound asynchronous waiting, not arbitrary synchronous CPU execution.

This reviewer authored the contract. Independent QA must verify contract changes
and any REV-FIX-01 implementation; this review cannot serve as its sole verifier.
No benchmark, production readiness or milestone acceptance is claimed.

## REV-FIX-01 implementation and evidence

With the application owner's explicit file handoff, this reviewer changed only
`src/application/index.ts` and added `tests/review-cache.test.ts`, besides the assigned
review reports. `CachedResponse` now omits state by type; cache writes retain cloned
outcomes or error metadata. Retries still clone the fresh canonical city and preserve
the original outcome/error evidence. No public response type, endpoint, dependency
or simulation rule changed. GET allocation and bounded body reading remain deferred.

The orchestrator also requested admission-object isolation. Reproduced the original
bug: submit a start command, immediately mutate its caller-owned object to flood,
then await execution. The old code returned `status: ready` with one incident instead
of starting. The queue now captures `structuredClone(checked.value)` after validation,
so caller edits cannot change the admitted type, ID or context. The new regression
checks that start executes, no flood occurs, original retry succeeds and changed
content under the same ID is rejected. API JSON input had no external reference;
this correction protects the public in-process coordinator boundary as well.

Author-run verification passed:

```powershell
node --import tsx --test tests/review-cache.test.ts tests/application.test.ts tests/api.test.ts
npm.cmd run typecheck
```

Result: **11 tests passed, 0 failed**, including three new regressions; full project
typechecking exited 0. The retention check executes 27 accepted commands, confirms
growing canonical records without cached city snapshots, and verifies fresh-state
retry plus isolated outcomes. A separate regression checks cached failure evidence.
These checks do not replace the independent QA requested by the orchestrator.
