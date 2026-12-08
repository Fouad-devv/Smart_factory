# Integration Audit — ColdChain ↔ Odoo

**Date:** 2026-12-08  
**Audited by:** Claude Code

---

## 1. Architecture Overview

```
Core Service (Spring Boot :8081)
  └─ ShipmentMonitor detects excursion close / compressor fault
  └─ INSERTs row into pending_odoo_action (outbox pattern)

PostgreSQL coldchain_db
  └─ pending_odoo_action table (the bridge)

Odoo-Sync Service (Spring Boot :8082)
  └─ Polls pending_odoo_action every 60 s
  └─ Calls Odoo JSON-RPC as coldchain_sync user
  └─ Pushes reference data to Core cache every 5 min

Odoo 17 Community (:8069)
  └─ cold_chain custom module
  └─ cold.excursion, stock.lot (quality_status), maintenance.request
```

---

## 2. Root Causes Found (and fixed)

### RC-1 — Wrong Odoo database (FIXED)
**Symptom:** `Object cold.excursion doesn't exist` in odoo-sync logs.  
**Cause:** Odoo's `dbfilter` was absent, so it polled all PG databases. The `cold_chain`
module was only installed in the `odoo` database, but `odoo_db` (a separate empty DB) also
existed and was being hit.  
**Fix applied:**
- Added `db_name = odoo` and `dbfilter = ^odoo$` to `odoo/odoo.conf`
- The odoo-sync container already had `ODOO_DB=odoo` (from docker-compose env)
- Restarted Odoo → clean 38-module load

### RC-2 — cold_chain module dependency (FIXED)
**Symptom:** `cold_chain` module failed to load; `cold.excursion` model missing from ORM.  
**Cause:** `product_expiry` was not installed; `cold_chain` lists it as a required dependency.  
**Fix applied:**
```bash
docker exec coldchain-odoo odoo -d odoo --stop-after-init -i product_expiry
docker exec coldchain-odoo odoo -d odoo --stop-after-init -u cold_chain
```

### RC-3 — Unit code mismatch (TODO Step 1)
**Symptom:** ReferenceSyncService pushes 4 Odoo locations but Core has 7 units; only
CF-A and CF-B are matched by `cold_unit_code`.  
**Root cause:** Core unit codes use the original names (UNIT-003, UNIT-004 …) while Odoo
locations were created with the new canonical codes.

| Core unit_code | Core name           | Odoo cold_unit_code | Status    |
|----------------|---------------------|---------------------|-----------|
| CF-A           | Chambre froide A    | CF-A                | ✅ Matched |
| CF-B           | Chambre froide B    | CF-B                | ✅ Matched |
| UNIT-005       | Chambre froide C    | CF-C                | ❌ Mismatch |
| UNIT-004       | Pièce tempérée      | —                   | ❌ Missing  |
| UNIT-003       | Congélateur central | CF-D (wrong code)   | ❌ Mismatch |
| UNIT-006       | Congélateur Rabat   | —                   | ❌ Missing  |
| T-03           | Camion T-03         | —                   | ❌ Missing  |

**Fix:** V9 Flyway migration renames Core unit codes to canonical set.

### RC-4 — No reference data seeded (TODO Step 2)
**Symptom:** `Pushed 0 threshold profiles`, `Pushed 0 lots` in every RefSync cycle.  
**Cause:** Odoo has no products with temperature thresholds and no stock lots.  
**Fix:** `odoo-seed/seed.py` creates the full product/lot/equipment catalogue.

---

## 3. Current System State (post-fix)

| Check | Status |
|-------|--------|
| Odoo running on correct DB (`odoo`) | ✅ |
| cold_chain module installed | ✅ |
| cold.excursion registered in ORM | ✅ |
| coldchain_sync user exists (Administrator) | ✅ |
| odoo-sync authenticates to Odoo | ✅ |
| odoo-sync polls pending_odoo_action | ✅ (every 60 s, 0 rows pending) |
| RefSync pushes cold locations to Core | ✅ (4 locations) |
| RefSync pushes threshold profiles | ❌ (0 — no products seeded) |
| RefSync pushes lots | ❌ (0 — no lots seeded) |
| Core unit codes canonical | ❌ (3 mismatches, 2 missing) |
| cold_unit.odoo_location_id column | ❌ (column doesn't exist yet) |

---

## 4. Outbox Table Schema

```sql
CREATE TABLE pending_odoo_action (
    id           BIGSERIAL PRIMARY KEY,
    action_type  VARCHAR(50)  NOT NULL,  -- SHIPMENT_EXPOSURE | PREVENTIVE_MAINTENANCE | …
    payload      JSONB        NOT NULL,
    status       VARCHAR(20)  NOT NULL DEFAULT 'pending',
    attempts     INTEGER      NOT NULL DEFAULT 0,
    next_retry   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    last_error   TEXT
);
```

**Supported action types:** `SHIPMENT_EXPOSURE`, `PREVENTIVE_MAINTENANCE`,
`RECORD_EXCURSION`, `QUARANTINE_LOTS`, `CREATE_MAINTENANCE`, `UPDATE_EXPIRATION`,
`QUALITY_DECISION`

---

## 5. Enqueuing Triggers in Core

| Event | Location | Action inserted |
|-------|----------|-----------------|
| Excursion closes (all sensors back in range) | `ShipmentMonitor.close()` | `SHIPMENT_EXPOSURE` |
| AI detects compressor degradation | `ShipmentMonitor.assessCompressor()` | `PREVENTIVE_MAINTENANCE` |

The `SHIPMENT_EXPOSURE` payload embeds: excursion_id, unit_code, cargo array (lot_id,
product_id, location_id, temp thresholds, q10), timestamps, max_temp, compressor_fault,
temperature history for MKT calculation.

---

## 6. Remaining Work

| Step | Task | Effort |
|------|------|--------|
| 1 | V9 migration: rename unit codes + add odoo ID columns | Low |
| 2 | Seed products, lots, equipment, vehicle, warehouses in Odoo | Medium |
| 2 | Backfill odoo_location_id / equipment_id / vehicle_id in Core | Low |
| 3 | Verify bidirectional sync end-to-end | Low |
| 4 | Web app: lots panel per unit, excursion drawer, quarantine KPI | High |
| 5 | Offline detection, alert collapse, env var cleanup | Medium |
| 6 | Demo scenario document and test run | Low |
