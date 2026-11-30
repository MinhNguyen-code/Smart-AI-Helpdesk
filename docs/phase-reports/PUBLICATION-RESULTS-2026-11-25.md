# Publication and acceptance results — 25/11/2026

## Completed observed acceptance

Owner-assisted real Google sign-in in Edge covered END_USER → IT_AGENT → ADMIN → END_USER. One synthetic ticket with image was created, classified P1, assigned, acknowledged, publicly answered and resolved. Administrative access was denied for END_USER/IT_AGENT; another reporter's ticket was hidden from END_USER. ADMIN read Rules/SLA/users/dashboard. API restart retained ADMIN's session and identical ticket/attachment/comment/history/notification records. END_USER opened the reply notification and read the resolved ticket afterwards. Details: [real acceptance report](REAL-GOOGLE-ACCEPTANCE-2026-11-25.md).

Two UI defects were fixed with three new regression cases: missing persisted attachment/history immediately after creation, and temporary session-probe failures incorrectly shown as logout. Full UI tests: **15/15**, build PASS both in the combined worktree and the clean UI publication snapshot.

## Independent published groups

All branches depend on unmerged PR #2 head `505baa8`. No PR was merged or marked ready for review. The active root branch/index were preserved by using temporary Git indexes; original local changes and raw acceptance evidence remain present. Pending workflow/AI/routing assets and reference directories were not cleaned or enabled.

| Draft PR | Unique group | Observed GitHub CI |
| --- | --- | --- |
| [#3](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/pull/3) | UI/acceptance, head `0888d74` | [Run 45528875045](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/actions/runs/45528875045): unit/build/audit and MySQL jobs PASS. |
| [#4](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/pull/4) | Worker lifecycle, head `d107532` | [Run 45529016408](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/actions/runs/45529016408): both jobs PASS. Clean local backend snapshot 27/27. |
| [#5](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/pull/5) | Direct-negation priority hotfix, head `bd519b7` | [Run 45529134223](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/actions/runs/45529134223): both jobs PASS. Clean local unit 6/6. |
| [#6](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/pull/6) | Isolated database recovery/read-load and observation-log support, final head `c4074dd` | First [run 45529986795](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/actions/runs/45529986795) on `0faadb5`: both jobs, 9/9 integration, 14-table restore and artifact retention PASS. Follow-up [run 45530657633](https://github.com/MinhNguyen-code/Smart-AI-Helpdesk/actions/runs/45530657633) on `c4074dd`: both jobs and recovery/artifact steps also PASS. |

The GitHub connector refused PR creation with integration permissions 403. The authorized drafts were instead created through the owner's existing GitHub browser session, and their numbers, heads and draft state were verified. No review/comment was submitted as the owner's approval and no repository permission was changed.

PR #2's actual description was updated in the browser to distinguish its successful 9/9 CI result from combined-local-worktree Google acceptance and to link the four separate drafts. GitHub API confirmed the changed description at 09:10 (UTC+07), original head `505baa8`, still open/unmerged. No separate conversation comment or approving review was submitted.

## Operational evidence scope

First recovery CI used Node 24.22.3 and an isolated MySQL service. Source/restore schema and canonical row hashes matched for all **14 tables**, including a synthetic ticket/comment/session/notification/outbox fixture. SQL dump was not uploaded; a seven-day JSON artifact was retained. This is database-only recovery, not attachment-file restoration or production recovery.

Measured GET detail reads after five warmups: **104 samples, zero errors**, single synthetic ticket, real Express/MySQL, concurrency 1/4/8. p95 **11.398 / 14.954 / 20.412 ms** with 8/32/64 samples respectively. This is not write load, browser rendering, Google authentication or production capacity.

Local observation started with health/ready/web returning 200. The new `availability-20261125.jsonl` campaign preserves historical logs and avoids mixing previous gaps into a new period. Schedule: Mon–Fri 08:00–17:00 Asia/Ho_Chi_Minh, one-minute sampling. The monitor is a local session process, not installed for reboot autostart. Use the same `MONITOR_LOG_FILE` when reporting. Uptime remains **NOT_VERIFIED** until ten business days and at least 95% minute coverage.

## Owner decisions and remaining limits

Retain the **three-state MVP**. No PENDING_USER/CLOSED migration or backend workflow patch applied. SMTP explicitly deferred. Alias/fuzzy/evidence v2, four-unit routing and AI/provider integration are future feature work. No destructive test, schema migration, backup restore or cleanup apply was executed against a local/non-CI database. The labelled manual acceptance ticket remains for audit.

Overall **PARTIAL** beyond the observed accepted scenario: unapproved Google-account rejection in a real browser, every authorization mutation, file-system backup recovery, long-term availability and other production acceptance have not been established. PR #2 and all four drafts still require owner review/integration; passing isolated branch CI does not verify an unmerged combined release.
