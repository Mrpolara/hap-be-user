# Dockerfile

FROM node:24.20.0-bookworm-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./



FROM base AS development
ENV NODE_ENV=development
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        git \
        gh \
        vim \
        tree \
        lsof \
        curl \
        procps \
        openssh-client \
    && rm -rf /var/lib/apt/lists/*
RUN npm ci
COPY . .
EXPOSE 1008
CMD ["npm", "run", "start:dev"]



FROM base AS build
ENV NODE_ENV=development
RUN npm ci
COPY . .
RUN npm run build



FROM base AS production-deps
ENV NODE_ENV=production
RUN npm ci --omit=dev



FROM node:24.20.0-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=production-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/drizzle ./drizzle
USER node

# Release step only. Holds pg_advisory_lock inside scripts/migrate.ts.
# docker build --target release && docker run --rm --env-file .env IMAGE
FROM runtime AS release
CMD ["node", "dist/scripts/migrate.js"]

# Default image. Does not migrate on boot.
FROM runtime AS production
CMD ["node", "dist/src/main.js"]
