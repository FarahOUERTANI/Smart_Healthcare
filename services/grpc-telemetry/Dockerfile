# Contexte de build : racine du projet (voir docker-compose.yml)
# La même image sert au serveur gRPC et au capteur IoT virtuel (commande différente).
FROM node:22-alpine
WORKDIR /app/services/grpc-telemetry
COPY services/grpc-telemetry/package*.json ./
RUN npm install --omit=dev
COPY services/grpc-telemetry/src ./src
COPY contracts /app/contracts
ENV PORT=50051
EXPOSE 50051
CMD ["node", "src/server.js"]
