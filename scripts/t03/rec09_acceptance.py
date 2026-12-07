"""REC-09 acceptance against the real simulator, gateway, Core, AI service and Odoo."""
from datetime import datetime


def verify_rec09(compose, sql, until, origin, api, login):
    gateway = origin('gateway', 8080)
    simulator = origin('simulator', 8001)
    driver = login('driver-t03')
    unit = api(gateway + '/api/v1/units', token=driver)[0]
    uid = unit['id']
    profile = f"SELECT cargo FROM shipment_monitor WHERE unit_id={uid}"
    until('T-03 Odoo product profile is 2–8 °C', lambda: sql(
        f"SELECT 1 FROM ({profile}) m WHERE (cargo->0->>'min_temp')::float=2 AND (cargo->0->>'max_temp')::float=8"))
    samples = f"FROM unit_sample WHERE unit_id={uid}"
    until('healthy compressor cycles with the door closed', lambda: sql(
        f"SELECT 1 {samples} HAVING count(*)>=12 AND bool_or(compressor_on) AND bool_or(NOT compressor_on)"))
    alerts = f"FROM alert WHERE unit_id={uid} AND alert_type='ANOMALY'"
    assert sql(f"SELECT count(*) FROM alert WHERE unit_id={uid} AND alert_type IN ('ANOMALY','PREDICTIVE')") == '0'
    start = sql(f"SELECT max(ts) {samples}")
    after = f"{samples} AND ts>'{start}'"
    api(simulator + '/scenarios', {'unit_code': 'T-03', 'scenario': 'compressor_degradation', 'duration_steps': 320})
    alert_id = int(until('compressor degradation alert', lambda: sql(
        f"SELECT id {alerts} AND ts>'{start}' ORDER BY id LIMIT 1"), 260))

    visible = api(gateway + f'/api/v1/alerts/unit/{uid}', token=driver)
    warning = next(a for a in visible if a['id'] == alert_id)
    assert warning['alertType'] == 'ANOMALY' and 'Compressor degradation' in warning['message'], warning
    # Check in real time as well as by event timestamp. A backdated warning cannot pass.
    assert sql(f"SELECT count(*) {after} AND temperature NOT BETWEEN 2 AND 8") == '0'
    assert sql(f"SELECT count(*) FROM excursion WHERE unit_id={uid} AND start_ts>'{start}'") == '0'
    warning_ts, temp = sql(f"SELECT a.ts,s.temperature FROM alert a JOIN unit_sample s "
                           f"ON s.unit_id=a.unit_id AND s.ts=a.ts WHERE a.id={alert_id}").split('|')
    print(f"PASS gateway alert #{alert_id} at {warning_ts}, {temp} °C, before any out-of-range sample", flush=True)

    job = f"action_type='PREVENTIVE_MAINTENANCE' AND payload->>'alert_id'='{alert_id}'"
    until('preventive action delivered through the outbox', lambda: sql(
        f"SELECT 1 FROM pending_odoo_action WHERE {job} AND status='DONE'"))
    # Exercise at-least-once delivery through the real connector after Odoo has committed.
    sql(f"UPDATE pending_odoo_action SET status='PENDING',next_retry=now() WHERE {job}")
    until('preventive action replayed', lambda: sql(
        f"SELECT 1 FROM pending_odoo_action WHERE {job} AND status='DONE' AND attempts>=2"))
    evidence = compose('exec', '-T', 'odoo', 'odoo', 'shell', '-d', 'odoo_db', '--no-http', stdin=f"""
requests = env['maintenance.request'].search([('cold_chain_alert_ref', '=', '{alert_id}')])
assert len(requests) == 1 and requests.maintenance_type == 'preventive'
assert requests.equipment_id.cold_unit_code == 'T-03'
print(f'PASS Odoo request #{{requests.id}}: {{requests.name}}, {{requests.maintenance_type}}, equipment {{requests.equipment_id.name}}')
""", quiet=True)
    print(evidence, flush=True)

    crossing = until('first out-of-range reading', lambda: sql(
        f"SELECT ts||'|'||temperature {after} AND temperature>8 ORDER BY ts LIMIT 1"), 240)
    crossing_ts, crossing_temp = crossing.split('|')
    lead = (datetime.fromisoformat(crossing_ts) - datetime.fromisoformat(warning_ts)).total_seconds()
    assert lead > 0 and 2 <= float(temp) <= 8
    assert sql(f"SELECT count(*) {alerts} AND ts>'{start}'") == '1'
    assert sql(f"SELECT count(*) FROM pending_odoo_action WHERE {job}") == '1'
    print(f'PASS first crossing {crossing_ts}, {crossing_temp} °C; warning lead {lead / 60:.1f} simulated minutes', flush=True)
