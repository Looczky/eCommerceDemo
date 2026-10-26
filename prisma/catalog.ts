/** Stable demo identities and creation defaults; never real customer data. */
export const categories = [
  { id: "10000000-0000-4000-8000-000000000001", slug: "home-living", name: "Home & Living" },
  { id: "10000000-0000-4000-8000-000000000002", slug: "workspace", name: "Workspace" },
  { id: "10000000-0000-4000-8000-000000000003", slug: "everyday-carry", name: "Everyday Carry" },
  { id: "10000000-0000-4000-8000-000000000004", slug: "outdoors", name: "Outdoors" },
] as const;

type ProductSeed = {
  id: string;
  sku: string;
  slug: string;
  name: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  categoryId: string;
  unitPriceMinor: number;
  currency: "USD";
  stockQuantity: number;
  isActive: boolean;
};

const entries: Array<[number, string, string, number, number, string]> = [
  [0, "stoneware-mug", "Stoneware Mug", 2400, 32, "A softly rounded ceramic mug with a matte oat glaze. Holds 12 oz for slow mornings and an afternoon tea break."],
  [0, "linen-throw", "Linen Throw", 8900, 18, "An airy woven linen throw in warm sand. A generous 50 by 70 inch layer for the sofa, reading chair, or a quiet evening."],
  [0, "oak-serving-board", "Oak Serving Board", 4800, 15, "A solid oak serving board with a rounded handle and food-safe finish. Made for sharing bread, fruit, and good company."],
  [0, "amber-candle", "Amber Candle", 2800, 0, "A cedar and bergamot candle poured into a reusable amber glass jar. A soft scent for winding down after a busy day."],
  [0, "ceramic-vase", "Ceramic Vase", 4200, 21, "A sculptural ceramic vase in soft chalk with a narrow neck. Beautiful with a single stem or on its own."],
  [0, "cotton-cushion", "Cotton Cushion", 3600, 24, "A textured cotton cushion in muted olive with a removable cover. An easy finishing touch for your favorite corner."],
  [1, "task-lamp", "Task Lamp", 12900, 12, "An adjustable metal desk lamp in deep forest green. A focused pool of warm light for reading, drawing, and thoughtful work."],
  [1, "desk-organizer", "Desk Organizer", 3800, 20, "A compact oak desktop organizer with space for pens, notes, and the little things. Keeps your working day feeling clear."],
  [1, "dot-grid-notebook", "Dot Grid Notebook", 1800, 50, "A lay-flat notebook with 160 dot-grid pages and a cloth cover. Your everyday home for ideas, lists, and first drafts."],
  [1, "brass-pen", "Brass Pen", 3200, 35, "A refillable solid brass ballpoint pen with a satisfying weight. Its natural finish develops a personal patina over time."],
  [1, "felt-desk-mat", "Felt Desk Mat", 4500, 27, "A generous charcoal felt desk mat that softens your work surface. Sized for a keyboard, mouse, and room to think."],
  [1, "analog-clock", "Analog Clock", 5800, 1, "A quiet sweep wall clock with an oak frame and clear ivory face. Simple timekeeping for a calmer workspace."],
  [2, "canvas-tote", "Canvas Tote", 3900, 40, "A sturdy natural canvas tote with long handles and an inside pocket. Room for groceries, a notebook, and everyday essentials."],
  [2, "zip-pouch", "Zip Pouch", 2200, 30, "A compact cotton canvas zip pouch in rust. Collects cables, pencils, and the small essentials that like to wander."],
  [2, "leather-cardholder", "Leather Cardholder", 4600, 25, "A slim vegetable-tanned leather cardholder with four card slots. A considered everyday piece that gets better with use."],
  [2, "key-loop", "Key Loop", 1400, 45, "A simple woven key loop with a brass split ring. Easy to find in a bag and comfortable to carry in hand."],
  [2, "commuter-backpack", "Commuter Backpack", 11900, 16, "A clean canvas backpack with a padded 15 inch laptop sleeve. Thoughtful pockets for the commute and the long way home."],
  [2, "travel-wallet", "Travel Wallet", 6400, 14, "A zipped travel wallet for a passport, cards, and folded documents. Keep the important things together on your next trip."],
  [3, "trail-bottle", "Trail Bottle", 3400, 38, "A double-wall stainless steel bottle in eucalyptus green. Its 24 oz capacity keeps a refreshing drink close on the trail."],
  [3, "picnic-blanket", "Picnic Blanket", 7800, 19, "A roll-up cotton picnic blanket with a water-resistant underside. An inviting place to pause in the park or by the shore."],
  [3, "camp-cup", "Camp Cup", 2000, 33, "A lightweight enamel camp cup with a forest green rim. For coffee at sunrise and a well-earned drink by the fire."],
  [3, "folding-stool", "Folding Stool", 6900, 11, "A folding oak and canvas stool that packs flat. A useful extra seat for camping, garden afternoons, and impromptu gatherings."],
  [3, "sun-cap", "Sun Cap", 2900, 28, "A soft cotton twill cap with an adjustable strap in warm clay. An easy companion for bright days outside."],
  [3, "field-journal", "Field Journal", 1600, 42, "A pocket-sized ruled journal with a durable olive cover. Record routes, small discoveries, and the places worth returning to."],
];

export const products: ProductSeed[] = entries.map(([categoryIndex, slug, name, unitPriceMinor, stockQuantity, description], index) => ({
  id: `20000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  sku: `FF-${String(index + 1).padStart(3, "0")}`,
  slug,
  name,
  description,
  imageUrl: `/products/${slug}.svg`,
  imageAlt: `Illustration of the ${name.toLowerCase()} on a warm neutral background`,
  categoryId: categories[categoryIndex].id,
  unitPriceMinor,
  currency: "USD",
  stockQuantity,
  isActive: true,
}));

products.push({
  ...products[12],
  id: "20000000-0000-4000-8000-000000000025",
  sku: "FF-ARCHIVE-001",
  slug: "archived-canvas-tote",
  name: "Archived Canvas Tote",
  description: "An inactive catalog fixture used to exercise unavailable product behavior. Never shown in the storefront.",
  isActive: false,
  stockQuantity: 8,
});
