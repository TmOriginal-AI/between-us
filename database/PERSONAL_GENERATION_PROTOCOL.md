# Proposed server generation fence (not deployed)
Every owner has a monotonically increasing generation. A client binds its local outbox to that generation. A missing local generation with existing pending records requires explicit review, not automatic import. A changed generation blocks pending writes, including new record IDs.
The server must serialize all writes and bulk erasure for the same owner (transaction-level owner lock), validate the supplied generation inside that transaction, advance the generation and tombstone all existing payloads atomically. Direct table writes must not bypass the fence. Use authenticated owner-only authorization, not user metadata. Old clients without generation must fail closed. Do not expose erasure until integrated and rollback-tested. This protocol is not a deployed database migration; mock tests do not demonstrate actual server enforcement.

## Checkpoint 166
Generation table and write trigger deployed, owner-only read, no authenticated generation mutation. Rollback-only database role test verified stale/missing generation rejection, current-generation insert/update and cross-owner denial. Both tables empty after test. Bulk atomic erase/advance RPC and client generation transport remain pending. Do not enable sync. Security advisor unchanged: seven private-schema INFO findings and existing leaked-password protection warning.

## Checkpoint 167
Transport supports owner-scoped generation read and explicit generation on POST/PATCH with acknowledgement validation. Existing staged bridge is not yet bound to the generation; its writes fail closed against the deployed trigger. Atomic bulk erase RPC remains pending. Production flag remains false.

## Checkpoint 168
Staged application bridge requires generation binding before network writes. A missing binding with local records returns review; a stale binding returns blocked, retaining local content. No automatic rebase. Existing mock bridge mode is retained for prior tests. Atomic server erasure and explicit reviewed import UI remain pending; production flag remains false.

## Checkpoint 169
Private atomic erase function deployed with no authenticated or anonymous execute grant. Owner derived from auth.uid(), explicit confirmation and expected generation checked, same-owner advisory lock, generation advance and payload tombstones in one transaction. Rollback-only privileged test with simulated JWT claims verified other-owner preservation, stale generation and anonymous rejection; both tables empty afterwards. This is not authenticated REST acceptance. Concurrent transaction tests, safe callable wrapper, client/UI integration, local reset handling and physical-device QA remain pending. Production flag remains false.

## Checkpoint 170
Staged erase UI and RPC request, gated independently and hidden while sync disabled. No public RPC or execute grant created. Consent is revoked before request. Concurrent server acceptance and safe callable wrapper are still mandatory before activation. Active payload deletion does not guarantee deletion of server backups or other device copies.

## Checkpoint 171
Public RPC wrapper deployed as SECURITY INVOKER with empty search path. Execute revoked from PUBLIC, anon and authenticated; internal private function also remains restricted. Catalog verification confirms both client roles lack wrapper execution and no personal records exist. No new security advisor findings. The wrapper is staged, not callable by application accounts. Dedicated authenticated QA, concurrency and controlled grants still required before activation.

## Checkpoint 172
Rollback-only database test passed: authenticated role cannot execute staged wrapper; privileged wrapper invocation with simulated owner JWT erased only synthetic owner A records and incremented generation; owner B authenticated role could not read A records and retained its own synthetic record. Both tables empty after rollback. No production grants changed. Live REST regression adds anonymous and malformed-token denial at the staged RPC. Dedicated authenticated REST acceptance and concurrent transaction tests remain pending. Production flags remain false.

## Checkpoint 173
Added isolated PostgreSQL CI concurrency test with synthetic users and the repository's deployed SQL snapshots. Tests erase holding the transaction owner lock against a competing stale insert and checks owner isolation. No production data or permissions changed. This does not yet cover the reverse order, concurrent UPDATE deadlock/retry, authenticated REST or physical devices. QA pending.

## Checkpoint 174
Expanded isolated PostgreSQL concurrency suite to cover write-before-erase ordering and a row-lock/owner-lock conflict between UPDATE and erasure. Either deadlock victim is permitted; if erasure loses, test retries at the unchanged generation and checks that no active owner payload remains, while the other owner is unaffected. This is an explicit test of transaction rollback and retry, not a production retry implementation. No production schema, permissions or data changed. QA pending; actual authenticated REST acceptance and physical-device testing remain open.

## Checkpoint 175
Staged erase transport retries once only for confirmed 40P01 rollback with the same expected generation and still-valid session. Never retries 40001 or uncertain network outcomes. This is erase RPC retry, not automatic replay of general sync writes. Production flags and permissions remain restricted. QA pending.

## Checkpoint 176
Staged explicit initial import review/approval bridge methods. Approval binds the exact reviewed local snapshot, verified owner and initial server generation 1; changed snapshot or later generation rejects approval. No network write occurs during approval. Existing stale bindings cannot be reset by this method. Localized UI wiring, default preference and recovery handling, real authenticated QA remain pending. Production flags remain false.

## Checkpoint 177
Staged initial import UI in eight languages. Settings review button requires consent, online session and owner lock; review count is shown in explicit confirmation before snapshot-bound approval. Later generations remain blocked and local data retained. No production activation. Mock DOM tests added; real translation review, browser interaction with enabled flags and authenticated QA remain pending.

## Checkpoint 178
Added isolated Chromium app-level initial import test at 390/1280 px. Only intercepted HTML enables sync; external requests are blocked or mocked. Tests cancellation, eight-language reload, consent and actual staged approval with synthetic rows. Production flag unchanged. QA pending; physical devices, authenticated REST and recovery remain open.
