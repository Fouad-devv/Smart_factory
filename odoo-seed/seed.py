#!/usr/bin/env python3
"""
ColdChain ↔ Odoo reference-data seed script.

Creates (idempotent) in Odoo:
  - Locations for every cold unit (CF-A/B/C, PT-01, FZ-01/02, T-03)
  - Products with temperature thresholds (vaccines, dairy, frozen, temperate)
  - Stock lots with quantities at the right locations
  - Maintenance equipment per unit
  - Fleet vehicle for T-03

Then backfills odoo_location_id / odoo_equipment_id / odoo_vehicle_id
in Core's cold_unit table via direct PostgreSQL.

Environment variables (all have defaults for the docker-compose network):
  ODOO_HOST, ODOO_PORT, ODOO_DB, ODOO_ADMIN_USER, ODOO_ADMIN_PASSWORD
  PG_HOST, PG_PORT, PG_DB, PG_USER, PG_PASS
"""
import os, sys, logging, datetime
import requests
import psycopg2

logging.basicConfig(level=logging.INFO, format="%(asctime)s  %(levelname)-8s  %(message)s",
                    datefmt="%H:%M:%S")
log = logging.getLogger("seed")

ODOO_HOST = os.getenv("ODOO_HOST", "odoo")
ODOO_PORT = os.getenv("ODOO_PORT", "8069")
ODOO_DB   = os.getenv("ODOO_DB", "odoo")
ODOO_USER = os.getenv("ODOO_ADMIN_USER", "admin")
ODOO_PASS = os.getenv("ODOO_ADMIN_PASSWORD", "smartFactory1234!")

PG_HOST   = os.getenv("PG_HOST", "postgres")
PG_PORT   = int(os.getenv("PG_PORT", "5432"))
PG_DB     = os.getenv("PG_DB", "coldchain_db")
PG_USER   = os.getenv("PG_USER", "coldchain")
PG_PASS   = os.getenv("PG_PASS", "smartFactory1234!")

RPC_URL = f"http://{ODOO_HOST}:{ODOO_PORT}/jsonrpc"
_rid = 0

# ──────────────────────────────────────────────────────────
# JSON-RPC helpers
# ──────────────────────────────────────────────────────────

def rpc(service, method, args):
    global _rid
    _rid += 1
    r = requests.post(RPC_URL, json={
        "jsonrpc": "2.0", "method": "call", "id": _rid,
        "params": {"service": service, "method": method, "args": args}
    }, timeout=30)
    r.raise_for_status()
    data = r.json()
    if "error" in data:
        msg = data["error"].get("data", {}).get("message", str(data["error"]))
        raise RuntimeError(f"Odoo [{service}.{method}]: {msg}")
    return data["result"]

UID = None

def authenticate():
    global UID
    uid = rpc("common", "authenticate", [ODOO_DB, ODOO_USER, ODOO_PASS, {}])
    if not uid:
        raise RuntimeError(f"Odoo auth failed for user '{ODOO_USER}' on db '{ODOO_DB}'")
    UID = uid
    log.info(f"Authenticated → uid={uid}")
    return uid

def call(model, method, args, kwargs=None):
    return rpc("object", "execute_kw",
               [ODOO_DB, UID, ODOO_PASS, model, method, args, kwargs or {}])

def search(model, domain, limit=0):
    return call(model, "search", [domain], {"limit": limit})

def search_read(model, domain, fields, limit=0):
    return call(model, "search_read", [domain], {"fields": fields, "limit": limit})

def create(model, values):
    result = call(model, "create", [[values]])
    # Odoo 17 returns a list when given a list, or an int for single create
    if isinstance(result, list):
        return result[0]
    return result

def write(model, ids, values):
    return call(model, "write", [ids, values])

def upsert(model, search_domain, values):
    """
    Create if not found by search_domain, otherwise update in place.
    Returns (record_id, was_created).
    """
    ids = search(model, search_domain, limit=1)
    if ids:
        write(model, ids, values)
        return ids[0], False
    return create(model, values), True

def get_or_create(model, search_domain, values):
    """
    Get existing record or create new one — never writes existing records.
    Use for models where the authenticated user may lack write access.
    Returns (record_id, was_created).
    """
    ids = search(model, search_domain, limit=1)
    if ids:
        return ids[0], False
    return create(model, values), True


# ──────────────────────────────────────────────────────────
# Reference data definitions
# ──────────────────────────────────────────────────────────

UNITS = [
    # code, label, temp_category
    ("CF-A", "CF-A — Vaccine Cold Room",        "vaccine"),
    ("CF-B", "CF-B — Vaccine Cold Room B",       "vaccine"),
    ("CF-C", "CF-C — Dairy Cold Room",           "dairy"),
    ("PT-01","PT-01 — Controlled Room",          "temperate"),
    ("FZ-01","FZ-01 — Frozen Products",          "frozen"),
    ("FZ-02","FZ-02 — Frozen Storage Rabat",     "frozen"),
    ("T-03", "T-03 — Refrigerated Truck",        "vaccine"),
]

PRODUCTS = [
    # (name, category, min_temp, max_temp, excursion_min, q10)
    ("Hepatitis B Vaccine",  "vaccine",   2,  8,  15, 2.0),
    ("Rotavirus Vaccine",    "vaccine",   2,  8,  15, 2.0),
    ("MMR Vaccine",          "vaccine",   2,  8,  15, 2.0),
    ("Fresh Milk",           "dairy",     1,  5,  30, 2.5),
    ("Greek Yogurt",         "dairy",     1,  5,  30, 2.5),
    ("Frozen Fish Fillet",   "frozen",  -25,-15,  60, 2.0),
    ("Premium Ice Cream",    "frozen",  -25,-15,  60, 2.0),
    ("Insulin GLP-1",        "temperate",15, 25, 120, 1.5),
]

# lots per product:  (lot_name, unit_code, qty, expiry_months_from_now)
LOTS = [
    ("VAC-HBV-2026-01", "CF-A",  200, 18),
    ("VAC-HBV-2026-02", "CF-B",  150, 18),
    ("VAC-HBV-2026-03", "T-03",   50, 18),
    ("VAC-RV-2026-01",  "CF-A",  300, 12),
    ("VAC-RV-2026-02",  "CF-B",  200, 12),
    ("VAC-MMR-2026-01", "CF-A",  100, 24),
    ("DAIRY-MLK-2026-01","CF-C", 500, 1),
    ("DAIRY-MLK-2026-02","CF-C", 400, 1),
    ("DAIRY-YOG-2026-01","CF-C", 300, 2),
    ("FROZ-FSH-2026-01", "FZ-01",1000, 12),
    ("FROZ-FSH-2026-02", "FZ-02", 800, 12),
    ("FROZ-ICE-2026-01", "FZ-01", 500, 24),
    ("FROZ-ICE-2026-02", "FZ-02", 500, 24),
    ("TEMP-INS-2026-01", "PT-01",  80, 6),
]

# lot_name → product_name mapping
LOT_PRODUCT = {
    "VAC-HBV-2026-01": "Hepatitis B Vaccine",
    "VAC-HBV-2026-02": "Hepatitis B Vaccine",
    "VAC-HBV-2026-03": "Hepatitis B Vaccine",
    "VAC-RV-2026-01":  "Rotavirus Vaccine",
    "VAC-RV-2026-02":  "Rotavirus Vaccine",
    "VAC-MMR-2026-01": "MMR Vaccine",
    "DAIRY-MLK-2026-01": "Fresh Milk",
    "DAIRY-MLK-2026-02": "Fresh Milk",
    "DAIRY-YOG-2026-01": "Greek Yogurt",
    "FROZ-FSH-2026-01": "Frozen Fish Fillet",
    "FROZ-FSH-2026-02": "Frozen Fish Fillet",
    "FROZ-ICE-2026-01": "Premium Ice Cream",
    "FROZ-ICE-2026-02": "Premium Ice Cream",
    "TEMP-INS-2026-01": "Insulin GLP-1",
}


# ──────────────────────────────────────────────────────────
# Seed functions
# ──────────────────────────────────────────────────────────

def seed_locations():
    """Ensure all 7 cold unit locations exist and are properly flagged."""
    log.info("── Seeding locations ──────────────────────────")

    # Find the Physical Locations parent
    phys_ids = search("stock.location", [("usage", "=", "view"), ("name", "ilike", "Physical")])
    phys_parent = phys_ids[0] if phys_ids else False

    location_ids = {}

    for code, label, _cat in UNITS:
        lid, created = upsert(
            "stock.location",
            [("cold_unit_code", "=", code)],
            {
                "name": label,
                "usage": "internal",
                "is_cold_unit": True,
                "cold_unit_code": code,
                **({"location_id": phys_parent} if phys_parent else {}),
            }
        )
        location_ids[code] = lid
        log.info(f"  {'CREATE' if created else 'UPDATE'} location {code} → id={lid}")

    # Ensure quarantine location exists
    q_ids = search("stock.location", [("is_quarantine", "=", True)])
    if q_ids:
        quarantine_id = q_ids[0]
        log.info(f"  EXIST  quarantine location → id={quarantine_id}")
    else:
        quarantine_id = create("stock.location", {
            "name": "Quarantine",
            "usage": "internal",
            "is_quarantine": True,
            **({"location_id": phys_parent} if phys_parent else {}),
        })
        log.info(f"  CREATE quarantine location → id={quarantine_id}")

    return location_ids, quarantine_id


def seed_products():
    """Create cold-chain products with temperature thresholds."""
    log.info("── Seeding products ───────────────────────────")

    # Find or create a Cold Chain category
    cat_id, _ = upsert("product.category",
                        [("name", "=", "Cold Chain")],
                        {"name": "Cold Chain"})

    product_ids = {}   # name → (tmpl_id, product_id)

    for name, _cat, tmin, tmax, excursion_min, q10 in PRODUCTS:
        tmpl_id, created = upsert(
            "product.template",
            [("name", "=", name)],
            {
                "name": name,
                "type": "product",
                "tracking": "lot",
                "categ_id": cat_id,
                "temp_min": tmin,
                "temp_max": tmax,
                "max_excursion_min": excursion_min,
                "q10_factor": q10,
            }
        )
        # get the corresponding product.product record
        products = search_read("product.product",
                               [("product_tmpl_id", "=", tmpl_id)],
                               ["id"], limit=1)
        prod_id = products[0]["id"] if products else None
        product_ids[name] = (tmpl_id, prod_id)
        log.info(f"  {'CREATE' if created else 'UPDATE'} {name}: {tmin}..{tmax}°C "
                 f"tmpl={tmpl_id} product={prod_id}")

    return product_ids


def seed_lots(product_ids, location_ids):
    """Create stock lots and put quantities in Odoo."""
    log.info("── Seeding lots ───────────────────────────────")

    today = datetime.date.today()
    lot_ids = {}   # lot_name → odoo_lot_id

    for lot_name, unit_code, qty, exp_months in LOTS:
        prod_name = LOT_PRODUCT[lot_name]
        tmpl_id, prod_id = product_ids[prod_name]
        loc_id = location_ids.get(unit_code)
        if not loc_id or not prod_id:
            log.warning(f"  SKIP {lot_name}: missing product or location")
            continue

        exp_date = today + datetime.timedelta(days=exp_months * 30)

        lot_id, created = upsert(
            "stock.lot",
            [("name", "=", lot_name), ("product_id", "=", prod_id)],
            {
                "name": lot_name,
                "product_id": prod_id,
                "expiration_date": exp_date.strftime("%Y-%m-%d 00:00:00"),
            }
        )
        lot_ids[lot_name] = lot_id
        log.info(f"  {'CREATE' if created else 'UPDATE'} {lot_name} → lot_id={lot_id}")

        # Put stock in the location via stock.quant
        existing_quants = search_read(
            "stock.quant",
            [("lot_id", "=", lot_id), ("location_id", "=", loc_id)],
            ["id", "quantity"]
        )
        if existing_quants:
            log.info(f"    quant exists (qty={existing_quants[0]['quantity']}), skipping")
        else:
            quant_id = create("stock.quant", {
                "product_id": prod_id,
                "location_id": loc_id,
                "lot_id": lot_id,
                "quantity": float(qty),
                "reserved_quantity": 0.0,
            })
            log.info(f"    created quant qty={qty} at location {unit_code}")

    return lot_ids


def seed_equipment(location_ids):
    """Create maintenance.equipment for every cold unit."""
    log.info("── Seeding equipment ──────────────────────────")

    equipment_ids = {}

    equipment_defs = {
        "CF-A":  ("Compressor Unit CF-A",          "cold_unit"),
        "CF-B":  ("Compressor Unit CF-B",           "cold_unit"),
        "CF-C":  ("Cooling Unit CF-C (Dairy)",      "cold_unit"),
        "PT-01": ("HVAC System PT-01",              "cold_unit"),
        "FZ-01": ("Freezer Compressor FZ-01",       "cold_unit"),
        "FZ-02": ("Freezer Compressor FZ-02 Rabat", "cold_unit"),
        "T-03":  ("Truck Refrigeration T-03",       "vehicle"),
    }

    for unit_code, (eq_name, eq_type) in equipment_defs.items():
        loc_id = location_ids.get(unit_code)
        values = {
            "name": eq_name,
            "equipment_type": eq_type,
            "cold_unit_code": unit_code,
        }
        if loc_id:
            values["location_id"] = loc_id

        eq_id, created = upsert(
            "maintenance.equipment",
            [("cold_unit_code", "=", unit_code)],
            values
        )
        equipment_ids[unit_code] = eq_id
        log.info(f"  {'CREATE' if created else 'UPDATE'} equipment {unit_code} → id={eq_id}")

    return equipment_ids


def seed_vehicle(equipment_ids):
    """Create the Fleet vehicle for T-03 and link it to its equipment."""
    log.info("── Seeding fleet vehicle ──────────────────────")
    try:
        # Brand, model — use get_or_create
        brand_id, _ = get_or_create("fleet.vehicle.model.brand",
                                     [("name", "=", "Renault")],
                                     {"name": "Renault"})

        model_id, _ = get_or_create("fleet.vehicle.model",
                                      [("name", "=", "Master"), ("brand_id", "=", brand_id)],
                                      {"name": "Master", "brand_id": brand_id})

        # Vehicle
        vehicle_id, created = get_or_create(
            "fleet.vehicle",
            [("license_plate", "=", "T-03")],
            {
                "name": "Camion Frigorifique T-03",
                "license_plate": "T-03",
                "model_id": model_id,
            }
        )
        log.info(f"  {'CREATE' if created else 'UPDATE'} vehicle T-03 → id={vehicle_id}")

        # Link vehicle to T-03 equipment
        t03_eq_id = equipment_ids.get("T-03")
        if t03_eq_id:
            write("maintenance.equipment", [t03_eq_id], {"vehicle_id": vehicle_id})
            log.info(f"  Linked vehicle {vehicle_id} → equipment {t03_eq_id}")

        return vehicle_id

    except RuntimeError as e:
        log.warning(f"  SKIP fleet vehicle seeding: {e}")
        log.warning("  Run `docker compose restart odoo` then re-run seed to complete vehicle setup.")
        return None


def backfill_core(location_ids, equipment_ids, vehicle_id):
    """Write Odoo IDs back to Core's cold_unit table."""
    log.info("── Backfilling Core cold_unit ─────────────────")

    conn = psycopg2.connect(
        host=PG_HOST, port=PG_PORT, dbname=PG_DB,
        user=PG_USER, password=PG_PASS
    )
    conn.autocommit = True
    cur = conn.cursor()

    for unit_code, loc_id in location_ids.items():
        eq_id = equipment_ids.get(unit_code)
        v_id  = vehicle_id if unit_code == "T-03" else None
        cur.execute("""
            UPDATE cold_unit
               SET odoo_location_id  = %s,
                   odoo_equipment_id = %s,
                   odoo_vehicle_id   = %s
             WHERE unit_code = %s
        """, (loc_id, eq_id, v_id, unit_code))
        log.info(f"  cold_unit {unit_code}: loc={loc_id} eq={eq_id} vehicle={v_id}")

    cur.close()
    conn.close()


# ──────────────────────────────────────────────────────────
# Entry point
# ──────────────────────────────────────────────────────────

def main():
    log.info("=" * 55)
    log.info("  ColdChain Odoo Seed Script")
    log.info("=" * 55)

    authenticate()

    location_ids, _quarantine_id = seed_locations()
    product_ids = seed_products()
    _lot_ids    = seed_lots(product_ids, location_ids)
    equipment_ids = seed_equipment(location_ids)
    vehicle_id  = seed_vehicle(equipment_ids)

    backfill_core(location_ids, equipment_ids, vehicle_id)

    log.info("=" * 55)
    log.info("  Seed complete.")
    log.info("=" * 55)


if __name__ == "__main__":
    main()
