# BETWEEN US | Project status and handoff
Updated: 2026-12-09. Application version: 0.10.6.
Repository: https://github.com/TmOriginal-AI/between-us
Live app: https://tmoriginal-ai.github.io/between-us/
QA: https://github.com/TmOriginal-AI/between-us/actions

## Working agreement
Stabilize existing functionality before adding features. Work through phases in order where possible; deferred real-account checks remain open. Fix defects and rerun regression. Bump application version only for application changes; 1.0.0 only after acceptance. No changes to real accounts or personal data during automated testing. Use synthetic browser fixtures; distinguish mock tests from actual backend and device tests. User will perform real-account checks when at a computer. Stay on free service tier. No credentials or personal records in this public file.
Update this file only at QA run numbers divisible by five. Chat capacity cannot be measured reliably.

## Roadmap
1. Accounts/authentication: 7/13 checklist items (54%); actual signup, verification, login/recovery/password/logout checks remain to be completed as applicable.
2. Security/privacy: 5/7 checklist items (71%, not a security score). Practical authorization tests and leaked-password protection remain open; paid tier not approved.
3. Navigation: completed defined mock checklist; actual device/account acceptance still pending.
4. Functionality: planned initial mock coverage completed, including calendar event creation and deletion in run 133; actual backend acceptance pending.
5. Couple synchronization: all nine planned mock groups passed; actual backend synchronization and cross-pair isolation remain open.
6. Location/time: 12/12 initial mock groups passed; real checks remain open.
7. UI/languages: 12/12 groups have initial coverage; native-speaker and actual device acceptance pending.
8. Performance/stability: 9/9 initial groups covered; production latency, long-duration memory and offline upgrade acceptance pending.
9. Regression: final planned mock regression pending run 135; run 134 passed 162 PASS markers. Actual backend and device acceptance remain open.
10. Acceptance: pending.

## Latest verified QA
Run 29: https://github.com/TmOriginal-AI/between-us/actions/runs/47350047970 - 66 PASS (33 per viewport), shared memory creation, date, reload, deletion confirmation and partner entry visibility. No assertion errors.
Run 28: https://github.com/TmOriginal-AI/between-us/actions/runs/47348819459 - 64 PASS, couple task proposal, cancellation, deletion, acceptance, completion and reopening.
Run 30: https://github.com/TmOriginal-AI/between-us/actions/runs/47351252837 - 68 PASS, emotional sharing/update/reload/withdrawal.
Run 32: https://github.com/TmOriginal-AI/between-us/actions/runs/47352532691 - 70 PASS, daily answer/reveal/reload/withdrawal.
Run 33: https://github.com/TmOriginal-AI/between-us/actions/runs/47356783132 - 72 PASS, calendar navigation and selected date persistence.
Run 34: https://github.com/TmOriginal-AI/between-us/actions/runs/47357534488 - 74 PASS (37 per viewport), leap year, month length, navigation limits and today. No reported assertion errors.
All five paired-space action groups passed mock checks. Calendar event creation/deletion browser test upload was blocked; not committed. Independent calendar logic checks and six month-transition calculations completed.
Run 26: https://github.com/TmOriginal-AI/between-us/actions/runs/47346725325
Commit 88e4b0adf32648bb059cf255099912078eba407d. Completed successfully: 62 PASS markers, 31 per viewport (390 and 1280 px), no reported assertion errors. These are grouped mock browser checks, not 62 independent production tests.
Workflow: .github/workflows/qa-auth-navigation.yml. Playwright Chromium, local HTTP server, mocked auth and REST, service workers blocked.
Run 24: 58 PASS, personal nickname persistence/removal and unpaired space access.
Run 25: 60 PASS, paired tabs, partner fixture display and action visibility.
Run 26: 62 PASS, shared message creation, reload persistence, deletion and preservation of partner message.
Earlier coverage: guest route locks, auth forms/rejected login, mock recovery PKCE, refresh and timeout, account-scoped local data isolation, navigation/history, actions and journal lifecycle, personal check-in creation/update/history, guided conversation steps/history/deletion.
Node 20 action deprecation warning previously observed; action upgrade deferred.

Run 36: https://github.com/TmOriginal-AI/between-us/actions/runs/47368088014 - 76 PASS, settings validation.
Run 37: https://github.com/TmOriginal-AI/between-us/actions/runs/47368915062 - 78 PASS, synthetic local reset and account isolation.
Run 38: https://github.com/TmOriginal-AI/between-us/actions/runs/47373773754 - 80 PASS, read-only calendar recurrence and task display, 40 per viewport.

Run 40: https://github.com/TmOriginal-AI/between-us/actions/runs/47378431408 - 82 PASS, automatic incoming message refresh.
Run 41: https://github.com/TmOriginal-AI/between-us/actions/runs/47380036080 - 84 PASS, automatic partner task status refresh.
Run 42: https://github.com/TmOriginal-AI/between-us/actions/runs/47382125122 - 86 PASS (43 per viewport), automatic shared memory refresh. No assertion errors.

Run 43: https://github.com/TmOriginal-AI/between-us/actions/runs/47383388359 - 88 PASS, emotional refresh.
Run 45: https://github.com/TmOriginal-AI/between-us/actions/runs/47384998843 - 90 PASS, daily answer refresh.
Run 46: https://github.com/TmOriginal-AI/between-us/actions/runs/47386361033 - 92 PASS, simulated connectivity events.
Run 47: https://github.com/TmOriginal-AI/between-us/actions/runs/47394023859 - 94 PASS, overlapping incoming update and local draft.

Run 48: https://github.com/TmOriginal-AI/between-us/actions/runs/47400994008 - 96 PASS, separate synthetic pair views after reload.
Run 50: https://github.com/TmOriginal-AI/between-us/actions/runs/47404675002 - 98 PASS (49 per viewport), live synthetic pair changes without reload; no assertion errors.

## Phase 5 progress
All nine planned initial mock browser groups passed. Actual backend authorization, concurrent writes, real account synchronization and real connectivity failure remain unverified. Next phase: location and time QA.

## Phase 4 remaining work
Settings and read-only calendar display checks passed. Calendar event creation/deletion remains open; do not retry blocked operation unchanged or bypass restrictions. Do not mark actual synchronization or backend permissions verified from mock results.
Existing paired fixture route: **/rest/v1/rpc/between_us_*; inspect current workflow and account.html before editing. Restore unpaired mock after paired checks. Verify logs and report exact run URL. No application version bump for workflow-only changes.

## Implemented fixes and open risks
- 0.9.9.2/3: consistent clock/date placement, clock icon and navigation changes; location settings centralized in account.
- 0.10.0: protected routes hidden until verified confirmed nonanonymous account; account navigation guarded; service worker route handling.
- 0.10.1: local storage scoped to account ID; legacy unscoped data preserved but not automatically assigned. Recovery/migration of legacy data remains unresolved.
- 0.10.2: 12-second request timeout covers response body in index/account.
- 0.10.3: renamed renderHistory to avoid overriding window.history; navigation regression passed.
- Database: seven private tables with RLS and no direct anon/authenticated table grants; 29 private functions and 28 public wrappers reviewed. Four private pair operations hardened against anonymous JWTs. Five supporting FK indexes added and verified valid; performance benefit not measured. Practical cross-pair isolation not yet tested.
- Password change end-to-end mock write attempt was blocked by tool safety checks; not committed. Do not retry the blocked operation unchanged or bypass restrictions. Real checks remain deferred.
- Potential transient auth redirect loop remains to investigate. No claim of production readiness.
- Location catalogue prior audit: 254 countries/territories, 6,191,039 records against selected source, 1,893 without timezone, 3 unassigned country records. Formal location/time QA still pending.

## Resume instructions
Read this file and current repository code. Verify latest QA run before making changes. Continue phase 7 with UI and language QA; phase 4 calendar writes remain open, without adding features. Report actual results and remaining limitations in Hebrew. Provide direct GitHub Actions run links. Update this checkpoint only at QA run numbers divisible by five.


## Phase 6 checkpoint through run 55
- Run 52: https://github.com/TmOriginal-AI/between-us/actions/runs/47405972302 - 100 PASS, zone validation and local day boundaries, Israel seasonal offsets.
- Run 53: https://github.com/TmOriginal-AI/between-us/actions/runs/47417775148 - 102 PASS, automatic and manual zone selection logic.
- Run 54: https://github.com/TmOriginal-AI/between-us/actions/runs/47418807409 - failed because mocked pair status omitted personal clock preferences.
- Run 55: https://github.com/TmOriginal-AI/between-us/actions/runs/47419679216 - 104 PASS, 52 per viewport, corrected mock status and local preferences across navigation and reload. No application code changes.
- Seven of twelve checklist items have initial automated coverage; real account persistence and physical device testing remain open. Next: clock and date consistency across screens, then location autocomplete, canonical selection, catalogue and couple zone synchronization. Next checkpoint by run 60 or phase completion.


## Phase 6 checkpoint through run 60
- Run 57: https://github.com/TmOriginal-AI/between-us/actions/runs/47421097068 - failed vertical clock alignment on mobile.
- Version 0.10.4 aligns shared header geometry in account.html and index.html and updates service worker cache.
- Run 60: https://github.com/TmOriginal-AI/between-us/actions/runs/47422089347 - 106 PASS, 53 per viewport, clock/date/header consistency across tested screens within 2 CSS pixels. No assertion errors.
- Eight of twelve phase 6 checklist items have initial automated coverage. Remaining: location autocomplete, canonical selection, catalogue validation, couple zone synchronization. Real account persistence and physical device testing remain open. Next checkpoint by run 65 or phase completion.


## Phase 6 completion checkpoint through run 65
- Run 62 (47424851551): 108 PASS, autocomplete normalization and ranking using fixtures.
- Run 63 (47427947012): 110 PASS, canonical selection and dependent field invalidation using fixtures.
- Run 64 (47429177254): 112 PASS, real country catalogue and Israeli regional/locality data loading. Not an exhaustive global record scan.
- Run 65 (47431409382): 114 PASS, 57 per viewport, shared couple zone independent of personal zone and refreshed mocked server status. No assertion errors.
- Phase 6: 12/12 planned groups have initial automated coverage. Application version 0.10.4. Real two-account synchronization, actual persistence, physical devices, full location picker interaction and exhaustive global catalogue validation remain open. Earlier deferred checks remain open. Do not label the application production-stable solely on these results.

## Phase 7 checkpoint through run 72
- Run 68 (47434177818): passed recursive translation dictionary completeness checks in both viewports. Run 67 failed before the corrected check.
- Run 69 (47445425367): passed after conversation navigation label changes in four languages; deployment 132 succeeded.
- Run 70 (47483447079): passed after daily answer sharing message changes; deployment 133 succeeded.
- Run 71 (47489565080): passed after selected daily question wording changes; deployment 134 succeeded.
- Run 72 (47490061724): passed after selected French, Russian and German wording changes; deployment 135 succeeded.
- Phase 7: 1/12 groups verified (dictionary completeness); language quality review remains partial. Existing QA success does not establish linguistic quality or physical device acceptance. Remaining groups: language quality, switching, persistence, RTL/LTR, draft preservation, mobile, desktop, visual consistency, accessibility, overflow and UI regression.
- Application version still 0.10.4; text changes since that checkpoint should be included in the next version bump. Workflow update attempt was blocked; do not retry unchanged or bypass. Next: continue language review and independently verify language switching. Update checkpoint after five additional QA runs or phase completion.


## Phase 7 checkpoint through run 83
- QA browser runs 80–83 passed with 116 PASS markers each in the verified logs; latest run: https://github.com/TmOriginal-AI/between-us/actions/runs/47513649087. Deployment 145 succeeded: https://github.com/TmOriginal-AI/between-us/actions/runs/47513648087.
- MASTER QA run 3: https://github.com/TmOriginal-AI/between-us/actions/runs/47509358703 — 613 PASS, 8 NOT RUN. Public UI only, four widths and eight languages; external requests and service workers blocked. Previous 32 accessibility failures resolved by correcting location input ARIA attributes.
- Runs 81–83: 25 wording corrections across eight languages. Review is partial, not native-speaker certification or exhaustive linguistic validation.
- Phase 7 mapping: 7.1 dictionary completeness, 7.7 basic mobile, 7.8 basic desktop, 7.12 current UI regression have initial coverage (4/12). 7.2 linguistic quality partial; 7.3 switching, 7.4 persistence, 7.5 direction, 7.6 drafts, 7.10 accessibility, 7.11 overflow have partial public UI coverage but internal gaps; 7.9 header geometry passed, wider design review pending.
- Next: review remaining translation text, then focus on internal language switching, persistence, direction and drafts together. Do not repeat public tests as new coverage. Real backend/account/device acceptance remains deferred. Version remains 0.10.4; no claim of production readiness.


## Phase 7 checkpoint through run 85
- Run 85: https://github.com/TmOriginal-AI/between-us/actions/runs/47515824832, 116 PASS markers, dictionary completeness at both widths. Deployment 147 succeeded: https://github.com/TmOriginal-AI/between-us/actions/runs/47515823787.
- Run 84 documentation-only regression succeeded. Run 85 added 11 wording corrections, bringing runs 81–85 to 36 corrections. Phase 7 remains 4/12 initial groups covered; linguistic review partial.
- User requested documentation checkpoints at multiples of five QA runs only. Next regular checkpoint: run 90. Continue remaining language review and internal UI gaps without repeating public coverage.


## Phase 7 checkpoint through run 90
- Run 90: https://github.com/TmOriginal-AI/between-us/actions/runs/47522675193, 116 PASS markers including eight-language dictionary completeness at 390 and 1280 widths. Deployment 152 succeeded: https://github.com/TmOriginal-AI/between-us/actions/runs/47522674388.
- Runs 87–90 added 36 net wording corrections, bringing the cumulative total since run 81 to 72. Main-screen dictionary review completed; internal account dictionary and question arrays still require review. Run 89 introduced a French question perspective error, corrected before run 90.
- Phase 7 remains 4/12 groups with initial coverage. Next: internal translation review, then internal language switching, persistence, direction and drafts. No production-readiness claim. Next regular documentation checkpoint: run 95.


## Phase 7 checkpoint through run 95
- Run 95: https://github.com/TmOriginal-AI/between-us/actions/runs/47534515872, 116 PASS markers; deployment 157 succeeded: https://github.com/TmOriginal-AI/between-us/actions/runs/47534514857.
- Runs 91–95 succeeded. Runs 94 and 95 added 40 wording corrections in account.html, including navigation, validation, location and shared time zone labels. Earlier runs 92–93 refined account wording and daily questions.
- Phase 7 remains 4/12 initial groups covered. Internal linguistic review and question arrays remain partial; next complete remaining review, then internal language switching, persistence, direction and drafts. No production readiness claim.
- Application version remains 0.10.4. Plan to bump to 0.10.5 at phase 7 completion, update service worker cache and changelog, and verify cache behavior separately. Next documentation checkpoint: run 100.


## Phase 7 checkpoint through run 100
- Runs 96–100 succeeded. Run 100: https://github.com/TmOriginal-AI/between-us/actions/runs/47539764480, 116 PASS markers; deployment 162 succeeded: https://github.com/TmOriginal-AI/between-us/actions/runs/47539763521.
- Run 96 was documentation only. Runs 97–100 added 144 wording changes (13, 13, 99, 19 respectively). Daily question arrays contain 365 unique entries per language; recurring question wording reviewed, not exhaustive semantic validation. Emotional labels and task categories aligned across languages.
- Phase 7 remains 4/12 initial groups covered. Remaining task template review (48 per language), internal string and semantic review gaps, then internal language switching, persistence, direction and drafts. Real backend and device acceptance remain deferred.
- Version remains 0.10.4; next regular checkpoint run 105. Version 0.10.5 planned at phase 7 completion, including cache and changelog updates.


## Phase 7 checkpoint through run 105
- Runs 101–105 succeeded. Run 102 refined 32 task templates across seven languages; run 103 refined 12 internal strings; run 104 added textarea draft preservation.
- Run 105: https://github.com/TmOriginal-AI/between-us/actions/runs/47564361510; 118 PASS markers verified in logs, including internal eight-language switching, persistence, direction, calendar draft and selected viewport checks at 390 and 1280 px.
- Initial coverage: 7/12 groups (58.3%): 7.1, 7.3, 7.4, 7.5, 7.7, 7.8, 7.12. Remaining: linguistic quality, broader draft coverage, visual consistency, accessibility and overflow. Real devices and backend acceptance remain deferred. Deployment 167 not independently verified.
- Version 0.10.4; next regular checkpoint run 110. Group remaining checks where feasible; do not claim exhaustive linguistic or accessibility validation from automated checks.

## Checkpoint 115 (2026-12-06)
- Version 0.10.5 saved in index.html, account.html and sw.js; CHANGELOG.md created. Deployment not independently verified.
- Run 112: https://github.com/TmOriginal-AI/between-us/actions/runs/47610775137 — 120 PASS.
- Run 113: https://github.com/TmOriginal-AI/between-us/actions/runs/47611588368 — 124 PASS; local mock navigation 73–79 ms.
- Run 114: https://github.com/TmOriginal-AI/between-us/actions/runs/47614253761 — 128 PASS; 24 navigation cycles and connectivity recovery with service workers blocked. Heap samples stable within each short run; not proof against leaks.
- Run 115: https://github.com/TmOriginal-AI/between-us/actions/runs/47614819244 — 131 PASS; mock sync add/remove round trip about 10.11 s, warm Israel catalogue 6416 rows, load 5.4–6.7 ms, search 31.22–31.43 ms. Active Chromium service worker installed shell and excluded account.html from tested cache. Offline upgrade and actual device/backend acceptance pending.
- Next: inspect polling cadence and cost before any change; phase 9 consolidated regression. No paid services or real account changes. Next documentation checkpoint 120.

## Checkpoint 125 (includes deferred checkpoint 120)
- Run 118: https://github.com/TmOriginal-AI/between-us/actions/runs/47629934606 - 133 PASS; four overlapping pair-scoped mock reads, 351–352 ms versus summed 1401–1405 ms.
- Release 0.10.6 updated application footer, shell cache, QA expectations and changelog across runs 119–123. Individual intermediate outcomes not verified here. Run 123: https://github.com/TmOriginal-AI/between-us/actions/runs/47634006226 - 133 PASS.
- Run 124: https://github.com/TmOriginal-AI/between-us/actions/runs/47638384894 - 136 PASS; obsolete shell cache cleanup, unrelated cache preservation, offline private navigation blocked and online recovery.
- Run 125: https://github.com/TmOriginal-AI/between-us/actions/runs/47653315503 - 136 PASS; checkout and setup-node upgraded to v5, Node 20 action warning absent; internal punycode deprecation warning remains. Test runtime Node 22 unchanged.
- Phase 9 ongoing. Production deployment, real backend authorization, physical devices, calendar writes and other deferred acceptance checks remain unverified. No paid tier changes. Next documentation checkpoint 130.


## Checkpoint 130 (prepared before QA run 130)
- Run 126: https://github.com/TmOriginal-AI/between-us/actions/runs/47657969012 - successful documentation-triggered regression.
- Run 127: https://github.com/TmOriginal-AI/between-us/actions/runs/47663826071 - 140 PASS markers; synthetic session and pair identity changes during polling prevent stale results from being applied at both tested viewport widths.
- Run 128: https://github.com/TmOriginal-AI/between-us/actions/runs/47667505879 - 144 PASS markers; near-expiry sequential fallback and simulated offline guard.
- Run 129: https://github.com/TmOriginal-AI/between-us/actions/runs/47673554016 - 148 PASS markers; simulated HTTP 503 task read failure isolated from other shared data and subsequent forced polling restored task data.
- Run 130 is the documentation-triggered full regression; outcome pending at this checkpoint. No new application changes since 0.10.6. Next documentation checkpoint 135.
- Phase 9 remains in progress. Next prioritize unresolved acceptance prerequisites and review remaining regression gaps instead of duplicating completed checks. Actual backend authorization, real accounts, physical devices, calendar writes and production deployment remain unverified. No paid services authorized.


## Checkpoint 135 (prepared before QA run 135)
- Run 130: https://github.com/TmOriginal-AI/between-us/actions/runs/47679151345 - 148 PASS.
- Run 131: https://github.com/TmOriginal-AI/between-us/actions/runs/47696965545 - 152 PASS; polling single-flight and hidden-document guards.
- Run 132: https://github.com/TmOriginal-AI/between-us/actions/runs/47697572517 - 154 PASS; unauthenticated and login-mode polling guards.
- Run 133: https://github.com/TmOriginal-AI/between-us/actions/runs/47698601205 - 158 PASS; synthetic calendar event creation, weekly recurrence, reload and deletion of recurring occurrences at both viewport widths. Previous mock calendar write gap resolved.
- Run 134: https://github.com/TmOriginal-AI/between-us/actions/runs/47699904517 - 162 PASS; synthetic password confirmation, reauthentication, update, global logout request, local session cleanup and subsequent login. Previous mock password change gap resolved. No real password changed.
- Run 135: documentation-triggered consolidated regression, outcome pending. If successful, planned phase 9 mock regression is complete and phase 10 acceptance can begin. Version remains 0.10.6; no application code changes in this checkpoint.
- Acceptance still requires actual account lifecycle, backend authorization and cross-pair isolation, real synchronization and calendar/password writes, physical device and offline upgrade checks, production deployment verification and outstanding language/accessibility/performance validation. No claim of production readiness or complete security. Stay on free tier; no real account mutations without user participation. Next regular documentation checkpoint 140.

## Checkpoint 140 (prepared before QA run 140)
- Phase 10 acceptance in progress; nine-item corrective package, target version 0.10.7. Current version 0.10.6 pending package completion.
- Runs 136, 137 and 138 successful: RTL task count, French connection wording, local location validation feedback. Focused acceptance pending.
- Run 139: https://github.com/TmOriginal-AI/between-us/actions/runs/47847573089 - success; mocked partner name polling and message draft preservation at 390 and 1280 px. Real two-account acceptance pending.
- Run 140: consistent accessible account header icon on both page shells; duplicate account links removed, existing eight-language labels reused. Outcome pending. Five of nine fixes implemented subject to QA. Next: explanatory tab descriptions; next checkpoint 145.

## Checkpoint 145 (prepared before QA run 145)
- Run 140: 166 PASS; run 141: 168 PASS, localized section descriptions. Run 142 failed due to ambiguous QA submit selector. Run 143: 170 PASS, localized date controls and leap day. Run 144: 172 PASS, mock account language persistence and independent metadata. No browser QA warnings in successful runs.
- Corrective package: 8/9 implemented; item 9 in progress. Applied additive personal-records schema in Supabase; RLS enabled and forced, owner-only policies, anonymous access and direct authenticated DELETE denied, revisions and tombstones protected. Table verified empty; no existing personal data uploaded or modified. SQL snapshot retained in repository. Actual role isolation tests and client synchronization still pending.
- Security advisor: seven informational private-schema RLS/no-policy findings and existing leaked-password-protection warning; no new personal-table finding. No paid service changes.
- Run 145: documentation/schema checkpoint regression; outcome pending. Next: test owner isolation and develop client merge/outbox with conflict handling before enabling upload. Version remains 0.10.6; next regular checkpoint 150.

## Checkpoint 150 (prepared before QA run 150)
- Run 145: 172 PASS. Run 146 and duplicate 147 stuck queued without jobs; identical-tree retry 148 passed 173 checks. Run 149 passed 174 checks including client retry, owner guard and conditional transport. No warnings/errors in successful runs.
- Live database rollback-only test passed owner read/update, cross-owner read/write denial, anonymous JWT denial, revision guard and tombstone protection. No QA records remained; no personal data moved.
- Run 150 stages a local-storage bridge, legacy snapshot guard, reconstruction validation and application hooks. Sync flag remains false; no production upload or legacy DB replacement. Mock tests pending. Conflict resolution UI, atomic activation, real device acceptance and production verification remain required. Eight of nine fixes completed; 0.10.6 retained. Next regular checkpoint 155.

## Checkpoint 155 (prepared before QA run 155)
- Runs 150–154 passed 175, 176, 177, 178 and 179 PASS markers respectively, with no logged warnings/errors. Run 151 introduced conflict choices and eight-language strings; run 152 added recoverable migration and original backup; run 153 tested two simulated devices and isolated account; run 154 protected deferred downloads, conflict decisions and partial acknowledgements. These are mock/client tests, not live end-to-end acceptance.
- Run 155 adds explicit release, verified-owner and consent gates plus draft protection tests. Production release flag remains false; no consent setter is exposed, no user data uploaded. Version 0.10.6; 8/9 fixes completed. Run 155 outcome pending.
- Outstanding release blockers: real authenticated REST and multi-device acceptance with dedicated QA identities; conflict choice persistence through live app navigation; cross-tab coordination and offline auth policy; localized privacy/consent/status UI; deletion/backup retention semantics; PWA module caching and physical-device testing. Do not enable production upload or bump version until these are addressed. Next regular checkpoint 160.

## Checkpoint 160 (prepared before QA run 160)
- Run 155 initial attempt cancelled during Chromium installation; retry passed 180 checks. Runs 156, 157, 158 and 159 passed 181, 182, 183 and 184 PASS markers respectively, with no logged warnings/errors. Run 156 staged privacy UI in eight languages; 157 added per-owner Web Locks and stale snapshot guard; 158 verified live REST anonymous and malformed-token rejection; 159 added local reset blocking and backup removal. Authenticated live REST acceptance explicitly skipped because dedicated QA sessions were not configured.
- Run 160 adds public sync-module precaching and actual browser checks of the disabled privacy controls at 390/1280 px. QA outcome pending. No private page, session token or user data is included in the service worker cache. Version remains 0.10.6, 8/9 completed.
- Release decision: HOLD. Dedicated authenticated QA sessions, write/read/delete acceptance, physical-device tests, explicit recovery after local reset, cloud deletion semantics, consent persistence and final navigation/conflict handling are not yet verified. Do not treat green mock tests as release approval. No production upload enabled. Next regular checkpoint 165 if needed.

## Checkpoint 165 (prepared before QA run 165)
- Runs 160–164 passed 187, 188, 189, 190 and 191 PASS markers respectively; no logged warnings/errors. Run 160 browser privacy and PWA cache; 161 device-scoped consent; 162 release hold checks; 163 explicit local-reset recovery; 164 staged cloud payload tombstones and retry.
- Run 165 stages generation fencing protocol and tests. No production schema or user data changed. A server-side atomic generation barrier is still required before exposing cloud erasure; client checks alone are not sufficient.
- Release HOLD: authenticated dedicated QA sessions, real physical devices, server fence integration, cloud deletion UX and backup retention policy remain unverified. Version 0.10.6, 8/9 complete. Next checkpoint 170 if needed.

## Checkpoint 170 (prepared before QA run 170)
- Runs 165–169 passed 192, 192, 193, 194 and 194 PASS markers, respectively. Run 166 deployed owner-scoped generation guard; 167 generation-aware REST transport; 168 staged bridge binding; 169 private atomic erase with no client execute permission. Real database rollback-only tests passed, no QA rows remained.
- Run 170 stages localized erase controls and RPC transport with independent disabled gate. No callable RPC deployed; no user data changed. QA outcome pending. Version 0.10.6, 8/9 complete.
- Release HOLD: actual authenticated REST acceptance, reviewed import/rebind UX, concurrent transactions, callable erase wrapper, physical devices, retention policy and local reset integration remain open. Next regular checkpoint 175 if needed.

## Checkpoint 175 (prepared before QA run 175)
- Runs 170–174 passed 195, 195, 196, 197 and 199 PASS markers, respectively, no logged warnings/errors. Restricted erase RPC deployed; rollback-only role isolation and live unauthenticated denial passed. Isolated PostgreSQL concurrency tests passed both insertion orders and UPDATE/erase conflict with transaction retry.
- Run 175 stages one bounded automatic retry of the erase RPC only after explicit PostgreSQL deadlock rollback (40P01), with unchanged expected generation and session guard. No retry on stale generation, unknown outcome, timeout or authorization failure. QA pending. No production grants or data changes.
- Release HOLD: dedicated authenticated REST acceptance, reviewed initial import and generation rebind, safe controlled RPC grants, physical-device checks, local/cloud reset integration and retention policy remain open. Version 0.10.6, 8/9 complete. Next regular checkpoint 180 if needed.

## Checkpoint 180 (prepared before QA run 180)
- Run 178: https://github.com/TmOriginal-AI/between-us/actions/runs/48261450271 - success, isolated enabled-browser import checks. Runs 176–177 staged snapshot-bound approval and localized controls.
- Run 179: https://github.com/TmOriginal-AI/between-us/actions/runs/48266789419 - success, 281 log lines containing PASS (not independent test count), all 31 steps successful; no GitHub warning/error annotations, internal punycode deprecation remains. Dedicated authenticated REST explicitly not executed. Manual disposable-account acceptance script added but not run.
- Run 180 adds offline fail-closed checks for the manual acceptance script; outcome pending. No real credentials, data or grants changed. Version 0.10.6; 8/9 corrective items; release HOLD. Dedicated authenticated acceptance, generation rebind, controlled RPC grants, physical devices, local/cloud reset and retention remain open. Next checkpoint 185.


## Checkpoint 185 (prepared before QA run 185)
- Runs 181 and 182 passed dedicated authenticated REST CRUD, isolation, tombstone and stale-edit recovery; automatic regression passed. Run 183 failed a stale static assertion; run 184 passed 283 PASS log markers and deployed QA-only gate. Production sync and cloud erase remain disabled.
- Physical Windows/Android QA-A: consent, initial approval cancellation, and bidirectional journal creation without reload passed. Deletion on Android did not disappear on Windows even after journal reload. Read-only Supabase inspection confirmed journal tombstone revision 2 and surviving record revision 1. No database changes made.
- Run 185 addresses a confirmed code limitation: applying synchronized state was restricted to home, even on journal reload. Allow application on journal only with empty unfocused default form, preserve existing draft/session/consent guards, and trigger sync on journal navigation. Regression assertions updated. Root cause of the observed device symptom remains provisional until physical retest; QA outcome pending. Version 0.10.6, release HOLD, next regular checkpoint 190.
