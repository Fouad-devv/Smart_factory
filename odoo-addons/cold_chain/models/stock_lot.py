from odoo import models, fields, api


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

    @api.depends('excursion_ids.shelf_life_lost_h')
    def _compute_shelf_life_lost(self):
        for rec in self:
            rec.total_shelf_life_lost_h = sum(
                e.shelf_life_lost_h for e in rec.excursion_ids
            )

    def action_view_excursions(self):
        return {
            'type':   'ir.actions.act_window',
            'name':   'Excursions',
            'res_model': 'cold.excursion',
            'view_mode': 'list,form',
            'domain': [('lot_ids', 'in', self.ids)],
        }

    def action_release(self):
        self.ensure_one()
        self.write({'quality_status': 'released'})

    def action_reject(self):
        self.ensure_one()
        self.write({'quality_status': 'rejected'})
