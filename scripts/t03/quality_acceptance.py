"""Exercise the mobile PKCE/API route and the Odoo lot form's RPC actions."""
import base64
import json
import secrets
from urllib.error import HTTPError


def verify_quality(compose, origin, api, login):
    def shell(script):
        return compose('exec', '-T', 'odoo', 'odoo', 'shell', '-d', 'odoo_db', '--no-http',
                       stdin=script, quiet=True)

    password = secrets.token_urlsafe(24)
    names = ['QA-MOBILE-RELEASE', 'QA-MOBILE-REJECT', 'QA-ODOO-RELEASE', 'QA-ODOO-REJECT']
    ids = json.loads(shell(f"""
import json
for login,group in [('qa-warehouse','stock.group_stock_manager'),('qa-reviewer','cold_chain.group_quality_manager')]:
    env['res.users'].with_context(no_reset_password=True).create({{
        'name':login, 'login':login, 'password':{password!r},
        'groups_id':[(6,0,[env.ref('base.group_user').id,env.ref(group).id])],
    }})
product=env['product.product'].search([('default_code','=','T03-VACCINE-DEMO')])
quarantine=env.ref('cold_chain.location_quarantine')
ids=[]
for name in {names!r}:
    lot=env['stock.lot'].create({{'name':name,'product_id':product.id,'company_id':env.company.id,
        'expiration_date':'2031-06-01 00:00:00'}})
    env['stock.quant']._update_available_quantity(product,quarantine,3,lot_id=lot)
    lot.write({{'quality_status':'in_review'}})
    ids.append(lot.id)
env.cr.commit()
print(json.dumps(ids))
""").splitlines()[-1])
    endpoint = origin('gateway', 8080) + '/api/v1/quality/decision'

    def decide(lot, decision, reason, token, expected=None):
        try:
            api(endpoint, {'lot_id': lot, 'decision': decision, 'comment': reason}, token)
        except HTTPError as exc:
            if expected is None or exc.code != expected:
                raise
        else:
            assert expected is None, f'Expected HTTP {expected}'

    for user in ['driver-t03', 'operator-entrepot', 'admin-user', 'manager']:
        token = login(user)
        for decision in ['released', 'rejected']:
            decide(ids[0], decision, 'Warehouse review', token, 403)
    # Verify the sync service also enforces the role on its internal decision route.
    # Pass the test token via stdin so it never appears in process arguments or logs.
    sync_check = f'''
import json
from urllib import request, error
body = json.dumps({{'lot_id':{ids[0]}, 'decision':'released', 'comment':'Review'}}).encode()
for token,expected in [(None,401),({token!r},403)]:
    headers = {{'Content-Type':'application/json'}}
    if token:
        headers['Authorization'] = 'Bearer '+token
    req = request.Request('http://odoo-sync:8082/internal/odoo/quality-decision', data=body, headers=headers)
    try:
        request.urlopen(req,timeout=10)
    except error.HTTPError as exc:
        assert exc.code==expected, exc.code
    else:
        raise AssertionError('Expected the sync service to deny the decision')
'''
    compose('exec', '-T', 'push-sink', 'python', '-', stdin=sync_check, quiet=True)
    quality = login('quality-manager')
    decide(ids[0], 'released', '   ', quality, 400)
    decide(ids[0], 'rejected', '', quality, 400)

    # These are the same authenticated RPCs used by the Odoo lot buttons and confirmation form.
    rpc_setup = f"""
from xmlrpc.client import ServerProxy, Fault
pwd = {password!r}
db = 'odoo_db'
common = ServerProxy('http://localhost:8069/xmlrpc/2/common')
objects = ServerProxy('http://localhost:8069/xmlrpc/2/object')
def client(login):
    uid = common.authenticate(db, login, pwd, {{}})
    assert uid
    def call(model, method, args, kwargs=None):
        return objects.execute_kw(db, uid, pwd, model, method, args, kwargs or {{}})
    return call
def denied(fn, text):
    try:
        fn()
    except Fault as err:
        assert text.lower() in err.faultString.lower(), err.faultString
    else:
        raise AssertionError('Expected Odoo to refuse the operation')
def form(call, lot, action, reason):
    window = call('stock.lot', 'action_'+action, [[lot]])
    wizard = call(window['res_model'], 'create', [{{'reason':reason}}], {{'context':window['context']}})
    return call(window['res_model'], 'action_confirm', [[wizard]])
"""
    def rpc(script):
        return compose('exec', '-T', 'odoo', 'python3', '-', stdin=rpc_setup + script, quiet=True)

    rpc(f"""
warehouse = client('qa-warehouse')
for action,decision in [('release','released'),('reject','rejected')]:
    denied(lambda: warehouse('stock.lot','action_'+action,[[{ids[2]}]]),'quality manager')
    denied(lambda: warehouse('stock.lot','write',[[{ids[2]}],{{'quality_status':decision}}]),'quality decision workflow')
reviewer = client('qa-reviewer')
denied(lambda: form(reviewer,{ids[2]},'reject','  '),'enter a reason')
""")
    shell(f"""
lots = env['stock.lot'].browse({ids!r})
q = env.ref('cold_chain.location_quarantine')
for lot in lots:
    assert lot.quality_status=='in_review' and not lot.decision_ids
    assert str(lot.expiration_date)=='2031-06-01 00:00:00'
    assert env['stock.quant']._get_available_quantity(lot.product_id,q,lot_id=lot,strict=True)==3
""")
    print('PASS four mobile roles and the Odoo warehouse manager denied both decisions; blank reasons refused; stock, expiry and history unchanged', flush=True)

    reasons = ['Temperature review passed', 'Temperature exposure exceeds tolerance',
               'Validated by warehouse quality review', 'Quarantine inspection failed']
    for lot, decision, reason in zip(ids[:2], ['released', 'rejected'], reasons[:2]):
        decide(lot, decision, reason, quality)
        decide(lot, decision, reason, quality)
    rpc(f"""
reviewer = client('qa-reviewer')
form(reviewer,{ids[2]},'release',{reasons[2]!r})
form(reviewer,{ids[3]},'reject',{reasons[3]!r})
""")
    encoded = quality.split('.')[1]
    subject = json.loads(base64.urlsafe_b64decode(encoded + '=' * (-len(encoded) % 4)))['sub']
    evidence = shell(f"""
from odoo import fields
reviewer = env['res.users'].search([('login','=','qa-reviewer')])
q = env.ref('cold_chain.location_quarantine')
warehouse = env['stock.warehouse'].search([('company_id','=',env.company.id)],limit=1)
for i,(lot,reason) in enumerate(zip(env['stock.lot'].browse({ids!r}),{reasons!r})):
    decision = 'released' if i%2==0 else 'rejected'
    event = lot.decision_ids
    assert len(event)==1 and event.decision==lot.quality_status==decision and event.reason==reason
    assert event.source==('api' if i<2 else 'odoo')
    assert event.reviewer==('quality-manager' if i<2 else 'qa-reviewer')
    assert event.reviewer_id==({subject!r} if i<2 else str(reviewer.id))
    assert 0 <= (fields.Datetime.now()-event.decided_at).total_seconds() < 120
    available = env['stock.quant']._get_available_quantity
    assert available(lot.product_id,q,lot_id=lot,strict=True)==0
    if decision=='released':
        assert available(lot.product_id,warehouse.lot_stock_id,lot_id=lot,strict=True)==3
    else:
        scrap=env['stock.scrap'].search([('lot_id','=',lot.id),('state','=','done')])
        assert len(scrap)==1 and scrap.scrap_qty==3
    print(f'PASS {{lot.name}} {{decision}} by {{event.reviewer}} at {{event.decided_at}} UTC: {{event.reason}}')
""")
    print(evidence, flush=True)
    rpc(f"""
reviewer = client('qa-reviewer')
events = reviewer('cold.quality.decision','search',[[['lot_id','=',{ids[2]}]]])
assert len(events)==1
denied(lambda: reviewer('cold.quality.decision','write',[events,{{'reason':'changed'}}]),'read-only')
denied(lambda: reviewer('cold.quality.decision','unlink',[events]),'not allowed')
""")
    print('PASS authorized retries retained one stock disposition and one read-only audit entry', flush=True)
