# Executed in the test Odoo shell, with event_id supplied by the acceptance runner.
lot = env['stock.lot'].search([('name', '=', 'L-2045')])
exc = env['cold.excursion'].search([('monitoring_ref', '=', str(event_id))])
assert len(lot) == len(exc) == 1 and lot in exc.lot_ids and exc.state == 'closed'
assert exc.mkt > 8 and exc.shelf_life_lost_h > 0
assert lot.quality_status == 'in_review'
stock = env['stock.quant'].search([('lot_id', '=', lot.id), ('quantity', '>', 0)])
assert sum(stock.mapped('quantity')) == 12
assert stock.mapped('location_id') == env.ref('cold_chain.location_quarantine')
moves = env['stock.move'].search([('name', '=', exc.name), ('state', '=', 'done')])
assert len(moves) == 1
maintenance = env['maintenance.request'].search([('name', '=', 'Compressor failure — ' + exc.name)])
assert len(maintenance) == 1 and maintenance.equipment_id.cold_unit_code == 'T-03'
assert exc.apply_shipment_exposure({'excursion_id': event_id}) == exc.id
print(f'PASS lot {lot.name}, 12 units in quarantine, MKT {exc.mkt:.2f} °C, '
      f'{exc.shelf_life_lost_h:.4f} h lost, maintenance {maintenance.id}, idempotent replay')


# Exercise the alternative quality disposition in a separate ERP transaction.
# Roll it back so the HTTP test can subsequently verify release through the gateway.
reviewer = env['res.users'].with_context(no_reset_password=True).create({
    'name': 'Disposition regression reviewer', 'login': 'disposition-regression-reviewer',
    'groups_id': [(6, 0, [env.ref('base.group_user').id, env.ref('cold_chain.group_quality_manager').id])],
})
form = lot.with_user(reviewer).action_reject()
env['cold.quality.decision.wizard'].with_user(reviewer).with_context(form['context']).create(
    {'reason': 'Rejected after exposure review'}).action_confirm()
assert lot.quality_status == 'rejected'
scrap = env['stock.scrap'].search([('lot_id', '=', lot.id), ('state', '=', 'done')])
assert len(scrap) == 1 and scrap.scrap_qty == 12
env.cr.rollback()
print('PASS alternative rejection scraps all 12 units (test transaction rolled back)')
