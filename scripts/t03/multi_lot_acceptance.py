"""Verify selective T-03 quarantine and at-least-once delivery on a disposable Compose stack."""
import json
from datetime import datetime, timedelta


def verify_multi_lot(compose, sql, until, origin, api, login):
    def odoo(script):
        return compose('exec', '-T', 'odoo', 'odoo', 'shell', '-d', 'odoo_db', '--no-http',
                       stdin=script, quiet=True)

    compose('stop', 'simulator', quiet=True)
    odoo("""
truck = env['stock.location'].search([('cold_unit_code','=','T-03')], limit=1)
lot_a = env['stock.lot'].search([('name','=','L-2045')])
lot_a.name = 'T03-LOT-A'
product = env['product.product'].create({'name':'Two-lot test product B','type':'product',
    'tracking':'lot','temp_min':2,'temp_max':12,'max_excursion_min':15,'q10_factor':3})
lot_b = env['stock.lot'].create({'name':'T03-LOT-B','product_id':product.id,'company_id':env.company.id})
env['stock.quant']._update_available_quantity(product,truck,7,lot_id=lot_b)
env.cr.commit()
""")
    gateway = origin('gateway', 8080)
    quality = login('quality-manager')
    uid = int(sql("SELECT id FROM cold_unit WHERE unit_code='T-03'"))
    unit_url = gateway + f'/api/v1/units/{uid}'
    monitor = f'FROM shipment_monitor WHERE unit_id={uid}'
    until('both lot profiles synchronized', lambda: sql(
        f"SELECT 1 {monitor} AND jsonb_array_length(cargo)=2 AND cargo @> "
        """'[{"min_temp":2,"max_temp":8,"tolerance":15},{"min_temp":2,"max_temp":12,"tolerance":15}]'::jsonb"""))
    unit = api(unit_url, token=quality)
    assert (unit['minTemp'], unit['maxTemp']) == (2, 8)
    primary = sql(f"SELECT sensor_code FROM sensor WHERE unit_id={uid}")
    base = datetime.fromisoformat(sql(f"SELECT greatest(now(),max(last_event))+interval '6 minutes' "
                                      f"FROM sensor WHERE unit_id={uid}"))

    def publish(points):
        frames = [dict(sensor_id=primary, timestamp=(base+timedelta(minutes=m)).isoformat(),
                       temperature=t, humidity=82) for m, t in points]
        compose('exec', '-T', 'mosquitto', 'sh', '-ec',
                'exec mosquitto_pub -h localhost -u "$MQTT_SIMULATOR_USER" -P "$MQTT_SIMULATOR_PASSWORD" '
                '-q 1 -t coldchain/casa/T-03/telemetry -l',
                stdin=''.join(json.dumps(f)+'\n' for f in frames), quiet=True)
        until('MQTT readings persisted through ' + frames[-1]['timestamp'], lambda: sql(
            f"SELECT 1 FROM reading r JOIN sensor s ON s.id=r.sensor_id "
            f"WHERE s.unit_id={uid} AND r.ts='{frames[-1]['timestamp']}'"))

    publish([(0, 6)])
    excursions = f"FROM excursion WHERE unit_id={uid} AND start_ts>='{base.isoformat()}'"
    publish([(m, 9) for m in range(1, 9)])
    # The independent probe/lot timers must survive a restart before qualification.
    compose('restart', 'core', quiet=True)
    compose('up', '-d', '--wait', 'core', quiet=True)
    publish([(m, 9) for m in range(9, 16)])
    assert sql(f'SELECT count(*) {excursions}') == '0'
    publish([(16, 9)])
    eid = int(sql(f"SELECT id {excursions} AND status='open'"))
    publish([(17, 6)])
    assert sql(f'SELECT count(*) {excursions}') == '1'
    assert sql(f"SELECT status,duration_min,max_temp FROM excursion WHERE id={eid}") == 'closed|16|9'
    assert sql(f"SELECT count(*) FROM alert WHERE excursion_id={eid} AND alert_type='TEMPERATURE_EXCURSION'") == '1'
    job = f"action_type='SHIPMENT_EXPOSURE' AND payload->>'excursion_id'='{eid}'"
    until('shipment exposure delivered to Odoo', lambda: sql(
        f"SELECT 1 FROM pending_odoo_action WHERE {job} AND status='DONE'"))
    assert sql(f"SELECT jsonb_array_length(payload->'cargo') FROM pending_odoo_action WHERE {job}") == '1'

    inspect = f"""
a,b = [env['stock.lot'].search([('name','=',name)]) for name in ('T03-LOT-A','T03-LOT-B')]
truck = env['stock.location'].search([('cold_unit_code','=','T-03')], limit=1)
quarantine = env.ref('cold_chain.location_quarantine')
event = env['cold.excursion'].search([('monitoring_ref','=','{eid}')])
assert len(event)==1 and event.lot_ids==a and event.mkt==9 and event.lot_loss_hours[str(a.id)]>0
assert a.quality_status=='in_review' and a.excursion_ids==event
assert b.quality_status=='ok' and not b.excursion_ids
available = env['stock.quant']._get_available_quantity
assert available(a.product_id,quarantine,lot_id=a,strict=True)==12
assert available(a.product_id,truck,lot_id=a,strict=True)==0
assert available(b.product_id,truck,lot_id=b,strict=True)==7
assert available(b.product_id,quarantine,lot_id=b,strict=True)==0
lines = env['stock.move.line'].search([('lot_id','in',(a|b).ids),('location_dest_id','=',quarantine.id)])
assert len(lines)==1 and lines.lot_id==a and lines.quantity==12
assert lines.move_id.state=='done' and lines.location_id==truck
print(f'ERP {{event.id}} | stock move {{lines.move_id.id}} | A: 12 quarantined | B: 7 available on T-03')
"""
    before = odoo(inspect)
    assert '12 quarantined' in before
    sql(f"UPDATE pending_odoo_action SET status='PENDING',next_retry=now() WHERE {job}")
    until('same outbox action replayed through Odoo Sync', lambda: sql(
        f"SELECT 1 FROM pending_odoo_action WHERE {job} AND status='DONE' AND attempts>=2"))
    after = odoo(inspect)
    assert before == after, (before, after)
    print(f'PASS one T-03 excursion #{eid}, 16 minutes at 9 °C; {after}; identical move after replay', flush=True)
