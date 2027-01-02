# Build Stage 1. The build context is packages/.
FROM node:26.13.1-alpine AS builder
WORKDIR /build

COPY --from=ghcr.io/pnpm/pnpm:12.16.1-alpine /opt/pnpm /opt/pnpm
RUN ln -s /opt/pnpm/pnpm /usr/local/bin/pnpm
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY contracts ./contracts
COPY automation ./automation

RUN pnpm install --frozen-lockfile
RUN cd automation && pnpm build

# Build Stage 2 (ie just the esbuild out)
FROM node:26.13.1-alpine
ARG VERSION=unknown
ENV VERSION=$VERSION
WORKDIR /app
COPY --from=builder /build/automation/dist/main.js main.js
CMD ["node", "main.js"]
