"""Exercise receipt, quarantine, delivery assignment and validation in an Odoo shell."""
from datetime import timedelta

from odoo import Command, fields


def verify_fefo(env):
    warehouse = env['stock.warehouse'].search([('company_id', '=', env.company.id)], limit=1)
    stock = warehouse.lot_stock_id
    supplier = env.ref('stock.stock_location_suppliers')
    customer = env.ref('stock.stock_location_customers')
    quarantine = env.ref('cold_chain.location_quarantine')
    # A quarantine area inside the picking tree must be excluded even for compliant lots.
    quarantine.location_id = stock
    bin_location = env['stock.location'].create({
        'name': 'Held stock', 'location_id': quarantine.id, 'usage': 'internal'})
    monitored = env['stock.location'].create({
        'name': 'FEFO cold room', 'location_id': stock.id, 'usage': 'internal',
        'is_cold_unit': True, 'cold_unit_code': 'FEFO-TEST'})
    product = env['product.product'].create({
        'name': 'FEFO vaccine', 'type': 'product', 'tracking': 'lot', 'temp_min': 2, 'temp_max': 8})
    operator = env['res.users'].with_context(no_reset_password=True).create({
        'name': 'FEFO inventory operator', 'login': 'fefo-test-operator',
        'groups_id': [Command.set([env.ref('base.group_user').id, env.ref('stock.group_stock_user').id])]})
    now = fields.Datetime.now()

    def picking(operation, source, destination, quantity):
        return env['stock.picking'].with_user(operator).create({
            'picking_type_id': operation.id, 'location_id': source.id, 'location_dest_id': destination.id,
            'move_ids': [Command.create({
                'name': product.name, 'product_id': product.id, 'product_uom': product.uom_id.id,
                'product_uom_qty': quantity, 'location_id': source.id, 'location_dest_id': destination.id})]})

    def receive(lot, destination, quantity):
        receipt = picking(warehouse.in_type_id, supplier, destination, quantity)
        receipt.action_confirm()
        move = receipt.move_ids
        # Receipts can start with an automatically generated lot-less line.
        move.move_line_ids.unlink()
        env['stock.move.line'].with_user(operator).create({
            'move_id': move.id, 'picking_id': receipt.id, 'product_id': product.id,
            'product_uom_id': product.uom_id.id, 'location_id': supplier.id,
            'location_dest_id': destination.id, 'lot_id': lot.id, 'quantity': quantity, 'picked': True})
        receipt.button_validate()
        assert receipt.state == 'done', receipt.state

    def new_lot(name, days):
        return env['stock.lot'].create({
            'name': name, 'product_id': product.id, 'company_id': env.company.id,
            'expiration_date': now + timedelta(days=days)})

    later = new_lot('FEFO-LATE', 45)
    early = new_lot('FEFO-EARLY', 20)
    held = new_lot('FEFO-HOLD', 5)
    receive(later, stock, 4)
    receive(later, bin_location, 1)
    receive(early, stock, 5)
    receive(held, monitored, 5)

    env['cold.excursion'].apply_shipment_exposure({
        'excursion_id': 'FEFO-HOLD', 'unit_code': monitored.cold_unit_code,
        'start': now - timedelta(hours=1), 'end': now, 'max_temp': 11, 'mkt': 9,
        'lost_hours': 1, 'compressor_fault': False,
        'cargo': [{'lot_id': held.id, 'location_id': monitored.id, 'quantity': 4}]})
    assert held.quality_status == 'in_review'
    quants = env['stock.quant']

    def balances(lot, location):
        records = quants.search([('lot_id', '=', lot.id), ('location_id', '=', location.id)])
        return sum(records.mapped('quantity')), sum(records.mapped('reserved_quantity'))

    assert balances(held, quarantine) == (4, 0) and balances(held, monitored) == (1, 0)
    assert held.expiration_date < early.expiration_date < later.expiration_date

    delivery = picking(warehouse.out_type_id, stock, customer, 3)
    delivery.action_confirm()
    delivery.action_assign()
    lines = delivery.move_line_ids
    assert delivery.state == 'assigned' and lines.lot_id == early and sum(lines.mapped('quantity')) == 3
    assert balances(early, stock) == (5, 3) and balances(later, stock) == (4, 0)
    assert balances(held, quarantine) == (4, 0) and balances(held, monitored) == (1, 0)
    print(f'PASS {delivery.name} reserved 3 x {early.name} (expires {early.expiration_date.date()}); '
          f'{held.name} (expires {held.expiration_date.date()}) and first receipt '
          f'{later.name} (expires {later.expiration_date.date()}) reserved 0.')
    lines.picked = True
    delivery.button_validate()
    assert delivery.state == 'done' and balances(early, customer) == (3, 0)

    shortage = picking(warehouse.out_type_id, stock, customer, 9)
    shortage.action_confirm()
    shortage.action_assign()
    assert shortage.move_ids.state == 'partially_available'
    assert shortage.move_line_ids.lot_id == early | later
    assert balances(early, stock) == (2, 2) and balances(later, stock) == (4, 4)
    assert balances(held, monitored) == (1, 0) and balances(held, quarantine) == (4, 0)
    assert balances(later, bin_location) == (1, 0)
    print(f'PASS {delivery.name} delivered 3 x {early.name}; {shortage.name} reserved 6 of 9 '
          f'(2 x {early.name}, 4 x {later.name}). Held lot and quarantine bin reserved 0.')


verify_fefo(env)
