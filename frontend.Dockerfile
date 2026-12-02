# The Next.js front end (frontend/), built with output: "standalone"
# (frontend/next.config.ts). Compose builds it with context: . (the repo root),
# so every COPY path starts at frontend/. Node major = frontend/.nvmrc.

FROM node:26.14.0-alpine AS deps
WORKDIR /app
# Dependencies first for better layer caching.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

FROM node:26.14.0-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY frontend/ ./
RUN npm run build

# Runtime: only the standalone server and the static assets, no node_modules
# from the build and no source.
FROM node:26.14.0-alpine AS runtime
WORKDIR /app
ENV PORT=3000 HOSTNAME=0.0.0.0 NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# frontend/public (logo_ingse.png): standalone does not copy it by itself.
COPY --from=build --chown=node:node /app/public ./public
# The node image's built-in non-root user (uid 1000).
USER node
EXPOSE 3000
CMD ["node", "server.js"]
