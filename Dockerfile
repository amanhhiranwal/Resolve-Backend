# The app as one image: the built editor, and the server that also serves it. `frontend` is the
# other repository, beside this one; compose.yaml says where.
FROM node:24-bookworm-slim AS editor
WORKDIR /app/frontend
COPY --from=frontend package.json package-lock.json ./
RUN npm ci
COPY --from=frontend index.html vite.config.js ./
COPY --from=frontend src ./src
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production
# pg_dump and pg_restore, for backups when the data is in PostgreSQL.
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY . ./
COPY --from=editor /app/frontend/dist /app/frontend/dist
# The only place the app writes to, apart from /tmp.
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 4321
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4321/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
