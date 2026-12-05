import { describe, expect, it } from "vitest";
import {
	clearPromotionDiscount,
	hasPromotionDiscount,
	isFreePromoRow,
	isOfferUomEligible,
	scaleRateForUomChange,
	shouldPreserveRateOnUomChange,
} from "../uomPricingLock";

describe("uomPricingLock", () => {
	it("treats free / standalone GWP rows as promo-owned", () => {
		expect(isFreePromoRow({ is_free_item: 1 })).toBe(true);
		expect(isFreePromoRow({ _isStandaloneFreeRow: true })).toBe(true);
		expect(isFreePromoRow({ is_free_item: 0 })).toBe(false);
	});

	it("preserves rate on UOM change for free, promo-sourced, and manual rates", () => {
		expect(shouldPreserveRateOnUomChange({ is_free_item: 1, rate: 0 })).toBe(true);
		expect(
			shouldPreserveRateOnUomChange({
				discount_source: "item_level_promotion",
				rate: 8,
			})
		).toBe(true);
		expect(
			shouldPreserveRateOnUomChange({
				discount_source: "accumulative_promotion",
				rate: 8,
			})
		).toBe(true);
		expect(
			shouldPreserveRateOnUomChange({
				is_rate_manually_edited: 1,
				rate: 9,
			})
		).toBe(true);
		expect(
			shouldPreserveRateOnUomChange({
				discount_source: "manual_discount",
				rate: 9,
			})
		).toBe(false);
		expect(shouldPreserveRateOnUomChange({ rate: 10 })).toBe(false);
	});

	it("scales rates by conversion factor so free stays zero", () => {
		expect(scaleRateForUomChange(0, 1, 12)).toBe(0);
		expect(scaleRateForUomChange(10, 1, 12)).toBe(120);
		expect(scaleRateForUomChange(120, 12, 1)).toBe(10);
	});
});

describe("UOM-specific Pricing Rule re-evaluation", () => {
	it("clears a stale Pricing Rule discount after the line moves to another UOM", () => {
		const line = {
			item_code: "15W405LGTXCAS-CASTROL",
			uom: "Box",
			discount_percentage: 1.01,
			discount_amount: 0,
			pricing_rules: ["PRLE-197380"],
		};
		expect(clearPromotionDiscount(line)).toBe(true);
		expect(line.discount_percentage).toBe(0);
		expect(line.discount_amount).toBe(0);
		expect(line.pricing_rules).toEqual([]);
	});

	it("handles pricing_rules echoed back as a comma-separated string", () => {
		const line = { discount_percentage: 5, pricing_rules: "PRLE-1, PRLE-2" };
		expect(hasPromotionDiscount(line)).toBe(true);
		expect(clearPromotionDiscount(line)).toBe(true);
		expect(line.discount_percentage).toBe(0);
	});

	it("keeps a manual cashier discount", () => {
		const line = { discount_percentage: 3, pricing_rules: [], discount_source: "manual_discount" };
		expect(clearPromotionDiscount(line)).toBe(false);
		expect(line.discount_percentage).toBe(3);
		expect(line.discount_source).toBe("manual_discount");
	});

	it("does not touch free promotional rows", () => {
		const line = { is_free_item: 1, discount_percentage: 100, pricing_rules: ["PRLE-9"] };
		expect(clearPromotionDiscount(line)).toBe(false);
		expect(line.discount_percentage).toBe(100);
	});

	it("matches offers to the line UOM", () => {
		const offer = { eligible_item_uoms: { "15W405LGTXCAS-CASTROL": ["Nos"] } };
		expect(isOfferUomEligible(offer, { item_code: "15W405LGTXCAS-CASTROL", uom: "Nos" })).toBe(true);
		expect(isOfferUomEligible(offer, { item_code: "15W405LGTXCAS-CASTROL", uom: "Box" })).toBe(false);
		// no UOM on the rule row, or an older server without the map -> any UOM
		expect(isOfferUomEligible({ eligible_item_uoms: { X: [] } }, { item_code: "X", uom: "Box" })).toBe(true);
		expect(isOfferUomEligible({}, { item_code: "X", uom: "Box" })).toBe(true);
	});
});
