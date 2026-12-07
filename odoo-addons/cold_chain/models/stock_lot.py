from datetime import timedelta
from odoo import models, fields, api
from odoo.exceptions import UserError


class StockLot(models.Model):
    _inherit = 'stock.lot'

    # ── Cold chain quality status ─────────────────────────────
    quality_status = fields.Selection(
        selection=[
            ('ok',        'Compliant'),
            ('in_review', 'In Review (Quarantine)'),
            ('released',  'Released'),
            ('rejected',  'Rejected'),
        ],
        string='Quality Status',
        default='ok',
        index=True,
        tracking=True,
    )
    quality_comment = fields.Text(
        string='Quality Comment',
        help='Decision justification from the quality manager.',
    )
    quarantine_reason = fields.Char(string='Quarantine Reason')

    # ── Excursion history ─────────────────────────────────────
    excursion_ids = fields.Many2many(
        comodel_name='cold.excursion',
        relation='cold_excursion_lot_rel',
        column1='lot_id',
        column2='excursion_id',
        string='Excursions',
    )
    excursion_count = fields.Integer(
        string='Excursion Count',
        compute='_compute_excursion_count',
    )
    total_shelf_life_lost_h = fields.Float(
        string='Total Shelf Life Lost (h)',
        compute='_compute_shelf_life_lost',
        store=True,
    )

    @api.depends('excursion_ids')
    def _compute_excursion_count(self):
        for rec in self:
            rec.excursion_count = len(rec.excursion_ids)

    def _lost_hours(self, excursion):
        # Excursions recorded before lot-specific estimates retain their original value.
        return (excursion.lot_loss_hours or {}).get(str(self.id), excursion.shelf_life_lost_h)

    @api.depends('excursion_ids.shelf_life_lost_h', 'excursion_ids.lot_loss_hours')
    def _compute_shelf_life_lost(self):
        for rec in self:
            rec.total_shelf_life_lost_h = sum(
                rec._lost_hours(e) for e in rec.excursion_ids
            )

    def action_view_excursions(self):
        return {
            'type':   'ir.actions.act_window',
            'name':   'Excursions',
            'res_model': 'cold.excursion',
            'view_mode': 'list,form',
            'domain': [('lot_ids', 'in', self.ids)],
        }

    def write(self, values):
        decision = values.get('quality_status')
        if decision not in ('released', 'rejected'):
            return super().write(values)
        for lot in self:
            exposures = lot.excursion_ids.filtered('monitoring_ref').sorted('end', reverse=True)
            if not exposures or lot.quality_status == decision:
                continue
            if lot.quality_status != 'in_review':
                raise UserError('Only a quarantined shipment may receive a new disposition')
            quarantine = self.env.ref('cold_chain.location_quarantine')
            quants = self.env['stock.quant'].search([
                ('lot_id', '=', lot.id), ('location_id', '=', quarantine.id), ('quantity', '>', 0)])
            if not quants:
                raise UserError('Quarantined stock is missing')
            for quant in quants:
                if decision == 'rejected':
                    scrap = self.env['stock.scrap'].create({
                        'product_id': lot.product_id.id, 'lot_id': lot.id, 'location_id': quarantine.id,
                        'scrap_qty': quant.quantity, 'product_uom_id': lot.product_id.uom_id.id,
                        'origin': exposures[0].name})
                    scrap.action_validate()
                else:
                    warehouse = self.env['stock.warehouse'].search([('company_id', '=', lot.company_id.id)], limit=1)
                    if not warehouse:
                        raise UserError('No warehouse for the released lot')
                    self.env['cold.excursion']._move_lot(
                        lot, quant.quantity, quarantine, warehouse.lot_stock_id, exposures[0].name + ' release')
            if decision == 'released' and lot.expiration_date:
                lot.expiration_date -= timedelta(hours=lot._lost_hours(exposures[0]))
        return super().write(values)

    def action_release(self):
        self.ensure_one()
        self.write({'quality_status': 'released'})

    def action_reject(self):
        self.ensure_one()
        self.write({'quality_status': 'rejected'})
