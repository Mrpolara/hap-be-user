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
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        git \
        gh \
        vim \
        openssh-client \
    && rm -rf /var/lib/apt/lists/*
RUN npm ci
COPY . .
RUN npm run build



FROM base AS production-deps
ENV NODE_ENV=production
RUN npm ci --omit=dev



FROM node:24.20.0-bookworm-slim AS production
WORKDIR /app
ENV NODE_ENV=production
COPY --from=production-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/drizzle ./drizzle
USER node
CMD ["/bin/sh", "-c", "node dist/scripts/migrate.js && exec node dist/src/main.js"]