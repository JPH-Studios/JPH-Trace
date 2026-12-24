import { price } from "./prices.js";
import { count } from "./stock.js";

export function loadShop() {
  return {
    tea: { price: price("tea"), count: count("tea") },
    coffee: { price: price("coffee"), count: count("coffee") },
  };
}
