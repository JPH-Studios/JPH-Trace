const PRICES = { tea: 3, coffee: 4 };

export function price(name) {
  return PRICES[name] || 0;
}
