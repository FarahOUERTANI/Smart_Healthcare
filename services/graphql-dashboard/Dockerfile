# Contexte de build : racine du projet (voir docker-compose.yml)
FROM node:22-alpine
WORKDIR /app/services/graphql-dashboard
COPY services/graphql-dashboard/package*.json ./
RUN npm install --omit=dev
COPY services/graphql-dashboard/src ./src
COPY contracts /app/contracts
ENV PORT=8003
EXPOSE 8003
CMD ["node", "src/index.js"]
