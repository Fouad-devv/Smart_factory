from odoo import models, fields, api
from odoo.exceptions import UserError


class ColdExcursion(models.Model):
    _name        = 'cold.excursion'
    _description = 'Cold Chain Excursion'
    _order       = 'start desc'
    _rec_name    = 'name'

    name = fields.Char(
        string='Reference',
        compute='_compute_name',
        store=True,
    )
    unit_code = fields.Char(
        string='Cold Unit Code',
        required=True,
        index=True,
        help='Identifier of the cold unit (e.g. T-03, CF-A) from the monitoring platform.',
    )
    lot_ids = fields.Many2many(
        comodel_name='stock.lot',
        relation='cold_excursion_lot_rel',
        column1='excursion_id',
        column2='lot_id',
        string='Impacted Lots',
    )
    start = fields.Datetime(string='Excursion Start', required=True)
    end   = fields.Datetime(string='Excursion End')

    max_temp = fields.Float(string='Max Temperature Reached (°C)')
    mkt      = fields.Float(
        string='MKT (°C)',
        help='Mean Kinetic Temperature — single equivalent temperature for a variable exposure.',
    )
    shelf_life_lost_h = fields.Float(
        string='Shelf Life Lost (hours)',
        help='Hours of shelf life consumed by this excursion, estimated by the AI service.',
    )

    state = fields.Selection(
        selection=[
            ('open',   'Open'),
            ('closed', 'Closed'),
        ],
        string='State',
        default='open',
        required=True,
    )

    @api.depends('unit_code', 'start')
    def _compute_name(self):
        for rec in self:
            start_str = rec.start.strftime('%Y%m%d-%H%M') if rec.start else '?'
            rec.name = f'EXC-{rec.unit_code}-{start_str}'

    def action_close(self):
        for rec in self:
            if rec.state != 'open':
                raise UserError('Only open excursions can be closed.')
            rec.state = 'closed'
