from odoo import models, fields, api
from odoo.exceptions import ValidationError


class ProductTemplate(models.Model):
    _inherit = 'product.template'

    # ── Temperature thresholds ────────────────────────────────
    temp_min = fields.Float(
        string='Min Temperature (°C)',
        help='Lower bound of the authorized temperature range.',
    )
    temp_max = fields.Float(
        string='Max Temperature (°C)',
        help='Upper bound of the authorized temperature range.',
    )
    max_excursion_min = fields.Integer(
        string='Max Excursion Duration (min)',
        default=15,
        help='Maximum tolerated duration outside the temperature range before an excursion is opened.',
    )
    q10_factor = fields.Float(
        string='Q10 Degradation Factor',
        default=2.0,
        help='Rate of degradation increase for every 10 °C rise. Used for MKT shelf-life estimation.',
    )
    requires_cold_chain = fields.Boolean(
        string='Requires Cold Chain',
        compute='_compute_requires_cold_chain',
        store=True,
    )

    @api.depends('temp_min', 'temp_max')
    def _compute_requires_cold_chain(self):
        for rec in self:
            rec.requires_cold_chain = bool(rec.temp_min or rec.temp_max)

    @api.constrains('temp_min', 'temp_max')
    def _check_temp_range(self):
        for rec in self:
            if rec.temp_min and rec.temp_max and rec.temp_min >= rec.temp_max:
                raise ValidationError(
                    f'Min temperature ({rec.temp_min} °C) must be strictly less than '
                    f'max temperature ({rec.temp_max} °C).'
                )

    @api.constrains('q10_factor')
    def _check_q10(self):
        for rec in self:
            if rec.q10_factor and rec.q10_factor <= 0:
                raise ValidationError('Q10 factor must be positive.')
