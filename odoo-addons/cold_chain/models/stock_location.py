from odoo import models, fields


class StockLocation(models.Model):
    _inherit = 'stock.location'

    is_cold_unit = fields.Boolean(
        string='Is Cold Unit',
        default=False,
        help='Mark this location as a cold unit monitored by the Cold Chain platform.',
        index=True,
    )
    cold_unit_code = fields.Char(
        string='Cold Unit Code',
        help='Matches the unit identifier in the monitoring platform (e.g. CF-A, T-03).',
        index=True,
    )
    is_quarantine = fields.Boolean(
        string='Is Quarantine Location',
        default=False,
        help='Lots moved here are blocked from sale pending a quality decision.',
    )
