FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY backend ./backend
COPY scripts ./scripts
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "backend/server.js"]
