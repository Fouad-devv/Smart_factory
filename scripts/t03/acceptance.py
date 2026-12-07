"""Exercise the T-03 reference scenario against a dedicated test Compose project."""
import argparse
import base64
import hashlib
import html
import http.cookiejar
import json
import re
import secrets
import subprocess
import time
from datetime import datetime
from pathlib import Path
from urllib import parse, request, error

ROOT = Path(__file__).resolve().parents[2]
FILES = ['-f', 'docker-compose.yml', '-f', 'scripts/t03/compose.test.yml']


def compose(*args, stdin=None, quiet=False):
    proc = subprocess.run(['docker', 'compose', '-p', PROJECT, *FILES, *args], cwd=ROOT,
                          input=stdin, text=True, stdout=subprocess.PIPE, check=True)
    if not quiet and proc.stdout.strip() and '--build' not in args:
        print(proc.stdout.strip(), flush=True)
    return proc.stdout.strip()


def sql(query):
    return compose('exec', '-T', 'postgres', 'sh', '-c',
                   'psql -XAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d coldchain_db',
                   stdin=query, quiet=True)


def until(description, fn, timeout=150):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        value = fn()
        if value:
            print('PASS', description, flush=True)
            return value
        time.sleep(1)
    raise AssertionError('Timed out: ' + description)


def origin(service, port):
    address = compose('port', service, str(port), quiet=True)
    return 'http://' + address


def api(url, data=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    req = request.Request(url, headers=headers, data=json.dumps(data).encode() if data is not None else None)
    with request.urlopen(req, timeout=12) as response:
        raw = response.read()
        return json.loads(raw) if raw else None


def login(user):
    # Use the actual public mobile client and authorization-code flow, including PKCE.
    realm = json.loads((ROOT / 'keycloak/realm/coldchain-realm.json').read_text())
    password = next(u['credentials'][0]['value'] for u in realm['users'] if u['username'] == user)
    base = origin('keycloak', 8180)
    endpoint = base + '/realms/coldchain/protocol/openid-connect'
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    callback = 'exp://localhost/--/auth'
    state = secrets.token_urlsafe(16)
    params = dict(client_id='mobile-app', response_type='code', scope='openid profile', state=state,
                  redirect_uri=callback, code_challenge_method='S256', code_challenge=challenge)

    class Capture(request.HTTPRedirectHandler):
        def http_error_302(self, req, fp, code, msg, headers):
            if headers['Location'].startswith(callback):
                return fp
            return super().http_error_302(req, fp, code, msg, headers)

    browser = request.build_opener(Capture(), request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    page = browser.open(endpoint + '/auth?' + parse.urlencode(params)).read().decode()
    action = parse.urlsplit(html.unescape(re.search(r'<form[^>]+action="([^"]+)"', page).group(1)))
    response = browser.open(base + action.path + '?' + action.query,
                            parse.urlencode(dict(username=user, password=password)).encode())
    redirect = parse.parse_qs(parse.urlsplit(response.headers.get('Location', '')).query)
    assert redirect.get('state') == [state], 'Keycloak did not complete the mobile login'
    body = parse.urlencode(dict(grant_type='authorization_code', client_id='mobile-app',
                                redirect_uri=callback, code=redirect['code'][0], code_verifier=verifier))
    return json.load(request.urlopen(endpoint + '/token', data=body.encode()))['access_token']


def verify():
    gateway = origin('gateway', 8080)
    simulator = origin('simulator', 8001)
    until('Odoo lot and 2–8 °C / 15 min profile synchronized to Core',
          lambda: sql("SELECT 1 FROM shipment_monitor WHERE (cargo->0->>'min_temp')::float=2 "
                      "AND (cargo->0->>'max_temp')::float=8 AND (cargo->0->>'tolerance')::int=15"))
    driver, quality = login('driver-t03'), login('quality-manager')
    units = api(gateway + '/api/v1/units', token=driver)
    assert [u['unitCode'] for u in units] == ['T-03'], units
    assert units[0]['minTemp'] == 2 and units[0]['maxTemp'] == 8
    assert api(gateway + '/api/v1/units/' + str(units[0]['id']), token=driver)['unitCode'] == 'T-03'
    for token, recipient in ((driver, 'driver'), (quality, 'quality')):
        api(gateway + '/api/v1/alerts/push-tokens', {'token': 'local-' + recipient}, token)
    print('PASS driver login, assigned truck and device registrations', flush=True)
    until('in-range telemetry before failure', lambda: sql(
        "SELECT 1 FROM shipment_monitor m JOIN cold_unit u ON u.id=m.unit_id WHERE u.unit_code='T-03' AND last_ts IS NOT NULL AND outside_since IS NULL"))
    prior = int(sql('SELECT coalesce(max(id),0) FROM alert'))
    api(simulator + '/scenarios', {'unit_code': 'T-03', 'scenario': 'compressor_failure', 'duration_steps': 110})
    predicate = f"unit_code='T-03' AND id>{prior}"
    warning = until('predictive warning', lambda: sql(
        f"SELECT ts FROM alert WHERE {predicate} AND alert_type='PREDICTIVE' ORDER BY id LIMIT 1"))
    until('out of range, with no excursion yet', lambda: sql(
        "SELECT 1 FROM shipment_monitor m JOIN cold_unit u ON u.id=m.unit_id WHERE u.unit_code='T-03' AND outside_since IS NOT NULL AND excursion_id IS NULL"))
    opened = until('sustained breach opens excursion', lambda: sql(
        f"SELECT id||'|'||excursion_id FROM alert WHERE {predicate} AND alert_type='TEMPERATURE_EXCURSION'"))
    alert_id, excursion_id = map(int, opened.split('|'))
    times = sql(f"SELECT e.start_ts,a.ts FROM excursion e JOIN alert a ON a.excursion_id=e.id WHERE a.id={alert_id}")
    start, alerted = map(datetime.fromisoformat, times.split('|'))
    assert datetime.fromisoformat(warning) < start
    assert sql("SELECT 1 FROM prediction p JOIN cold_unit u ON u.id=p.unit_id "
               "WHERE u.unit_code='T-03' AND horizon=30 AND breach_probability>0.7 AND eta_breach IS NOT NULL LIMIT 1")
    elapsed = (alerted - start).total_seconds()
    assert 900 <= elapsed < 960, elapsed
    api(f'{gateway}/api/v1/alerts/{alert_id}/acknowledge', {'actionTaken': 'Compressor repair initiated'}, driver)
    assert sql(f"SELECT status FROM excursion WHERE id={excursion_id}") == 'acknowledged'
    assert sql(f"SELECT performed_by FROM audit_log WHERE entity_id='{alert_id}' AND action='ALERT_ACKNOWLEDGED' ORDER BY id DESC LIMIT 1") == 'driver-t03'
    # Preserve the real outage until both recovery and the first failed delivery have happened.
    compose('stop', 'odoo', quiet=True)
    req = request.Request(simulator + '/scenarios/T-03', method='DELETE')
    request.urlopen(req).close()
    until('closure and durable retry during Odoo outage', lambda: sql(
        f"SELECT 1 FROM excursion e JOIN pending_odoo_action a ON a.payload->>'excursion_id'=e.id::text "
        f"WHERE e.id={excursion_id} AND e.status='closed' AND a.status='PENDING' AND a.attempts>=1"), 210)
    compose('start', 'odoo')
    until('ERP replay after Odoo restart', lambda: sql(
        f"SELECT 1 FROM pending_odoo_action WHERE payload->>'excursion_id'='{excursion_id}' AND status='DONE'"), 240)
    evidence = compose('exec', '-T', 'odoo', 'odoo', 'shell', '-d', 'odoo_db', '--no-http',
                       stdin=f"event_id = {excursion_id}\n" + (ROOT/'scripts/t03/check_odoo.py').read_text(), quiet=True)
    print(evidence, flush=True)
    driver, quality = login('driver-t03'), login('quality-manager')
    lot_url = gateway + '/api/v1/lots/by-barcode/L-2045'
    lot = api(lot_url, token=quality)
    assert lot['qualityStatus'] == 'in_review' and lot['excursionCount'] == 1
    disposition = {'lot_id': lot['id'], 'decision': 'released', 'comment': 'Reviewed simulated exposure'}
    try:
        api(gateway + '/api/v1/quality/decision', disposition, driver)
    except error.HTTPError as denied:
        assert denied.code == 403
    else:
        raise AssertionError('Driver was permitted to release quarantined stock')
    api(gateway + '/api/v1/quality/decision', disposition, quality)
    released = api(lot_url, token=quality)
    assert released['qualityStatus'] == 'released' and released['expirationDate'] < lot['expirationDate']
    assert released['locationCode'] != lot['locationCode'] and 'Stock' in released['locationCode']
    print('PASS quality-manager release, reduced expiry and return to available stock', flush=True)
    push = compose('exec', '-T', 'push-sink', 'python', '-c',
                   "import urllib.request; print(urllib.request.urlopen('http://localhost:9000').read().decode())", quiet=True)
    messages = json.loads(push)
    required = {(dest, kind) for dest in ('local-driver', 'local-quality') for kind in ('PREDICTIVE','TEMPERATURE_EXCURSION')}
    assert required <= {(m['to'],m['data']['type']) for m in messages}
    print(f'PASS notification recipients, early warning and {elapsed:.0f}s tolerance; excursion {excursion_id}', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--prepared-project', help='Dedicated existing T-03 test stack')
    scenario = parser.add_mutually_exclusive_group()
    scenario.add_argument('--fefo', action='store_true', help='Test Odoo delivery reservations with three lots')
    scenario.add_argument('--quality-decisions', action='store_true', help='Test mobile and Odoo quality decisions after the T-03 scenario')
    scenario.add_argument('--multi-lot', action='store_true', help='Run the T-03 selective quarantine and replay scenario')
    scenario.add_argument('--with-cfa', action='store_true', help='Also exercise the two-probe CF-A reliability scenario')
    scenario.add_argument('--rec09', action='store_true', help='Run the REC-09 compressor degradation scenario on fresh T-03 stock')
    args = parser.parse_args()
    PROJECT = args.prepared_project or 't03check' + secrets.token_hex(4)
    if not re.fullmatch(r't03check[a-z0-9]+', PROJECT):
        parser.error('Use a dedicated t03check project')
    def verify_requested():
        if args.fefo:
            return compose('run', '--rm', '-T', '--no-deps', 'odoo', 'odoo', 'shell',
                           '-d', 'odoo_db', '--no-http', stdin=(ROOT/'scripts/t03/fefo_acceptance.py').read_text())
        if args.multi_lot:
            from multi_lot_acceptance import verify_multi_lot
            return verify_multi_lot(compose, sql, until, origin, api, login)
        if args.rec09:
            from rec09_acceptance import verify_rec09
            return verify_rec09(compose, sql, until, origin, api, login)
        verify()
        if args.quality_decisions:
            from quality_acceptance import verify_quality
            verify_quality(compose, origin, api, login)
        if args.with_cfa:
            from cfa_acceptance import verify_cfa
            verify_cfa(compose, sql, until, origin, api, login)

    if args.prepared_project:
        verify_requested()
    else:
        try:
            services = ['postgres'] if args.fefo else ['postgres', 'redis', 'keycloak', 'mosquitto']
            compose('up', '-d', '--wait', *services)
            compose('run', '--rm', '--no-deps', 'odoo', 'odoo', '-d', 'odoo_db', '-i', 'cold_chain',
                    '--without-demo=all', '--stop-after-init', '--no-http', '--log-level=warn')
            if not args.fefo:
                compose('up', '-d', '--wait', 'odoo')
                compose('exec', '-T', 'odoo', 'odoo', 'shell', '-d', 'odoo_db', '--no-http',
                        stdin=(ROOT/'scripts/t03/seed_odoo.py').read_text())
                compose('up', '-d', '--build', '--wait')
            verify_requested()
        except Exception:
            compose('ps', '-a')
            print(sql("SELECT action_type,status,attempts FROM pending_odoo_action") if
                  compose('ps', '-q', 'core', quiet=True) else 'Core did not start', flush=True)
            raise
        finally:
            compose('down', '-v', '--rmi', 'local')

