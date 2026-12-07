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
   ├── PostgreSQL / TimescaleDB :5432 (host :5433)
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
| **PostgreSQL** | TimescaleDB 16 | 5433 (host), 5432 (container) | Time-series sensor storage |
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

Scan the QR code with Expo Go. For an existing Keycloak realm, add `http://<HOST_IP>:8081/expo-return.html` to the valid redirect URIs for the `mobile-app` client. Update that URI when the LAN address or Expo port changes. Login with the default credentials (see Keycloak setup below).

---

## T-03 compressor failure scenario

Run the acceptance test from the repository root with Docker Desktop running, Python 3 and a configured local `.env`:

```sh
python3 scripts/t03/acceptance.py
```

The runner creates its own Compose project, database volumes and loopback ports. It installs the real Odoo add-on, loads 12 units of simulated vaccine lot `L-2045` on truck `T-03`, signs in through the mobile Keycloak client, and injects a compressor failure through the simulator API. A test second represents 30 seconds of telemetry. The assertions use sensor timestamps, including the full 15-minute tolerance at 2–8 °C. The runner checks warning recipients using a local Expo transport, stops Odoo during recovery, and verifies the resulting stock movement, maintenance request, lot history and quality decision. It removes the test containers and volumes on exit.

For an interactive demo in your own local development database, run these once from the repository root:

```sh
sh scripts/t03/provision.sh
docker compose up -d --build
```

Provisioning installs or updates the add-on and seeds missing demo records. Existing lots retain their location and disposition. After the shipment manifest reaches Core, trigger the failure:

```sh
curl -fsS -X POST http://localhost:8001/scenarios \
  -H 'Content-Type: application/json' \
  -d '{"unit_code":"T-03","scenario":"compressor_failure","duration_steps":100}'
```

The regular simulator uses wall-clock time. Restore cooling early with `DELETE /scenarios/T-03` after the excursion opens. The assigned driver can acknowledge the alert. The quality manager can scan `L-2045` to review and release or reject it after Odoo processes the exposure. Remote push on a phone requires a notification-enabled Expo development build, the project's EAS push credentials and a registered device token.

The T-03 reference scenario exercises one monitored lot and sensor on the truck. Core snapshots the cargo at the first out-of-range sample and retains it through an ERP outage. On closure, a durable job calculates shelf-life loss and records the excursion, stock transfer and maintenance request together in one Odoo transaction. Replaying the job uses the original excursion reference.

## Quality decisions and reviewer history

In Odoo, assign **Cold Chain Quality Manager** to the people authorized to release or reject quarantined lots. The buttons on the lot form open a confirmation dialog with a required reason. On mobile, grant the Keycloak realm role `QUALITY_MANAGER`. The gateway and Odoo Sync enforce this role. Odoo Sync obtains the reviewer name and subject from the signed token.

Open **Inventory → Lots/Serial Numbers → Quality Decision History** on the lot form to see the decision, reviewer, UTC timestamp (displayed in the user's timezone), source and reason. The stock transfer or scrap, expiry adjustment and read-only history entry commit together. A repeat submission of the same outcome, reviewer and reason leaves the original decision intact. Previously decided lots retain their existing status and comments. New history starts after the module upgrade.

Upgrade the installed `cold_chain` module and assign **Cold Chain Quality API Relay** only to the Odoo Sync service account. The T-03 provisioning script grants it to the configured service account. Legacy queued quality decisions without an authenticated reviewer require resubmission by a quality manager.

Run `python3 scripts/t03/acceptance.py --quality-decisions` from the repository root for the T-03 regression and the mobile API and Odoo form decision tests.

## FEFO delivery picking in Odoo

When Odoo assigns a customer delivery for a tracked cold-chain product, it reserves eligible lots by their current expiration date. Equal expiry dates use receipt order, and undated lots follow dated lots. Lots under quality review, rejected lots and stock in quarantine locations or their bins are excluded. If eligible stock runs out, the delivery stays partially reserved.

Run the three-lot acceptance scenario from the repository root. It receives stock, quarantines the first-expiring lot, reserves and validates a delivery, and checks a second delivery with insufficient eligible stock.

```bash
python3 scripts/t03/acceptance.py --fefo
```

## Multi-lot loads on T-03

Core snapshots the cargo at the first breach. It measures continuous time outside each product’s limits separately for every valid probe. The truck opens one excursion when a probe qualifies for any lot. Every lot that qualifies during the episode stays linked to that excursion, including after a restart. The common product range is the intersection of the loaded profiles. If the profiles have no common range, each lot still uses its own limits and tolerance.

On recovery, Odoo Sync estimates shelf-life loss using each affected product’s Q10 and the unit’s temperature history for the incident. Odoo links the affected lots to one excursion and moves their quantities to quarantine in one transaction. The excursion summary shows the largest individual loss. The lot history and release decision use the lot-specific loss. Existing Odoo databases should upgrade the `cold_chain` module to install the lot-specific loss field.

Run `python3 scripts/t03/acceptance.py --multi-lot` from the repository root. The isolated test carries 12 units of lot A (2–8 °C) and seven of lot B (2–12 °C), both with a 15-minute tolerance. It holds T-03 at 9 °C for 16 simulated minutes, restores it to 6 °C and checks Odoo inventory and move identities before and after outbox replay.

## CF-A sensor reliability

CF-A and CF-B each have two simulated probes. CF-A uses `SEN-100` and `SEN-CF-A-2`. Both vaccine rooms default to 2–8 °C with a 15-minute tolerance. Each synchronized Odoo lot uses its own product profile. Existing sensor and room IDs retain their historical readings.

Core adds the configured offset to each temperature before storage and threshold evaluation. Administrators can set an offset with `PUT /api/v1/admin/sensors/{sensorCode}/calibration` and a JSON body such as `{"offsetC":1.0}`. Changes apply to future observations. The unit sensor endpoint exposes calibration, health, and last accepted temperature for each probe.

A jump of at least 4 °C within a minute is withheld. For longer intervals the jump threshold scales at 4 °C/minute. A subsequent reading within 1 °C of the candidate can establish a real change. Explicit fault diagnostics, impossible values (outside −80 to 80 °C or 0 to 100% humidity), and inconsistent consecutive jumps mark a probe faulty. Duplicate or older timestamps from the same probe cannot update its state. A watchdog checks every five seconds and marks probes offline after five minutes of silence, even when the entire room stops transmitting. Accepted telemetry restores the probe with a fresh timer after a gap.

One valid probe must itself remain out of range for the full tolerance before an excursion opens. Another probe's timer cannot contribute. Recovery requires at least one valid probe and all valid probes in range. With no valid measurements, an existing excursion stays open. The web and mobile unit charts and the forecast service use the valid-probe mean. Per-probe calibrated readings remain available at `/api/v1/readings`.

Run the T-03 and two-probe CF-A acceptance tests together from the repository root.

```sh
python3 scripts/t03/acceptance.py --with-cfa
```

The CF-A test uses the real broker and authenticated gateway. It checks calibration, replay, spikes, independent timers, acknowledgment, restart, and recovery. Its final silence check waits five real minutes with the simulator stopped.

## REC-09 compressor degradation

The simulator cycles the compressor with a thermostat. During `compressor_degradation` its cooling capacity gradually falls while the motor still runs. The telemetry includes the observed motor state, door state and ambient temperature. The scenario name stays inside the simulator.

Core sends valid unit temperatures and equipment observations to the AI anomaly endpoint. The detector examines up to four minutes of observations. Sustained warming with the motor running and the door closed is scored against an Isolation Forest trained on simulated healthy cooling rates. A high score opens an `ANOMALY` alert and queues one preventive request on the linked Odoo equipment. Evidence of effective cooling rearms the alert for a later episode. Unknown or incomplete telemetry leaves the episode unchanged.

On an existing Odoo installation, upgrade the `cold_chain` module to install the maintenance request reference field. Link the compressor equipment to its monitoring unit using `cold_unit_code`. The acceptance fixture configures the T-03 compressor and vaccine lot automatically.

Run the isolated acceptance scenario from the repository root.

```sh
python3 scripts/t03/acceptance.py --rec09
```

The run prints the authenticated alert, temperature at detection, first reading above 8 °C, lead time and Odoo request ID. The test replays the outbox action and checks that the same request is retained. The simulator uses 30 seconds of event time per second of wall time.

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
