FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
COPY Prisma ./Prisma
RUN npm ci --include=dev && npx prisma generate --schema Prisma/postgres/schema.prisma
COPY src ./src
USER node
ENV NODE_ENV=production
EXPOSE 3000
CMD ["sh", "-c", "node node_modules/prisma/build/index.js migrate deploy --schema Prisma/postgres/schema.prisma && node src/server.js"]
