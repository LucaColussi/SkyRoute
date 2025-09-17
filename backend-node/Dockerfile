FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
# Use npm install since no lockfile is committed
RUN npm install --omit=dev
COPY src ./src
ENV NODE_ENV=production
EXPOSE 5000
CMD ["node", "src/server.js"]
