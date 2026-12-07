from odoo import api, fields, models, Command
from odoo.exceptions import AccessError, UserError


class ShipmentExcursion(models.Model):
    _inherit = 'cold.excursion'

    monitoring_ref = fields.Char(index=True, copy=False)
    lot_loss_hours = fields.Json(copy=False, help='Shelf-life loss in hours per affected lot.')
    _sql_constraints = [
        ('monitoring_ref_unique', 'unique(monitoring_ref)', 'This exposure was already recorded.'),
    ]

    @api.model
    def monitoring_manifest(self):
        if not self.env.user.has_group('stock.group_stock_manager'):
            raise AccessError('Stock manager access required')
        result = {}
        for location in self.env['stock.location'].search([('is_cold_unit', '=', True)]):
            if not location.cold_unit_code:
                continue
            cargo = result.setdefault(location.cold_unit_code, [])
            quants = self.env['stock.quant'].search([
                ('location_id', '=', location.id), ('quantity', '>', 0), ('lot_id', '!=', False),
            ])
            for quant in quants:
                product = quant.product_id
                if product.requires_cold_chain:
                    cargo.append(dict(lot_id=quant.lot_id.id, product_id=product.id,
                                      location_id=location.id, quantity=quant.quantity,
                                      min_temp=product.temp_min, max_temp=product.temp_max,
                                      tolerance=product.max_excursion_min, q10=product.q10_factor))
        return result

    @api.model
    def apply_shipment_exposure(self, event):
        """One ERP transaction covers the lot history, material moves and maintenance."""
        if not self.env.user.has_group('stock.group_stock_manager'):
            raise AccessError('Stock manager access required')
        ref = str(event['excursion_id'])
        existing = self.search([('monitoring_ref', '=', ref)], limit=1)
        if existing:
            return existing.id
        quarantine = self.env.ref('cold_chain.location_quarantine')
        exposure = self.create({
            'monitoring_ref': ref, 'unit_code': event['unit_code'], 'state': 'closed',
            'start': event['start'], 'end': event['end'], 'max_temp': event['max_temp'],
            'lot_loss_hours': event.get('lot_loss_hours', {}),
            'mkt': event['mkt'], 'shelf_life_lost_h': event['lost_hours'],
            'lot_ids': [Command.set([item['lot_id'] for item in event['cargo']])],
        })
        for item in event['cargo']:
            lot = self.env['stock.lot'].browse(item['lot_id']).exists()
            source = self.env['stock.location'].browse(item['location_id']).exists()
            if not lot or not source or source.cold_unit_code != event['unit_code']:
                raise UserError('Shipment location or lot is unavailable')
            product = lot.product_id
            quantity = item['quantity']
            available = self.env['stock.quant']._get_available_quantity(product, source, lot_id=lot, strict=True)
            if quantity <= 0 or available < quantity:
                raise UserError('Exposed stock is no longer available at its monitored location')
            self._move_lot(lot, quantity, source, quarantine, exposure.name)
            lot.write({'quality_status': 'in_review', 'quarantine_reason': exposure.name})
        if event['compressor_fault']:
            equipment = self.env['maintenance.equipment'].search(
                [('cold_unit_code', '=', event['unit_code'])], limit=1)
            if not equipment:
                raise UserError('No compressor equipment linked to this unit')
            self.env['maintenance.request'].create({
                'name': 'Compressor failure — ' + exposure.name,
                'equipment_id': equipment.id, 'maintenance_type': 'corrective',
            })
        return exposure.id

    @api.model
    def _move_lot(self, lot, quantity, source, destination, name):
        product = lot.product_id
        move = self.env['stock.move'].create({
            'name': name, 'product_id': product.id, 'product_uom': product.uom_id.id,
            'product_uom_qty': quantity, 'location_id': source.id, 'location_dest_id': destination.id,
        })
        move._action_confirm()
        self.env['stock.move.line'].create({
            'move_id': move.id, 'product_id': product.id, 'product_uom_id': product.uom_id.id,
            'lot_id': lot.id, 'quantity': quantity, 'picked': True,
            'location_id': source.id, 'location_dest_id': destination.id,
        })
        move._action_done()
