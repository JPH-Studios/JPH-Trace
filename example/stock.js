const STOCK = { tea: 12, coffee: 7 };

export function count(name) {
  return STOCK[name] || 0;
}
