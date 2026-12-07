from odoo import api, models, fields
from odoo.exceptions import AccessError, UserError


class MaintenanceEquipment(models.Model):
    _inherit = 'maintenance.equipment'

    equipment_type = fields.Selection(
        selection=[
            ('cold_unit', 'Cold Unit (Refrigeration)'),
            ('vehicle', 'Refrigerated Vehicle'),
            ('other', 'Other'),
        ],
        string='Equipment Type',
        default='cold_unit',
    )
    cold_unit_code = fields.Char(
        string='Cold Unit Code',
        help='Links this equipment to its cold unit in the monitoring platform (e.g. T-03, CF-A).',
        index=True,
    )
    # For trucks: link to the fleet vehicle
    vehicle_id = fields.Many2one(
        comodel_name='fleet.vehicle',
        string='Fleet Vehicle',
        help='For refrigerated trucks — link to the fleet vehicle record.',
    )
    # For cold rooms: link to the stock location
    location_id = fields.Many2one(
        comodel_name='stock.location',
        string='Stock Location',
        help='For cold rooms — link to the warehouse stock location.',
    )


class MaintenanceRequest(models.Model):
    _inherit = 'maintenance.request'

    cold_chain_alert_ref = fields.Char(index=True, copy=False)
    _sql_constraints = [
        ('cold_chain_alert_unique', 'unique(cold_chain_alert_ref)', 'This monitoring alert already has a request.'),
    ]

    @api.model
    def apply_compressor_warning(self, event):
        if not self.env.user.has_group('maintenance.group_equipment_manager'):
            raise AccessError('Maintenance manager access required')
        reference = str(event['alert_id'])
        existing = self.search([('cold_chain_alert_ref', '=', reference)], limit=1)
        if existing:
            return existing.id
        equipment = self.env['maintenance.equipment'].search([('cold_unit_code', '=', event['unit_code'])], limit=2)
        if len(equipment) != 1:
            raise UserError('Link one compressor equipment record to ' + event['unit_code'])
        return self.create({
            'cold_chain_alert_ref': reference,
            'name': 'Compressor degradation — ' + event['unit_code'],
            'equipment_id': equipment.id,
            'maintenance_type': 'preventive',
            'description': 'Inspect cooling performance following cold-chain alert ' + reference,
        }).id
