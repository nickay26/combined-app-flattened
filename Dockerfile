FROM node:22-slim
WORKDIR /app

# LibreOffice turns Metro's filled Excel forms into PDF; the CJK fonts are needed
# for the Japanese and Burmese text in those forms and in School Forms' pages.
RUN apt-get update && apt-get install -y --no-install-recommends libreoffice-calc fonts-noto-cjk fonts-noto-core && rm -rf /var/lib/apt/lists/*

# One package.json for the whole app (Metro + School Forms share express/mysql2/dotenv).
COPY package.json package-lock.json ./
RUN npm install --omit=dev

# Everything the combined server needs - one flat project, no per-app subfolders.
COPY server.js metro-app.js school-routes.js ./
COPY lib ./lib
COPY public ./public
COPY pages ./pages
COPY scripts ./scripts

ENV PORT=4000 DATA_DIR=/data
VOLUME /data
EXPOSE 4000
CMD ["node", "--no-warnings", "server.js"]
