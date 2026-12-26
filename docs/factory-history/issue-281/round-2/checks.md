GATE: PASS
COMMIT: 7388c233df6b03399d8bf34f132050fc7e83be51

## Summary
- CI on PR #303: passed (waited 6 min)
- Repo rules (checks.sh without the Python checks): passed
- Protected paths: none changed
- New Markdown files the spec doesn't name: none
- Commit 7388c23

## CI
| Check | Result | Link |
|---|---|---|
| CodeQL | pass | https://github.com/nickkmm/plates/runs/160447362536 |
| Analyze (python) | pass | https://github.com/nickkmm/plates/actions/runs/51895685457/job/160447190398 |
| test | pass | https://github.com/nickkmm/plates/actions/runs/51895685473/job/160447190362 |
| Analyze (actions) | pass | https://github.com/nickkmm/plates/actions/runs/51895685457/job/160447190110 |
| frontend | pass | https://github.com/nickkmm/plates/actions/runs/51895685473/job/160447190571 |
| nginx | pass | https://github.com/nickkmm/plates/actions/runs/51895685473/job/160447190606 |

## Protected paths
None changed.

## Repo rules
Exit 0:

```
== Using Python 3.11.9 at .venv/Scripts/python
== No secrets or real business data are tracked
== No new code comments
No new comments in 63 changed code file(s)
== Dev dependencies
== Python checks skipped: SKIP_PY_CHECKS=1 (the factory gate reads them from CI)
== Check shell scripts
== Factory scripts
```
