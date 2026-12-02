# Feedback 2

From @nickkmm after the job escalated.

the docker-compose.yml and web.Dockerfile edits are now done and pushed on factory/028-deploy-the-front-end (commit 3221d09: front service with API_INTERNAL_URL=http://web:8000 on internal only, proxy service nginx:1.30.8-alpine with the plates_web alias and 127.0.0.1:8090, web keeps edge without alias, gunicorn --access-logformat with X-Real-IP). Do not edit those two files again unless a check fails; pull the branch and finish the rest of the spec (CI nginx job, tests/test_nginx_conf.py, docs, antispam docstring, dependabot comment, frontend README), run the gate and reviews, and open the PR.
