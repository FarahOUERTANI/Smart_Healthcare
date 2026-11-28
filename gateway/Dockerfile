# Contexte de build : racine du projet (voir docker-compose.yml)
FROM node:22-alpine
WORKDIR /app/gateway
COPY gateway/package*.json ./
RUN npm install --omit=dev
COPY gateway/src ./src
COPY contracts /app/contracts
ENV PORT=8080
EXPOSE 8080
CMD ["node", "src/index.js"]
