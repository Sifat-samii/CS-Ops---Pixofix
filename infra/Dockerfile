FROM node:22-bookworm-slim

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma
COPY prisma.config.ts ./prisma.config.ts
COPY lib/prisma-datasource-url.ts ./lib/prisma-datasource-url.ts
RUN MIGRATION_DATABASE_URL=postgresql://build:build@localhost:5432/build \
    pnpm install --frozen-lockfile

COPY . .
# Prisma generation needs a URL-shaped value, but must never read the office
# database credentials or a local .env during an image build.
RUN export MIGRATION_DATABASE_URL=postgresql://build:build@localhost:5432/build \
    && pnpm prisma generate \
    && pnpm build \
    && chown -R node:node /app/.next

ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["pnpm", "start"]
