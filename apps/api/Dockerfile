FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages packages
RUN --mount=type=secret,id=build_ca \
    if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi && \
    npm ci --fetch-retries=1 --fetch-timeout=30000 --no-audit --no-fund
COPY --chown=node:node . .
RUN npm run db:generate && npm run build -w @aimee/api
ENV NODE_ENV=production
USER node
EXPOSE 3001
CMD ["node","apps/api/dist/apps/api/src/main.js"]
