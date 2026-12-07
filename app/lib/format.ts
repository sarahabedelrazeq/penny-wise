// Change this to your currency (e.g. "JOD", "EUR").
export const CURRENCY = "USD";

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: CURRENCY,
});

export const formatMoney = (cents: number) => money.format(cents / 100);

/** Cents → the value an <input type="number"> expects, e.g. 1250 → "12.50". */
export const centsToInput = (cents: number) => (cents / 100).toFixed(2);
