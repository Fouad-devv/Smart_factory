from datetime import timedelta
from odoo import models, fields, api
from odoo.exceptions import AccessError, UserError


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
        default='ok', copy=False,
        index=True,
        tracking=True,
    )
    quality_comment = fields.Text(
        string='Quality Comment',
        help='Decision justification from the quality manager.',
    )
    decision_ids = fields.One2many('cold.quality.decision', 'lot_id', readonly=True, copy=False)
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

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            if vals.get('quality_status', self.env.context.get('default_quality_status', 'ok')) != 'ok':
                raise UserError('A new lot must start as compliant.')
            vals['quality_status'] = 'ok'
        return super().create(vals_list)

    def write(self, values):
        if 'quality_status' in values:
            if values['quality_status'] != 'in_review' or not self.env.user.has_group('stock.group_stock_manager'):
                raise AccessError('Use the quality decision workflow to change this status.')
        if 'quality_comment' in values:
            raise AccessError('Record the reason in the quality decision workflow.')
        return super().write(values)

    def _require_quality_manager(self):
        if not self.env.user.has_group('cold_chain.group_quality_manager'):
            raise AccessError('Only a cold-chain quality manager may decide on a lot.')

    def _decision_form(self, decision):
        self.ensure_one()
        self._require_quality_manager()
        self.check_access_rights('write')
        self.check_access_rule('write')
        return {'type': 'ir.actions.act_window', 'name': 'Confirm quality decision',
                'res_model': 'cold.quality.decision.wizard', 'view_mode': 'form', 'target': 'new',
                'context': {'default_lot_id': self.id, 'default_decision': decision}}

    def action_release(self):
        return self._decision_form('released')

    def action_reject(self):
        return self._decision_form('rejected')

    def apply_authenticated_quality_decision(self, decision, reason, subject, reviewer):
        # Only the Odoo Sync service account may relay an authenticated Keycloak identity.
        if not self.env.user.has_group('cold_chain.group_quality_relay'):
            raise AccessError('Quality decision relay access required.')
        return self._apply_decision(decision, reason, 'api', subject, reviewer)

    def _apply_decision(self, decision, reason, source, reviewer_id, reviewer):
        self.ensure_one()
        self.check_access_rights('write')
        self.check_access_rule('write')
        if decision not in ('released', 'rejected') or not isinstance(reason, str) or not reason.strip():
            raise UserError('Choose release or reject and enter a reason.')
        if not reviewer_id or not reviewer:
            raise UserError('An authenticated reviewer is required.')
        reason = reason.strip()
        self.env.cr.execute('SELECT id FROM stock_lot WHERE id=%s FOR UPDATE', [self.id])
        self.invalidate_recordset(['quality_status', 'decision_ids'])
        if self.quality_status != 'in_review':
            last = self.decision_ids[:1]
            if (self.quality_status == decision and last and last.decision == decision
                    and last.source == source and last.reviewer_id == reviewer_id and last.reason == reason):
                return True
            raise UserError('Only a lot in quarantine can receive a decision.')
        lot = self
        exposures = lot.excursion_ids.filtered('monitoring_ref').sorted('end', reverse=True)
        reference = exposures[0].name if exposures else lot.name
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
                    'origin': reference})
                scrap.action_validate()
            else:
                warehouse = self.env['stock.warehouse'].search([('company_id', '=', lot.company_id.id)], limit=1)
                if not warehouse:
                    raise UserError('No warehouse for the released lot')
                self.env['cold.excursion']._move_lot(
                    lot, quant.quantity, quarantine, warehouse.lot_stock_id, reference + ' release')
        if decision == 'released' and lot.expiration_date and exposures:
            lot.expiration_date -= timedelta(hours=lot._lost_hours(exposures[0]))
        super().write({'quality_status': decision, 'quality_comment': reason})
        self.env['cold.quality.decision'].sudo().create({
            'lot_id': lot.id, 'decision': decision, 'reason': reason, 'reviewer': reviewer,
            'reviewer_id': reviewer_id, 'source': source, 'decided_at': fields.Datetime.now(),
        })
        return True
