FROM node:20-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends libreoffice-impress fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --package-lock=false
COPY server ./server
COPY web ./web
ENV NODE_ENV=production PORT=3000 SLIDEPILOT_DATA_DIR=/data
EXPOSE 3000
CMD ["node", "server/index.js"]
