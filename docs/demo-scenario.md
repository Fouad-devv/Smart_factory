# ColdChain ↔ Odoo — Demo Scenario

> End-to-end walkthrough for the integration demo. All steps are reproducible in the local Docker stack.

---

## Prerequisites

- All services healthy: `docker compose ps` → core, odoo-sync, gateway, postgres, keycloak, mosquitto, odoo
- Reference data seeded (run once): `docker compose --profile seed run --rm odoo-seed`
- Web app dev server running: `cd web-app && npm run dev`

---

## Step 1 — Dashboard Overview

1. Open `http://localhost:5173` and log in as **Quality Manager** (`quality_manager` / `password123`).
2. Dashboard KPI cards show:
   - Total active alerts
   - Open excursions
   - **Lots quarantined** (amber card) — currently 0 if no excursion has occurred
3. Unit grid shows all 7 cold units (CF-A, CF-B, CF-C, PT-01, FZ-01, FZ-02, T-03) with live temperature badges.

---

## Step 2 — Inspect a Unit's Stock

1. Click on **CF-A** (Vaccine Cold Room).
2. Scroll to the **"Stock in this unit"** section.
3. Table shows 3 vaccine lots (VAC-HBV-2026-01/02/03) with:
   - Product name, expiration date, excursion count, shelf-life lost
   - Quality badge: green **OK**

---

## Step 3 — Trigger a Temperature Excursion

Simulate a sensor reading that breaches the 2–8 °C vaccine threshold by publishing via MQTT:

```bash
docker exec coldchain-mosquitto mosquitto_pub \
  -t "coldchain/CF-A/readings" \
  -m '{"sensorId":1,"temperature":12.5,"humidity":65}'
```

Within ~10 seconds:
- CF-A status card turns red (EXCURSION)
- An alert appears in the alert panel ("Temperature excursion started")
- Core enqueues `SHIPMENT_EXPOSURE` outbox action for all lots in CF-A

---

## Step 4 — Odoo Sync Processes the Excursion

Wait up to 60 seconds for odoo-sync to process the outbox. Verify in logs:

```bash
docker logs coldchain-odoo-sync --tail=20
```

Expected log lines:
```
[OutboxProcessor] Processing action SHIPMENT_EXPOSURE id=…
[OdooSync] Created cold.excursion id=… for unit CF-A
[OdooSync] Quarantined lots [1,2,3] → quality_status=in_review
```

In Odoo (`http://localhost:8069`), navigate to **Cold Chain → Excursions** to confirm a new excursion record. Navigate to **Inventory → Lots** — VAC-HBV-2026-01/02/03 show quality status **In Review**.

---

## Step 5 — Dashboard Reflects Quarantine

Refresh the web dashboard (auto-refreshes every 5 min via RefSync). The **Lots quarantined** KPI card now shows **3**.

---

## Step 6 — Quality Manager Reviews and Decides

### Via Web App (mobile scan flow for demo):
1. Go to **Lots** page, filter by "In Review".
2. Click a lot → scan barcode or enter lot name manually.
3. Submit decision: **Released** or **Rejected** with comment.

### API call equivalent:
```bash
curl -X POST http://localhost:8080/api/v1/quality/decision \
  -H "Authorization: Bearer <JWT>" \
  -H "Content-Type: application/json" \
  -d '{"lot_id":1,"decision":"released","comment":"Temperature excursion brief; product within spec."}'
```

After submission:
- Odoo lot quality status updates to **released** (or **rejected**)
- Audit log records `QUALITY_RELEASED` with username and comment
- Dashboard quarantine count decreases on next RefSync cycle (≤5 min)

---

## Step 7 — Audit Log

Navigate to **Audit Log** in the web app:

| Filter | Expected entries |
|--------|-----------------|
| All | All system actions |
| Alerts | ALERT_ACKNOWLEDGED entries |
| Excursions | EXCURSION_ACKNOWLEDGED entries |
| Lots | QUALITY_RELEASED / QUALITY_REJECTED with reviewer name |
| Users | USER_CREATED / USER_UPDATED from admin panel |

Each entry shows action label, truncated entity ID with copy button, performer username, and relative timestamp.

---

## Step 8 — Acknowledge the Alert

1. Go to **Alerts**, find the EXCURSION alert for CF-A.
2. Click **Acknowledge**, enter action taken: "Moved product to backup freezer, notified QM."
3. Alert moves to acknowledged state; audit log records `ALERT_ACKNOWLEDGED`.

---

## Cleanup / Reset

To reset excursion state for a re-run:

```bash
# Remove excursion and reset lots in Core DB
docker exec -it coldchain-postgres psql -U postgres -d coldchain_db -c \
  "UPDATE excursion SET status='closed' WHERE status='open';"

# Reset lot quality status in Odoo (via JSON-RPC or Odoo UI)
# Inventory → Lots → set quality_status back to 'ok' for VAC-HBV lots
```

---

## Architecture Reference

```
Mobile/Web  ──► API Gateway (8080) ──► Core Service (8081)
                                    └──► odoo-sync (8082) ──► Odoo (8069)
                                              ↑
                                    RefSync every 5 min (lots, thresholds, locations)
                                    OutboxProcessor every 60 s (excursions, quarantine, maintenance)
```
