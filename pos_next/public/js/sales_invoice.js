// Copyright (c) 2026, BrainWise and contributors
// For license information, please see license.txt

// Re-apply Pricing Rules when the UOM of a Sales Invoice item row changes.
//
// Pricing Rules can be set for one UOM only (e.g. an Item Code rule for "Nos").
// When a row's UOM changes, the discount given by the previous UOM's rule is
// cleared and the Pricing Rules are looked up again for the new UOM, so a row
// switched from "Nos" to "Box" gets 0% unless a rule matches "Box".
// The POS screen does the same in POS/src/stores/posCart.js (applyUomChange).
//
// Skipped when "Ignore Pricing Rule" is ticked or the invoice is not a draft.

frappe.ui.form.on("Sales Invoice Item", {
	uom(frm, cdt, cdn) {
		const row = locals[cdt][cdn];
		if (!row.item_code || !row.uom || frm.doc.docstatus !== 0 || frm.doc.ignore_pricing_rule) {
			return;
		}

		const uom = row.uom;
		// Let ERPNext fetch the conversion factor and the new UOM's price first.
		setTimeout(
			() => frappe.after_ajax(() => pos_next_reapply_pricing_rules(frm, cdt, cdn, uom)),
			300
		);
	},
});

async function pos_next_reapply_pricing_rules(frm, cdt, cdn, uom) {
	const row = locals[cdt] && locals[cdt][cdn];
	// Row removed, or the UOM changed again in the meantime.
	if (!row || row.uom !== uom) return;

	// Drop the previous UOM's rule and its discount (rate goes back to the price list rate).
	row.pricing_rules = "";
	await frappe.model.set_value(cdt, cdn, "discount_percentage", 0);
	await frappe.model.set_value(cdt, cdn, "discount_amount", 0);

	// Look up the Pricing Rules again for the new UOM (ERPNext's own pricing rule call).
	if (typeof frm.cscript.apply_pricing_rule === "function") {
		await frm.cscript.apply_pricing_rule(row, true);
	}
}
