import { line } from "./format.js";

export function start(shop) {
  for (const [name, item] of Object.entries(shop)) {
    console.log(line(name, item.price, item.count));
  }
}
