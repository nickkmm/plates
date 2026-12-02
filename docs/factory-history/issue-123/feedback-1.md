# Feedback 1

From @nickkmm after the job escalated.

The repo owner nickkmm explicitly authorizes the builder to edit docker-compose.yml and web.Dockerfile as the spec describes; rerun the build round. Bring the branch up to date with main first (#124-#127 merged since). Also set API_INTERNAL_URL in the front service's environment in docker-compose.yml, pointing to the internal Flask API (http://web:8000); PR #208 (#127) added that variable and it must never point to an external host.
