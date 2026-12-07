from odoo import api, fields, models
from odoo.exceptions import AccessError


DISPOSITIONS = [('released', 'Released'), ('rejected', 'Rejected')]


class QualityDecision(models.Model):
    _name = 'cold.quality.decision'
    _description = 'Lot Quality Decision'
    _order = 'decided_at desc, id desc'

    lot_id = fields.Many2one('stock.lot', required=True, index=True, ondelete='restrict')
    decision = fields.Selection(DISPOSITIONS, required=True)
    reason = fields.Text(required=True)
    decided_at = fields.Datetime(required=True, default=fields.Datetime.now)
    reviewer = fields.Char(required=True)
    reviewer_id = fields.Char(required=True, help='Odoo user ID or Keycloak subject.')
    source = fields.Selection([('odoo', 'Odoo'), ('api', 'Keycloak API')], required=True)

    @api.model_create_multi
    def create(self, vals_list):
        if not self.env.su:
            raise AccessError('History is recorded by the lot decision workflow.')
        return super().create(vals_list)

    def write(self, values):
        raise AccessError('Decision history is read-only.')

    @api.ondelete(at_uninstall=False)
    def _prevent_history_removal(self):
        raise AccessError('Decision history is read-only.')


class QualityDecisionWizard(models.TransientModel):
    _name = 'cold.quality.decision.wizard'
    _description = 'Confirm Lot Quality Decision'

    lot_id = fields.Many2one('stock.lot', required=True, readonly=True)
    decision = fields.Selection(DISPOSITIONS, required=True, readonly=True)
    reason = fields.Text(required=True)

    def action_confirm(self):
        self.ensure_one()
        self.check_access_rights('read')
        self.check_access_rule('read')
        self.lot_id._require_quality_manager()
        self.lot_id._apply_decision(self.decision, self.reason, 'odoo',
                                    str(self.env.uid), self.env.user.login)
        return {'type': 'ir.actions.act_window_close'}
