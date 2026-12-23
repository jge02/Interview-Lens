FROM node:22-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY prisma prisma
RUN npm ci
COPY . .
RUN npm run build
USER node
CMD ["sh","-c","./node_modules/.bin/prisma migrate deploy && exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p 3211"]
