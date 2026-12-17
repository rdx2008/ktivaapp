# Build a partir da RAIZ do monorepo:  docker build -f apps/web/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --ignore-scripts
COPY packages/shared ./packages/shared
COPY apps/web ./apps/web
# Sem turbo aqui: o binário dele é glibc e não roda no Alpine (musl).
RUN npm run build -w @plataforma/shared \
 && npm run build -w @plataforma/web

FROM node:24-alpine
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
# output: 'standalone' com outputFileTracingRoot na raiz do monorepo
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
# Arquivo estático: confirma que o Next responde sem depender da API nem do banco.
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=5 CMD wget -qO- http://127.0.0.1:3000/engajeme-icone.svg > /dev/null || exit 1
CMD ["node", "apps/web/server.js"]
