# Contexte de build : racine du projet (voir docker-compose.yml)
FROM node:22-alpine
WORKDIR /app/services/soap-dossier
COPY services/soap-dossier/package*.json ./
RUN npm install --omit=dev
COPY services/soap-dossier/src ./src
COPY contracts /app/contracts
ENV PORT=8001
EXPOSE 8001
CMD ["node", "src/index.js"]
