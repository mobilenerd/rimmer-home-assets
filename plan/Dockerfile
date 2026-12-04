FROM node:22-alpine
WORKDIR /app
COPY package.json server.js seed.js tic.js ./
COPY public ./public
ENV NODE_ENV=production PORT=8080 BASE_PATH=/plan DATA_DIR=/data
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "--no-warnings", "server.js"]
