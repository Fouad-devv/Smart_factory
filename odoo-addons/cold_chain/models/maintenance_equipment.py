from odoo import models, fields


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
