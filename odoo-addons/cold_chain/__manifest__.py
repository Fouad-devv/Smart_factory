{
    'name': 'Cold Chain Monitoring',
    'version': '17.0.1.2.0',
    'summary': 'Extend Odoo for cold chain supervision — excursions, quarantine, MKT',
    'description': """
Cold Chain Monitoring — Odoo Extension
=======================================
Extends product.template, stock.lot, maintenance.equipment, and stock.location
to support the Cold Chain Monitoring microservices platform:

- Temperature thresholds and Q10 degradation factor on products
- Excursion records linked to lots with MKT and shelf-life calculation
- Quarantine workflow with quality decision (release / reject)
- Automatic maintenance requests on cold unit equipment
- Quarantine stock location marker
    """,
    'author': 'ENSA Béni Mellal — Transformation Digitale Industrielle',
    'category': 'Inventory/Traceability',
    'license': 'LGPL-3',
    'depends': [
        'stock',
        'product_expiry',
        'maintenance',
        'fleet',
        'product',
    ],
    'data': [
        'security/ir.model.access.csv',
        'security/security.xml',
        'data/stock_location_data.xml',
        'views/product_template_views.xml',
        'views/cold_excursion_views.xml',
        'views/stock_lot_views.xml',
        'views/maintenance_equipment_views.xml',
        'views/menus.xml',
    ],
    'installable': True,
    'auto_install': False,
    'application': False,
}
