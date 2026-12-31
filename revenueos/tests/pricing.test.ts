import { describe, expect, it } from "vitest";
import {
  assertAgreedPriceUnchanged,
  calculateQuotationTotals,
  resolveRegionalPrice,
} from "../lib/pricing";

const basePrice = {
  id: "price_1",
  productId: "product_1",
  currency: "EUR",
  unitAmount: 9900,
  priceBookVersion: "2026-11-base-v1",
};

const regionalPrices = [
  {
    priceId: "price_1",
    country: "IN",
    currency: "INR",
    unitAmount: 499900,
    priceBookVersion: "2026-11-base-v1",
    taxCode: "GST",
  },
  {
    priceId: "price_1",
    country: "GLOBAL",
    currency: "USD",
    unitAmount: 10900,
    priceBookVersion: "2026-11-base-v1",
    taxCode: null,
  },
];

describe("regional pricing", () => {
  it("prefers an exact country and currency match", () => {
    const resolved = resolveRegionalPrice({
      basePrice,
      regionalPrices,
      country: "IN",
      currency: "INR",
    });
    expect(resolved.matchedBy).toBe("REGION");
    expect(resolved.unitAmount).toBe(499900);
    expect(resolved.taxCode).toBe("GST");
  });

  it("falls back to a global price for the same currency", () => {
    const resolved = resolveRegionalPrice({
      basePrice,
      regionalPrices,
      country: "US",
      currency: "USD",
    });
    expect(resolved.matchedBy).toBe("CURRENCY");
    expect(resolved.unitAmount).toBe(10900);
  });

  it("uses the base price when currency already matches", () => {
    const resolved = resolveRegionalPrice({
      basePrice,
      regionalPrices,
      country: "DE",
      currency: "EUR",
    });
    expect(resolved.matchedBy).toBe("BASE");
    expect(resolved.unitAmount).toBe(9900);
  });

  it("converts with recorded FX metadata when no regional price exists", () => {
    const resolved = resolveRegionalPrice({
      basePrice,
      regionalPrices,
      country: "SG",
      currency: "SGD",
      exchangeRate: 1.44,
      fxSource: "manual",
    });
    expect(resolved.matchedBy).toBe("FX");
    expect(resolved.unitAmount).toBe(14256);
    expect(resolved.exchangeRate).toBe(1.44);
  });

  it("refuses silent currency conversion without a rate", () => {
    expect(() =>
      resolveRegionalPrice({ basePrice, regionalPrices, country: "SG", currency: "SGD" }),
    ).toThrow("No SGD price");
  });
});

describe("quotation totals", () => {
  it("applies discount before tax", () => {
    const totals = calculateQuotationTotals({
      items: [
        { quantity: 2, unitAmount: 10_000 },
        { quantity: 1, unitAmount: 5_000 },
      ],
      discountBps: 1000,
      taxRateBps: 1900,
      currency: "eur",
    });
    expect(totals.subtotal).toBe(25_000);
    expect(totals.discountAmount).toBe(2_500);
    expect(totals.taxAmount).toBe(4_275);
    expect(totals.total).toBe(26_775);
    expect(totals.currency).toBe("EUR");
  });

  it.each([0, -1, 1.5, NaN, Infinity, 2 ** 31])("rejects quantity %s", (quantity) => {
    expect(() =>
      calculateQuotationTotals({ items: [{ quantity, unitAmount: 0 }], currency: "EUR" }),
    ).toThrow();
  });

  it.each([-1, 1.5, NaN, Infinity, 2 ** 31])("rejects unit amount %s", (unitAmount) => {
    expect(() =>
      calculateQuotationTotals({ items: [{ quantity: 1, unitAmount }], currency: "EUR" }),
    ).toThrow();
  });

  it("accepts free items and full discounts", () => {
    const items = [{ quantity: 1, unitAmount: 0 }, { quantity: 2, unitAmount: 100 }];
    expect(calculateQuotationTotals({ items, currency: "EUR", discountBps: 10_000 }).total).toBe(0);
  });

  it.each([-1, 10_001, 0.5])("rejects invalid rates of %s basis points", (rate) => {
    const quote = { items: [{ quantity: 1, unitAmount: 100 }], currency: "EUR" };
    expect(() => calculateQuotationTotals({ ...quote, taxRateBps: rate })).toThrow();
    expect(() => calculateQuotationTotals({ ...quote, discountBps: rate })).toThrow();
  });

  it("checks storage limits for line amounts, subtotals and totals with tax", () => {
    const max = { quantity: 1, unitAmount: 2 ** 31 - 1 };
    const quote = { items: [max], currency: "EUR" };
    expect(calculateQuotationTotals(quote).subtotal).toBe(max.unitAmount);
    expect(() => calculateQuotationTotals({ ...quote, items: [{ ...max, quantity: 2 }] })).toThrow();
    expect(() => calculateQuotationTotals({ ...quote, items: [max, max] })).toThrow();
    expect(() => calculateQuotationTotals({ ...quote, taxRateBps: 1 })).toThrow();
  });

  it("detects changed agreed prices", () => {
    expect(() => assertAgreedPriceUnchanged(10_000, 10_001)).toThrow("agreed quotation price");
  });
});
