# Feedback 1

From @nickkmm after the job escalated.

Feedback on PR #201: the human added the frontend job to .github/workflows/test.yml in commit d2887b3 (exactly the block from build.md), so the BLOCKED requirement 10 is done; do not edit that workflow again. Finish the job: update the docs/ARCHITECTURE.md CI/CD test.yml row to mention the frontend job, confirm the new frontend CI check passes on the PR (fix the front end if it fails on Linux), then run the gate, review and approval as usual.
