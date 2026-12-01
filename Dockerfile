# The island's server: it serves the game's own files, and over the same address
# it keeps the rooms friends meet in.
FROM node:22-slim

WORKDIR /app

# The manifest first, so the dependency layer is kept until it changes.
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY . .

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

# The port is read from $PORT, which is 8080 here and whatever the host gives
# elsewhere.
CMD ["node", "server/index.js"]
