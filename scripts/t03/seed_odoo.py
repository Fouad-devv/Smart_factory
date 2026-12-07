"""Run inside odoo shell on a fresh scenario database."""
import os
from datetime import datetime, timedelta

login = os.environ["ODOO_TECH_USER"]
user = env["res.users"].search([("login", "=", login)], limit=1)
if not user:
    user = env["res.users"].with_context(no_reset_password=True).create({
        "name": "Cold chain integration", "login": login, "password": os.environ["ODOO_TECH_PASSWORD"],
        "groups_id": [(6, 0, [env.ref(x).id for x in (
            "base.group_user", "stock.group_stock_manager", "maintenance.group_equipment_manager")])],
    })
user.write({"groups_id": [(4, env.ref("cold_chain.group_quality_relay").id)]})

location = env["stock.location"].search([("cold_unit_code", "=", "T-03")], limit=1)
if not location:
    location = env["stock.location"].create({"name": "Truck T-03", "usage": "internal",
        "location_id": env.ref("stock.stock_location_locations").id,
        "cold_unit_code": "T-03", "is_cold_unit": True})
equipment = env["maintenance.equipment"].search([("cold_unit_code", "=", "T-03")], limit=1)
if not equipment:
    env["maintenance.equipment"].create({"name": "T-03 compressor", "cold_unit_code": "T-03",
                                          "location_id": location.id})
product = env["product.product"].search([("default_code", "=", "T03-VACCINE-DEMO")], limit=1)
if not product:
    product = env["product.product"].create({"name": "Simulated vaccine", "default_code": "T03-VACCINE-DEMO",
        "type": "product", "tracking": "lot", "temp_min": 2, "temp_max": 8,
        "max_excursion_min": 15, "q10_factor": 2})
if not env["stock.lot"].search_count([("product_id", "=", product.id), ("name", "=", "L-2045")]):
    lot = env["stock.lot"].create({"name": "L-2045", "product_id": product.id, "company_id": env.company.id})
    lot.expiration_date = datetime.utcnow() + timedelta(days=60)
    env["stock.quant"]._update_available_quantity(product, location, 12, lot_id=lot)
env.cr.commit()

