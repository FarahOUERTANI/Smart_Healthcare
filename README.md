# 🏥 Smart Healthcare — Plateforme d'Hôpital Connecté & Suivi de Santé à Domicile

Projet de **Service Oriented Computing** (3ᵉ année ING GINF, 2026-2027).

La plateforme rassemble **4 services**, chacun avec un protocole différent (**SOAP, REST, GraphQL, gRPC**). Elle les complète par :

- un **orchestrateur**, qui automatise la prise en charge d'une alerte médicale à domicile ;
- une **API Gateway**, point d'entrée unique ;
- un **client web React**.

Chaque composant tourne dans son propre conteneur Docker.

---

## 1. Architecture

```
                         ┌──────────────────────────┐
                         │  Client Web (React/Vite) │  :3000
                         │  Nginx en production     │
                         └────────────┬─────────────┘
                                      │ HTTP / SSE  (/api/*)
                         ┌────────────▼─────────────┐
                         │       API Gateway        │  :8080
                         │  proxy + façades JSON    │
                         └─┬──────┬──────┬──────┬───┘
            /api/soap/*    │      │      │      │  /api/telemetry/*
         ┌─────────────────┘      │      │      └──────────────────┐
         │          /api/rest/*   │      │ /api/graphql            │
┌────────▼────────┐  ┌────────────▼──┐ ┌─▼───────────────┐ ┌───────▼──────────┐
│ SOAP  :8001     │  │ REST  :8002   │ │ GraphQL  :8003  │ │ gRPC  :50051     │
│ Dossier patient │  │ Portail       │ │ Tableau de bord │ │ Télémétrie IoT   │
│ & CNAM (legacy) │  │ & rendez-vous │ │ médical         │◄┤ & alertes        │
└────────▲────────┘  └───────▲───────┘ └───────▲─────────┘ └──▲────────▲──────┘
         │                   │                 │              │        │ stream
         │          ┌────────┴─────────────────┴──────────────┴─┐  ┌───┴──────────┐
         └──────────┤        Orchestrateur  :8004               │  │ Capteurs IoT │
                    │ processus métier « alerte à domicile »    │  │ virtuels     │
                    └───────────────────────────────────────────┘  └──────────────┘
```

| Composant | Protocole | Technologie | Port | Contrat |
|---|---|---|---|---|
| `services/soap-dossier` | SOAP 1.1 | Node.js + `soap` | 8001 | [`contracts/dossier.wsdl`](contracts/dossier.wsdl) |
| `services/rest-portail` | REST | Express + Swagger UI | 8002 | [`contracts/openapi.yaml`](contracts/openapi.yaml) |
| `services/graphql-dashboard` | GraphQL | Apollo Server | 8003 | [`contracts/schema.graphql`](contracts/schema.graphql) |
| `services/grpc-telemetry` | gRPC | `@grpc/grpc-js` | 50051 | [`contracts/telemetry.proto`](contracts/telemetry.proto) |
| `orchestrator` | (client des 4) | Node.js | 8004 | — |
| `gateway` | HTTP / SSE | Express + `http-proxy-middleware` | 8080 | — |
| `client` | HTTP | React + Vite (Nginx en prod) | 3000 | — |

### Pourquoi ce protocole pour chaque service ?

- **SOAP**, pour le dossier patient et la CNAM. Ce service simule un système institutionnel « legacy ». SOAP fournit un **contrat strict (WSDL/XSD)**, des **SOAP Faults** normalisées et des messages XML certifiables, ce qu'exigent les organismes d'assurance.
- **REST**, pour le portail patient. Il expose des **ressources CRUD** simples (patients, créneaux, rendez-vous, ordonnances). C'est le protocole le plus léger, et il est documenté avec OpenAPI.
- **GraphQL**, pour le tableau de bord. Le médecin récupère **en une seule requête** exactement les champs utiles : profil, dernières constantes, alertes, traitement et historique. On évite ainsi le sur-chargement (*over-fetching*) et les allers-retours multiples.
- **gRPC**, pour la télémétrie. Il apporte le **streaming bidirectionnel**, des messages binaires Protobuf compacts et une faible latence, ce qui convient aux flux continus des capteurs et aux alertes urgentes.

### Rôle de l'API Gateway

- **Point d'entrée unique** `/api/*` pour le client : proxy vers REST, GraphQL et l'orchestrateur.
- **Traduction de protocoles**. Un navigateur ne peut parler ni gRPC natif ni SOAP confortablement. La Gateway expose donc :
  - `POST /api/soap/:operation` : une façade JSON vers SOAP, qui renvoie aussi les enveloppes XML ;
  - `GET /api/telemetry/stream` : un flux **Server-Sent Events** alimenté par **un seul** abonnement gRPC, redistribué à tous les navigateurs ;
  - `POST /api/telemetry/alerts` : un appel gRPC unaire `TriggerAlert`.
- **Supervision** : `GET /api/health` agrège l'état des 5 services. La Gateway journalise aussi tous les accès.

---

## 2. Processus métier orchestré (Partie A)

**Prise en charge automatisée d'une alerte médicale à domicile** ([`orchestrator/src/workflow.js`](orchestrator/src/workflow.js)) :

| # | Protocole | Étape |
|---|---|---|
| 1 | **gRPC** | Réception d'une alerte **CRITICAL** dans le flux `SubscribeAlerts` (crise cardiaque, détresse respiratoire, chute…) |
| 2 | **SOAP** | `consulterDossier` : identité, groupe sanguin, allergies, antécédents |
| 3 | **SOAP** | `verifierDroitsCNAM` : droits ouverts ou fermés, régime (APCI 100 % ou standard 80/50 %) |
| 4 | **REST** | `POST /urgences` : **envoi d'une ambulance** (crise cardiaque, chute…) ou **réservation d'une consultation d'urgence** |
| 5 | **SOAP** | `emettreFeuilleDeSoins` : feuille de soins certifiée (signature SHA-256) |
| 6 | **GraphQL** | Mutation `creerFicheIntervention` : la fiche enrichie apparaît sur le tableau de bord, et le patient passe en risque `CRITIQUE` |

**Gestion des erreurs : l'urgence vitale prime.**

- Si la vignette CNAM est expirée (patient **P005**) ou si le service SOAP est indisponible, l'ambulance part quand même. La feuille de soins est alors marquée `EN_ATTENTE_REGULARISATION`.
- Le workflow se termine avec le statut `TERMINE`, `PARTIEL` ou `ECHEC`, selon les étapes qui ont échoué.
- Chaque étape est chronométrée et diffusée en temps réel au client (SSE).

---

## 3. Lancer le projet

### Option A — Docker (recommandé)

Prérequis : **Docker Desktop** démarré.

```bash
docker compose up --build
```

| URL | Contenu |
|---|---|
| http://localhost:3000 | **Client web** |
| http://localhost:8080/api/health | État de tous les services |
| http://localhost:8002/docs | Swagger UI (REST / OpenAPI) |
| http://localhost:8001/ws/dossier?wsdl | WSDL (SOAP) |
| http://localhost:8003 | Apollo Sandbox (GraphQL) |

Pour arrêter : `docker compose down`.

### Option B — Sans Docker (Node.js ≥ 20)

```bash
npm run install:all   # installe les dépendances de tous les services
npm run dev           # lance les 8 processus (services, capteurs, gateway, client)
```

Ouvrez ensuite http://localhost:3000.

### Tests de bout en bout

Les services doivent être démarrés (par Docker ou par `npm run dev`).

```bash
npm test
```

Les 10 tests passent par la Gateway et couvrent :

- **SOAP** : WSDL, droits APCI, vignette expirée, SOAP Fault ;
- **REST** : CRUD complet, conflit 409, validation 400 ;
- **GraphQL** : filtres et dossier consolidé ;
- **gRPC** : dernière mesure ;
- **orchestration complète** : les 6 étapes dans l'ordre, puis vérification de la fiche dans GraphQL.

---

## 4. Le client web

| Page | Service | Fonctionnalités |
|---|---|---|
| **Surveillance temps réel** | gRPC | Constantes en direct des 5 patients (FC, SpO₂, T°, TA, FR, chute), courbe cardiaque, alertes en direct, bouton « Simuler l'alerte », suivi des workflows étape par étape |
| **Tableau de bord médical** | GraphQL | Statistiques, filtres (service, risque, pathologie, recherche), dossier consolidé en une requête, fiches d'intervention (prendre en charge / clôturer) |
| **Portail patient** | REST | Créneaux disponibles, prise, modification et annulation de rendez-vous, profil, ordonnances |
| **Dossier & assurance CNAM** | SOAP | Les 5 opérations, avec affichage des enveloppes XML requête/réponse et test d'une SOAP Fault |

---

## 5. Données de démonstration

| Patient | Service | Particularité |
|---|---|---|
| P001 Ahmed Ben Salah | Cardiologie | Insuffisance cardiaque, **APCI 100 %** |
| P002 Fatma Trabelsi | Pneumologie | BPCO : épisodes de désaturation, filière privée |
| P003 Mohamed Gharbi | Gériatrie | Parkinson : **chutes**, APCI |
| P004 Salma Jaziri | Endocrinologie | Diabète type 1, risque faible |
| P005 Karim Bouaziz | Cardiologie | HTA sévère, **vignette CNAM expirée** (droits fermés) |

Les capteurs IoT virtuels ([`services/grpc-telemetry/src/sensor.js`](services/grpc-telemetry/src/sensor.js)) envoient une mesure par seconde et par patient. Ils simulent aussi des épisodes aléatoires propres à chaque pathologie. La fréquence de ces épisodes se règle avec `ANOMALY_RATE`.

**Nomenclature CNAM simulée :**

- actes cotés en lettres-clés : C, CS, V, K, B, Z, AMI, TRS ;
- taux de remboursement : 80 % ou 50 % en régime standard, 100 % en APCI ;
- vignette avec date de fin de validité ;
- plafond annuel pour les filières privée et remboursement.

---

## 6. Structure du dépôt

```
contracts/            WSDL · OpenAPI · SDL GraphQL · .proto  (documentation technique)
services/
  soap-dossier/       Service SOAP (+ Dockerfile)
  rest-portail/       Service REST (+ Dockerfile)
  graphql-dashboard/  Service GraphQL (+ Dockerfile)
  grpc-telemetry/     Service gRPC + capteurs IoT virtuels (+ Dockerfile)
orchestrator/         Processus métier (+ Dockerfile)
gateway/              API Gateway (+ Dockerfile)
client/               Client web React (+ Dockerfile Nginx)
tests/                Tests de bout en bout
docker-compose.yml    Lancement de toute la plateforme
```

> Les données sont stockées **en mémoire**, et chaque microservice possède ses propres données. Un redémarrage remet donc la démonstration à zéro.
