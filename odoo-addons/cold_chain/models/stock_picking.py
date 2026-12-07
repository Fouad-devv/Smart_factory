from odoo import models
from odoo.osv import expression


class StockMove(models.Model):
    _inherit = 'stock.move'

    def _update_reserved_quantity_vals(self, need, location_id, quant_ids=None, lot_id=None,
                                       package_id=None, owner_id=None, strict=True):
        product = self.product_id
        if need > 0 and product.requires_cold_chain and product.tracking != 'none':
            warehouse = self.picking_type_id.warehouse_id
            # Include warehouse pick and pack operations feeding a multi-step delivery.
            if (self.location_dest_id.usage == 'customer' or
                    (self.picking_type_id and self.picking_type_id in
                     (warehouse.pick_type_id | warehouse.pack_type_id))):
                if quant_ids is None:
                    quant_ids = self.env['stock.quant']
                quant_ids = quant_ids.with_context(cold_chain_fefo=True, with_expiration=self.date)
        return super()._update_reserved_quantity_vals(
            need, location_id, quant_ids, lot_id, package_id, owner_id, strict)


class StockQuant(models.Model):
    _inherit = 'stock.quant'

    def _gather(self, product_id, location_id, lot_id=None, package_id=None, owner_id=None,
                strict=False, qty=0):
        if not self.env.context.get('cold_chain_fefo'):
            return super()._gather(product_id, location_id, lot_id, package_id, owner_id, strict, qty)

        domain = self._get_gather_domain(product_id, location_id, lot_id, package_id, owner_id, strict)
        eligible = [('lot_id', '!=', False), ('lot_id.quality_status', 'not in', ['in_review', 'rejected'])]
        if self:
            eligible.append(('id', 'in', self.ids))
        quarantine = self.env['stock.location'].with_context(active_test=False).search([
            ('is_quarantine', '=', True)])
        if quarantine:
            eligible += ['!', ('location_id', 'child_of', quarantine.ids)]
        # Existing monitored lots can have an expiry without a removal date. Odoo's
        # stored quant expiry also reflects the revised shelf life after a release.
        return self.search(expression.AND([domain, eligible]), order='expiration_date, in_date, id')
