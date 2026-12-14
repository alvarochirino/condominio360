# Gateway OCPP — construir desde la raíz del repositorio:
#   docker build -f apps/ocpp-gateway/Dockerfile -t condominio360-ocpp .
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/ocpp-gateway/package.json apps/ocpp-gateway/
RUN npm ci --workspace @condominio360/ocpp-gateway --include-workspace-root
COPY apps/ocpp-gateway apps/ocpp-gateway
RUN npm run build -w @condominio360/ocpp-gateway

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/ocpp-gateway/package.json ./apps/ocpp-gateway/package.json
COPY --from=build /app/apps/ocpp-gateway/dist ./apps/ocpp-gateway/dist
WORKDIR /app/apps/ocpp-gateway
USER node
EXPOSE 9000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://localhost:9000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
