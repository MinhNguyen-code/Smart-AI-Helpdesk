# Proposed ticket permissions

Every action uses a currently active MySQL user. A session supplies identity only. Read and list use the same visibility scope as detail, comment reads and attachment downloads. Agent ownership is limited to assigned tickets, the unassigned queue, and tickets they themselves reported. End-User is limited to their own reports. Admin can see all records.

| Operation | Reporter | IT Agent handling someone else's ticket | Admin oversight |
| --- | --- | --- | --- |
| Create | Yes; active users of any role can report | Same | Same |
| View | Own reports | Unassigned queue or assigned to self | All |
| Claim | No self-assignment on own report | Only unassigned active tickets; self only | Assign action instead |
| Assign / reassign / unassign | No | No | Assign active IT Agent; reason for replacement/removal; unassign only OPEN |
| ACK, start, request information, resume, resolve | No | Assigned to self; action/state checks apply | Assigned ticket, reason required, same state/field checks |
| Public reply / attachment | Own nonterminal ticket | Own assignment and nonterminal ticket | Nonterminal assigned ticket, with oversight reason |
| Internal note | Never as reporter | Own assignment and nonterminal ticket | Nonterminal assigned ticket, with oversight reason |
| Confirm / reopen | Own RESOLVED ticket, regardless of reporter role | Only if actually the reporter | Only if actually the reporter |
| Manual priority edit | No | No | No per-ticket override until policy is approved; rules and SLA remain Admin-only |

An agent cannot handle their own report as staff even if a historic assignment exists. Neither reporter role nor Admin oversight grants a CLOSED mutation. Missing/out-of-scope ticket returns 404; forbidden action on a visible ticket returns 403; lost claim may return 404 once the winning assignment removes visibility. A stale version on a visible ticket is 409. Public history allows only public event types and checks that comment events refer to public comments on the same ticket. Unassigned agents and agent reporters see the public projection. Admin can see protected history under the oversight role; public projections never include oversight reasons or audit metadata.
