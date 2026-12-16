# Panel web — construir desde la raíz del repositorio:
#   docker build -f apps/web-admin/Dockerfile -t condominio360-web .
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web-admin/package.json apps/web-admin/
RUN npm ci --workspace @condominio360/shared --workspace @condominio360/web-admin --include-workspace-root
COPY packages/shared packages/shared
COPY apps/web-admin apps/web-admin
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build -w @condominio360/web-admin

FROM nginx:1.27-alpine
# La imagen de nginx procesa /etc/nginx/templates/*.template con envsubst al arrancar.
# API_UPSTREAM: host:puerto de la API (docker compose: api:3000; Railway: <api>.railway.internal:3000).
ENV PORT=80 API_UPSTREAM=api:3000 NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
RUN rm -f /etc/nginx/conf.d/default.conf
COPY apps/web-admin/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/apps/web-admin/dist /usr/share/nginx/html
EXPOSE 80
