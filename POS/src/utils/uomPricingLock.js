/**
 * UOM pricing lock helpers.
 *
 * Changing UOM must not fetch a fresh price-list rate when the line is
 * promotion-owned (free/GWP) or already under a locked promo / manual rate.
 * Those paths would otherwise bypass the same free/promo pricing lock as
 * rate editing.
 */

const PROMO_DISCOUNT_SOURCES = new Set([
	"item_level_promotion",
	"accumulative_promotion",
]);

/**
 * Free / GWP rows are wholly owned by the promotion engine.
 * @param {Object|null|undefined} item
 * @returns {boolean}
 */
export function isFreePromoRow(item) {
	return Boolean(item?.is_free_item || item?._isStandaloneFreeRow);
}

/**
 * Whether a UOM change must preserve (scale) the current rate instead of
 * replacing it from the price list.
 * @param {Object|null|undefined} item
 * @returns {boolean}
 */
export function shouldPreserveRateOnUomChange(item) {
	if (!item) return false;
	if (isFreePromoRow(item)) return true;
	if (item.is_rate_manually_edited === 1 || item.is_rate_manually_edited === true) {
		return true;
	}
	return PROMO_DISCOUNT_SOURCES.has(item.discount_source);
}

/**
 * Scale a unit rate from one conversion factor to another.
 * @param {number} rate
 * @param {number} fromConversion
 * @param {number} toConversion
 * @returns {number}
 */
export function scaleRateForUomChange(rate, fromConversion, toConversion) {
	const from = Number(fromConversion) || 1;
	const to = Number(toConversion) || 1;
	return ((Number(rate) || 0) / from) * to;
}

/**
 * Whether a cart line currently carries a discount that came from a Pricing
 * Rule / offer (as opposed to a manual cashier discount).
 * @param {Object|null|undefined} item
 * @returns {boolean}
 */
export function hasPromotionDiscount(item) {
	if (!item || isFreePromoRow(item)) return false;
	const rules = item.pricing_rules;
	if (Array.isArray(rules)) return rules.length > 0;
	return typeof rules === "string" && rules.trim().length > 0;
}

/**
 * Drop a Pricing Rule / offer discount from a cart line.
 *
 * Used when the line no longer qualifies for the rule — e.g. the rule is set
 * for UOM "Nos" and the line was switched to "Box". Same behaviour as the
 * Sales Invoice desk form, where the rule is re-checked on UOM change.
 * A manual cashier discount (no pricing_rules on the line) is left untouched.
 *
 * Mutates `item`; the caller recalculates totals.
 * @param {Object} item
 * @returns {boolean} True if a promotion discount was removed
 */
export function clearPromotionDiscount(item) {
	if (!hasPromotionDiscount(item)) return false;
	item.discount_percentage = 0;
	item.discount_amount = 0;
	item.pricing_rules = [];
	item.free_qty = 0;
	item.gwp_free_qty = 0;
	if (PROMO_DISCOUNT_SOURCES.has(item.discount_source)) {
		item.discount_source = "";
	}
	return true;
}

/**
 * Whether a cart line's UOM is one the offer applies to.
 * `offer.eligible_item_uoms` maps item_code -> UOMs set on the Pricing Rule
 * row. An item with no UOM on its rule row (or an older server that does not
 * send the map) applies to every UOM, as in ERPNext.
 * @param {Object} offer
 * @param {Object} item
 * @returns {boolean}
 */
export function isOfferUomEligible(offer, item) {
	const uoms = offer?.eligible_item_uoms?.[item?.item_code];
	if (!Array.isArray(uoms) || uoms.length === 0) return true;
	return uoms.includes(item.uom || item.stock_uom);
}
