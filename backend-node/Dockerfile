FROM node:20-alpine
WORKDIR /app

# Install dependencies (including dev for TS runtime)
COPY package*.json ./
RUN npm install

# Copy source and tsconfig
COPY tsconfig.json ./tsconfig.json
COPY src ./src

ENV NODE_ENV=production
EXPOSE 5000

# Run TypeScript directly via tsx
CMD ["npx", "tsx", "src/server.ts"]
