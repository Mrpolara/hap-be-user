# Dockerfile

FROM node:24.20.0-bookworm-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./



FROM base AS development
ENV NODE_ENV=development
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



FROM node:24.20.0-bookworm-slim AS production
WORKDIR /app
ENV NODE_ENV=production
COPY --from=production-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
USER node
EXPOSE 1008
CMD ["node", "dist/main.js"]