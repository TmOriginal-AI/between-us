# Personal sync release acceptance
## Run 162 scope
Regression of staged functionality only. A green workflow does not approve production activation.
## Mandatory release evidence
- Dedicated QA accounts (not existing users): real authenticated REST create/read/update/tombstone, revision mismatch and cross-account denial.
- Two real devices: same-account sync, logout, revocation, interrupted network, conflict resolution and restart.
- User-facing local reset recovery and cloud deletion controls, with accurate eight-language privacy text.
- Browser concurrency acceptance, including stale local edits, and physical-device PWA validation.
- Explicit review of default preferences on a fresh device, local backup retention, and recovery after storage failure.
- All regression checks green; confirm deployment and version consistency before changing the release flag.
## Decision
HOLD. Keep version 0.10.6 and PERSONAL_SYNC_ENABLED=false. No authenticated QA sessions were supplied in prior runs. Never log or commit access tokens. Use dedicated test identities and synthetic data only. Do not interpret the skipped authenticated test as success.

## Run 164 cloud erasure preparation
Staged owner-scoped payload tombstoning with conditional revisions, explicit confirmation and final readback. No production UI or erasure invocation. Before exposing bulk erasure, enforce an account-wide server-side generation or equivalent write barrier to prevent stale devices from re-uploading previously unsynced records. Tombstones do not erase database backups or local copies on other devices. Live authenticated acceptance and retention policy remain required.
