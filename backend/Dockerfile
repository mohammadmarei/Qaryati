# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Qaryati backend (NestJS) image
#
# Stages:
#   deps     install all dependencies (cached while package*.json is unchanged)
#   dev      hot-reload development server (used by docker-compose.dev.yml)
#   build    compile TypeScript to dist/
#   runtime  minimal production image: compiled code + production deps only
# ---------------------------------------------------------------------------

ARG NODE_VERSION=24-alpine

FROM node:${NODE_VERSION} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS dev
ENV NODE_ENV=development
COPY . .
EXPOSE 3000
CMD ["npm", "run", "start:dev"]

FROM deps AS build
COPY . .
RUN npm run build \
 && npm prune --omit=dev

FROM node:${NODE_VERSION} AS runtime
ENV NODE_ENV=production
WORKDIR /app

# Run as the unprivileged "node" user that ships with the official image.
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node

EXPOSE 3000

# Uses Node's built-in fetch, so no extra packages (curl/wget) are needed.
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/main"]
