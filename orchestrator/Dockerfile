# Contexte de build : racine du projet (voir docker-compose.yml)
FROM node:22-alpine
WORKDIR /app/orchestrator
COPY orchestrator/package*.json ./
RUN npm install --omit=dev
COPY orchestrator/src ./src
COPY contracts /app/contracts
ENV PORT=8004
EXPOSE 8004
CMD ["node", "src/index.js"]
