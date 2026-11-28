# Contexte de build : racine du projet (voir docker-compose.yml)
FROM node:22-alpine
WORKDIR /app/services/rest-portail
COPY services/rest-portail/package*.json ./
RUN npm install --omit=dev
COPY services/rest-portail/src ./src
COPY contracts /app/contracts
ENV PORT=8002
EXPOSE 8002
CMD ["node", "src/index.js"]
