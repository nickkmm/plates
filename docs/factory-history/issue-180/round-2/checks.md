GATE: PASS
COMMIT: 638c714764565c7f33f89f506c533f7ae595e4e0

## Summary
- CI on PR #299: passed (waited 6 min)
- Repo rules (checks.sh without the Python checks): passed
- Protected paths: none changed
- New Markdown files the spec doesn't name: none
- Commit 638c714

## CI
| Check | Result | Link |
|---|---|---|
| CodeQL | pass | https://github.com/nickkmm/plates/runs/158990189488 |
| nginx | pass | https://github.com/nickkmm/plates/actions/runs/51450309462/job/158989804325 |
| test | pass | https://github.com/nickkmm/plates/actions/runs/51450309462/job/158989804807 |
| Analyze (actions) | pass | https://github.com/nickkmm/plates/actions/runs/51450309382/job/158989804157 |
| Analyze (python) | pass | https://github.com/nickkmm/plates/actions/runs/51450309382/job/158989803559 |
| frontend | pass | https://github.com/nickkmm/plates/actions/runs/51450309462/job/158989804675 |

## Protected paths
None changed.

## Repo rules
Exit 0:

```
== Using Python 3.11.9 at .venv/Scripts/python
== No secrets or real business data are tracked
== No new code comments
No new comments in 81 changed code file(s)
== Dev dependencies
== Python checks skipped: SKIP_PY_CHECKS=1 (the factory gate reads them from CI)
== Check shell scripts
== Factory scripts
```
