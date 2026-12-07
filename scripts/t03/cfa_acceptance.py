"""Two-probe CF-A acceptance checks on the isolated Compose stack."""
import json
import time
from datetime import datetime, timedelta
from urllib import request


def verify_cfa(compose, sql, until, origin, api, login):
    gateway = origin('gateway', 8080)
    quality = login('quality-manager')
    unit = next(u for u in api(gateway + '/api/v1/units', token=quality) if u['unitCode'] == 'CF-A')
    uid = unit['id']
    primary, secondary = 'SEN-100', 'SEN-CF-A-2'
    probes_url = f'{gateway}/api/v1/units/{uid}/sensors'
    probes = api(probes_url, token=quality)
    assert {p['sensorCode'] for p in probes} == {primary, secondary}
    assert all(p['acceptedAt'] for p in probes), 'Both probes must publish through the regular simulator'
    compose('stop', 'simulator', quiet=True)

    # Load an actual monitored lot. The temperature profile and tolerance reach Core via Odoo Sync.
    compose('exec', '-T', 'odoo', 'odoo', 'shell', '-d', 'odoo_db', '--no-http', stdin="""
product = env['product.product'].search([('default_code', '=', 'T03-VACCINE-DEMO')])
lot = env['stock.lot'].create({'name':'CF-A-E2E','product_id':product.id,'company_id':env.company.id})
env['stock.quant']._update_available_quantity(product, env.ref('cold_chain.location_cf_a'), 1, lot_id=lot)
env.cr.commit()
""", quiet=True)
    until('CF-A product limits synchronized from Odoo', lambda: sql(
        f"SELECT 1 FROM shipment_monitor WHERE unit_id={uid} AND (cargo->0->>'min_temp')::float=2 "
        "AND (cargo->0->>'max_temp')::float=8 AND (cargo->0->>'tolerance')::int=15"))

    admin = login('admin-user')
    calibration = request.Request(gateway + f'/api/v1/admin/sensors/{primary}/calibration', method='PUT',
                                  data=b'{"offsetC":1.0}', headers={'Content-Type':'application/json',
                                  'Authorization': 'Bearer ' + admin})
    assert request.urlopen(calibration).status == 200
    base = datetime.fromisoformat(sql(f"SELECT greatest(max(last_event),now())+interval '6 minutes' "
                                      f"FROM sensor WHERE unit_id={uid}"))

    def frame(minute, probe, temp, fault=False):
        return dict(sensor_id=probe, timestamp=(base + timedelta(minutes=minute)).isoformat(),
                    temperature=temp, humidity=82, sensor_fault=fault)

    def both(minute, a, b):
        return [frame(minute, primary, a), frame(minute, secondary, b)]

    def publish(frames):
        compose('exec','-T','mosquitto','sh','-ec',
                'exec mosquitto_pub -h localhost -u "$MQTT_SIMULATOR_USER" -P "$MQTT_SIMULATOR_PASSWORD" '
                '-q 1 -t coldchain/site-casablanca/CF-A/telemetry -l',
                stdin=''.join(json.dumps(f) + '\n' for f in frames), quiet=True)
        last = frames[-1]
        for _ in range(60):
            observed = sql(f"SELECT 1 FROM sensor WHERE sensor_code='{last['sensor_id']}' "
                           f"AND last_event>='{last['timestamp']}'::timestamptz")
            if observed:
                return
            time.sleep(.25)
        raise AssertionError('Core did not consume the final MQTT frame')

    def excursions():
        return api(gateway + f'/api/v1/excursions/unit/{uid}', token=quality)

    def samples():
        return api(gateway + f'/api/v1/units/{uid}/samples', token=quality)

    def pending():
        return sql(f"SELECT coalesce(excursion_id,0) FROM shipment_monitor WHERE unit_id={uid}")

    publish(both(0, 5, 6))
    prior = len(excursions())
    assert samples()[0]['temperature'] == 6 and samples()[0]['validSensors'] == 2
    spike = frame(1, primary, 28)
    publish([spike, spike, frame(.5,primary,30), frame(2,primary,5), frame(2,secondary,6)])
    assert sql(f"SELECT count(*) FROM reading r JOIN sensor s ON s.id=r.sensor_id WHERE "
               f"s.sensor_code='{primary}' AND r.ts>='{base.isoformat()}'") == '2'
    assert pending() == '0' and len(excursions()) == prior
    print('PASS calibrated probe mean, isolated spike, duplicate and late packet rejection', flush=True)

    series = []
    for minute in range(3, 20):
        series.extend(both(minute, 8 if minute < 11 else 5, 9 if minute >= 11 else 6))
    publish(series + both(20, 5, 6))
    assert pending() == '0' and len(excursions()) == prior
    print('PASS separate short breaches do not add up across probes', flush=True)

    publish([f for minute in range(21, 36) for f in both(minute,8,6)])
    assert pending() == '0'
    publish(both(36,8,6))
    active = int(pending())
    alert_url = gateway + f'/api/v1/alerts/unit/{uid}'
    alerts = [a for a in api(alert_url, token=quality) if a.get('excursionId') == active]
    assert active and len(excursions()) == prior+1 and len(alerts) == 1
    api(gateway + f"/api/v1/alerts/{alerts[0]['id']}/acknowledge",
        {'actionTaken':'Inspect CF-A probes'}, quality)

    # Persistence and redelivery while an acknowledged excursion is active.
    compose('restart','core',quiet=True)
    compose('up','-d','--wait','core',quiet=True)
    publish(both(36,8,6) + both(37,9,9.5) + both(38,6,9.5))
    assert int(pending()) == active
    latest = samples()[0]
    assert latest['temperature'] == 8.25 and latest['validSensors'] == 2
    current = next(e for e in excursions() if e['id'] == active)
    assert current['status'] == 'acknowledged' and current['maxTemp'] == 10
    publish(both(39,5,6))
    current = next(e for e in excursions() if e['id'] == active)
    assert current['status'] == 'closed' and current['durationMin'] == 18
    assert len(excursions()) == prior+1
    print('PASS exactly one excursion at 15 minutes; restart, acknowledgment, peak and all-probe recovery', flush=True)

    publish([frame(40,primary,22,True),frame(40,secondary,6)])
    assert samples()[0]['validSensors'] == 1 and samples()[0]['temperature'] == 6
    assert next(p for p in api(probes_url, token=quality) if p['sensorCode']==primary)['health']=='FAULTY'
    publish([frame(m,secondary,6) for m in range(41,46)])
    assert next(p for p in api(probes_url, token=quality) if p['sensorCode']==primary)['health']=='OFFLINE'
    publish(both(46,5,6))
    assert samples()[0]['validSensors'] == 2
    print('PASS faulty probe excluded; five minutes of event-time silence and automatic rejoin', flush=True)

    # No more peer traffic: the production watchdog must still fire after five real minutes.
    publish([f for m in range(47,63) for f in both(m,8,6)])
    active = int(pending())
    assert active
    baseline = int(sql(f"SELECT count(*) FROM alert WHERE unit_id={uid} AND alert_type='SENSOR_OFFLINE'"))
    since = time.monotonic()
    print('Waiting for five minutes of real broker silence on both CF-A probes', flush=True)
    time.sleep(280)
    assert sql(f"SELECT count(*) FROM sensor WHERE unit_id={uid} AND health='VALID'") == '2'
    until('both silent sensors marked offline by the wall-clock watchdog', lambda: sql(
        f"SELECT 1 FROM sensor WHERE unit_id={uid} AND health='OFFLINE' HAVING count(*)=2"),45)
    assert time.monotonic() - since >= 295
    time.sleep(6)
    assert int(sql(f"SELECT count(*) FROM alert WHERE unit_id={uid} AND alert_type='SENSOR_OFFLINE'")) == baseline+2
    assert int(pending()) == active
    quality = login('quality-manager')
    publish([frame(69,secondary,6)])
    assert pending() == '0' and samples()[0]['validSensors'] == 1
    assert next(e for e in excursions() if e['id']==active)['status'] == 'closed'
    print('PASS all-offline keeps excursion open; one offline alert per probe; healthy survivor closes it', flush=True)
