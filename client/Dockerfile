# Contexte de build : racine du projet (voir docker-compose.yml)
# Étape 1 : build de l'application React
FROM node:22-alpine AS build
WORKDIR /app
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

# Étape 2 : service des fichiers statiques + reverse proxy vers la Gateway
FROM nginx:1.27-alpine
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
