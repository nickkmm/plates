FROM python:3.11-slim

WORKDIR /srv

# Dependencies first for better layer caching.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Application code.
COPY app/ ./app/

EXPOSE 8000

# Serve the Flask app with gunicorn. `app.main:app` = module:Flask instance.
# --access-logfile - : every HTTP request (method/path/status/timing) to
# stdout, visible in `docker logs`/Dozzle -- off by default in gunicorn, so
# without this flag normal traffic produced NO log output at all (only the
# app's own current_app.logger.info calls and unhandled-exception tracebacks
# would show up). Doesn't include the username (gunicorn's %(u)s comes from
# WSGI's REMOTE_USER, which our token-cookie auth never sets) -- that's
# what the app.logger.info calls of the domain APIs (app/auth/login.py,
# app/orders/service.py, ...) are for.
# --access-logformat: gunicorn's default fields plus the X-Real-IP header.
# Behind two proxies (the informes nginx, then plates-proxy) %(h)s is only
# the proxy's address, so the last field is the real client IP passed
# through unchanged (see app/declarations/antispam.py, client_ip).
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "--workers", "2", "--timeout", "120", \
     "--access-logfile", "-", \
     "--access-logformat", "%(h)s %(l)s %(u)s %(t)s \"%(r)s\" %(s)s %(b)s \"%(f)s\" \"%(a)s\" %({x-real-ip}i)s", \
     "app.main:app"]
