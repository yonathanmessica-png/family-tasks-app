FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js icons.js ./
COPY public ./public
ENV DATA_DIR=/data PORT=8080
VOLUME ["/data"]
EXPOSE 8080
CMD ["node", "server.js"]
