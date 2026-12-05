# One image: the API serves /v1 and the built web app. Migrations run when the API starts.
FROM node:24-slim AS build
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @mylife/web build

FROM node:24-slim
LABEL org.opencontainers.image.source=https://github.com/TheGoatedDev/mylife
# shortcut: the API runs from TypeScript through tsx, so dev dependencies ship too; add a bundle step if size matters.
WORKDIR /app
COPY --from=build --chown=node:node /app /app
ARG APP_VERSION=dev
ENV NODE_ENV=production PORT=3000 WEB_DIR=/app/apps/web/dist APP_VERSION=$APP_VERSION
USER node
WORKDIR /app/apps/api
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node_modules/.bin/tsx", "--import", "./src/instrumentation.ts", "src/main.ts"]
