# Game server image (P4.10). Build from the repo root:
#   docker build -f apps/server/Dockerfile .
# Node runs the TypeScript sources directly, so there is no build step: the image holds the
# production dependencies of the server and the workspace packages it imports (sim, protocol).

FROM node:26-slim AS deps
WORKDIR /app
# Keep in step with "packageManager" in the root package.json (Node no longer ships Corepack).
RUN npm install --global pnpm@12.26.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY packages/sim/package.json packages/sim/
COPY packages/protocol/package.json packages/protocol/
RUN pnpm install --frozen-lockfile --prod --filter '@zodiac/server...'

FROM node:26-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app ./
COPY packages/sim/src packages/sim/src
COPY packages/protocol/src packages/protocol/src
COPY apps/server/src apps/server/src
USER node
EXPOSE 2567
# Node itself is PID 1 so SIGTERM reaches the drain in main.ts.
CMD ["node", "apps/server/src/main.ts"]
