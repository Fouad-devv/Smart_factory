# SmartFactory — Cold Chain Monitoring Platform

A full-stack IoT platform for real-time cold chain monitoring, built for pharmaceutical and food logistics. It tracks temperature and humidity across refrigerated storage units, detects excursions, predicts anomalies using machine learning, and synchronizes quality decisions with Odoo ERP.

---

## Architecture Overview

```
Mobile App (Expo/React Native)
        │
        ▼
API Gateway :8088  ──── Keycloak :8180 (OAuth2 / JWT)
   │        │
   ▼        ▼
Core     Odoo Sync :8082
Service   │
:8081     └── Odoo :8069 (ERP)
   │
   ├── PostgreSQL / TimescaleDB :5432
   ├── MQTT ◄── Simulator (sensor data)
   ├── WebSocket (STOMP real-time alerts)
   └── AI Service :8000 (predictions)
```

### Services

| Service | Tech | Port | Role |
|---|---|---|---|
| **API Gateway** | Spring Cloud Gateway | 8088 | JWT auth, routing, circuit breakers |
| **Core Service** | Spring Boot 3 / Java 21 | 8081 | Sensor ingestion, alerts, predictions |
| **Odoo Sync** | Spring Boot 3 / Java 21 | 8082 | Bidirectional ERP sync via JSON-RPC |
| **AI Service** | FastAPI / Python 3.11 | 8000 | LightGBM predictor, Isolation Forest |
| **Simulator** | FastAPI / Python 3.11 | 8001 | Physics-based MQTT sensor simulator |
| **Keycloak** | Keycloak 24 | 8180 | Identity & access management |
| **PostgreSQL** | TimescaleDB 16 | 5432 | Time-series sensor storage |
| **Redis** | Redis 7 | — | Rate limiting store |
| **Mosquitto** | Eclipse Mosquitto 2 | 1883 | MQTT broker |
| **Odoo** | Odoo 17 Community | 8069 | ERP (lots, quality decisions) |

---

## Mobile App

Built with **Expo 58 / React Native 0.88 / TypeScript**.

### Screens

| Screen | Description |
|---|---|
| **Login** | Keycloak OIDC login (Expo Auth Session) |
| **Dashboard** | Live list of all cold units with status badges |
| **Unit Detail** | Temperature chart (last 6h), AI 30-min prediction, readings |
| **Alerts** | Active alerts with acknowledge + corrective action |
| **Scan Lot** | QR/barcode scanner for lot tracking |
| **Quality Decision** | Accept / reject lot with ERP sync |
| **Profile** | User info and logout |

### Key Libraries

- **TanStack Query** — data fetching, caching, polling
- **Axios** — HTTP client with JWT injection and silent 401 refresh
- **@stomp/stompjs** — real-time WebSocket alerts
- **react-native-svg** — inline temperature charts
- **Expo Auth Session** — OIDC auth flow
- **Expo Secure Store** — secure token storage

---

## AI Service

Three models running in `ai-service/`:

| Model | Algorithm | Purpose |
|---|---|---|
| Temperature Predictor | LightGBM (gradient boosting) | 30-min temperature forecast |
| Anomaly Detector | Isolation Forest | Detects abnormal readings |
| Shelf Life Estimator | MKT / Q10 (deterministic) | Remaining shelf life calculation |

**Per-unit auto-retraining:** models train on each unit's real readings as they accumulate (triggers after 100 readings, retrains every 500). A freezer at −18°C gets its own model; a fridge at 4°C gets its own.

Check training status:
```
GET http://localhost:8000/models/units
```

---

## Getting Started

### Prerequisites

- Docker + Docker Compose
- Node.js 20+ and npm
- Expo Go app on your Android/iOS device

### 1. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and set your machine's local IP:

```env
HOST_IP=<your-local-ip>   # e.g. 192.168.1.42
```

> Find your IP: `ipconfig` (Windows) or `ip a` (Linux)

### 2. Start all services

```bash
docker compose up -d
```

First run takes a few minutes (builds Java JARs, downloads Python packages, initialises Keycloak realm and Odoo).

### 3. Verify services are up

```bash
docker compose ps
```

All containers should show `healthy` or `running`.

### 4. Run the mobile app

```bash
cd mobile-app
npm install
npx expo start --clear
```

Scan the QR code with Expo Go. Login with the default credentials (see Keycloak setup below).

---

## Keycloak Setup

Keycloak is pre-configured with the `coldchain` realm on first boot.

| URL | `http://<HOST_IP>:8180` |
|---|---|
| Admin console | `http://<HOST_IP>:8180/admin` |
| Admin user | `admin` / `smartFactory1234!` |
| Realm | `coldchain` |

Default user roles: `ADMIN`, `QUALITY_MANAGER`, `OPERATOR`, `DRIVER`, `MANAGER`

---

## API Reference

All requests go through the gateway at `http://<HOST_IP>:8088` and require a Bearer JWT token.

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/units` | GET | List all cold storage units |
| `/api/v1/units/{id}` | GET | Unit details |
| `/api/v1/readings` | GET | Sensor readings (`?unit_id=&since=&limit=`) |
| `/api/v1/alerts` | GET | Active alerts |
| `/api/v1/alerts/{id}/acknowledge` | POST | Acknowledge alert |
| `/api/v1/excursions` | GET | Temperature excursions |
| `/api/v1/predictions/unit/{id}` | GET | AI predictions for a unit |
| `/api/v1/lots/by-barcode/{code}` | GET | Lot lookup by barcode |
| `/api/v1/quality/decision` | POST | Submit quality decision to Odoo |
| `/ws` | WS | STOMP WebSocket for real-time alerts |

---

## Changing Host IP

When your machine's IP changes (new network, etc.):

1. Update `.env`:
   ```env
   HOST_IP=<new-ip>
   ```

2. Restart Keycloak:
   ```bash
   docker compose up -d --force-recreate keycloak
   ```

3. Restart Metro bundler:
   ```bash
   cd mobile-app
   npx expo start --clear
   ```

---

## Project Structure

```
SmartFactory/
├── gateway/              # Spring Cloud Gateway
├── core-service/         # Core business logic (Java/Spring Boot)
├── odoo-sync/            # Odoo ERP integration (Java/Spring Boot)
├── ai-service/           # ML models (Python/FastAPI)
├── simulator/            # Sensor simulator (Python/FastAPI)
├── mobile-app/           # React Native app (Expo)
├── keycloak/             # Realm configuration
├── mosquitto/            # MQTT broker config
├── odoo/                 # Odoo addons and config
├── scripts/              # DB init scripts
├── docker-compose.yml
└── .env
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| Mobile | React Native, Expo 58, TypeScript, TanStack Query |
| Gateway | Spring Cloud Gateway, Resilience4j, Redis |
| Backend | Spring Boot 3, Java 21, JPA, Flyway, STOMP/WebSocket |
| AI | FastAPI, LightGBM, scikit-learn, NumPy |
| Messaging | Eclipse Mosquitto (MQTT), STOMP over WebSocket |
| Auth | Keycloak 24, OAuth2, OpenID Connect, JWT |
| Database | PostgreSQL 16 + TimescaleDB, Redis |
| ERP | Odoo 17 Community |
| DevOps | Docker, Docker Compose, multi-stage builds |
