# Changelog

## 0.10.6
- QA patch: replace the plain offline account error with a localized recovery screen, bounded automatic retry on network return, and manual retry; preserve fail-closed authentication and private page exclusion.
- QA patch: Restore cloud preferences on a genuinely fresh device without treating default values as competing edits; preserve explicitly saved local preferences. Release gate unchanged.
- Parallelize four independent polling reads with a valid session; retain sequential fallback near expiry.
- Guard results against session or pair changes and offline state.
- Run 118 verified overlapping mock reads; real backend acceptance pending.

## 0.10.5
- Refined multilingual interface and couple task wording.
- Preserve textarea drafts during language changes.
- Expanded mock browser regression for eight languages, direction, persistence, accessibility and layout.
- Updated shell cache version. Real device, backend and native-speaker acceptance remain pending.
