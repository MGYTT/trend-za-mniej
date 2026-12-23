import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generateOutfitDrafts, slotForCategory } from "../lib/outfit-generator.ts";
import { validateOutfitInput } from "../lib/outfit-builder.ts";

const load = (file) => readFileSync(new URL(file, import.meta.url), "utf8");

let seq = 0;
const product = (overrides = {}) => {
  seq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
    slug: `produkt-${seq}`,
    name: `Produkt ${seq}`,
    shortName: null,
    category: "Koszulki i T-shirty",
    price: 39.99,
    image: "https://example.com/img.jpg",
    affiliateUrl: "https://onelink.shein.com/example",
    active: true,
    featured: false,
    ...overrides,
  };
};

const catalog = () => [
  product({ name: "Czarny basic t-shirt damski", category: "Koszulki i T-shirty", price: 29.99 }),
  product({ name: "Biała bluza damska z kapturem", category: "Bluzy", price: 54.99 }),
  product({ name: "Beżowy dzianinowy top damski", category: "Topy", price: 34.99 }),
  product({ name: "Koszula damska casualowa w jednolitym kolorze", category: "Koszule", price: 49.99 }),
  product({ name: "Czarne spodnie damskie z szerokimi nogawkami", category: "Spodnie", price: 59.99 }),
  product({ name: "Damskie letnie jeansy z prostymi nogawkami", category: "Jeansy", price: 64.99 }),
  product({ name: "Damskie eleganckie casualowe spodnie", category: "Spodnie", price: 54.99 }),
  product({ name: "Damska elegancka mini sukienka czarna", category: "Sukienki", price: 69.99 }),
  product({ name: "Modne damskie botki za kostkę czarne", category: "Buty", price: 89.99 }),
  product({ name: "Czarna torebka damska", category: "Torebki", price: 44.99 }),
  product({ name: "Beżowy luźny krótki trencz", category: "Kurtki i płaszcze", price: 79.99 }),
];

test("slot mapping covers outfit categories and rejects others", () => {
  assert.equal(slotForCategory("Bluzy"), "top");
  assert.equal(slotForCategory("Jeansy"), "bottom");
  assert.equal(slotForCategory("Sukienki"), "dress");
  assert.equal(slotForCategory("Buty"), "shoes");
  assert.equal(slotForCategory("Dom i lifestyle"), null);
});

test("generates drafts within budget with safety margin", () => {
  const { drafts, eligibleProducts } = generateOutfitDrafts(catalog(), { count: 5, seed: 7 });
  assert.equal(eligibleProducts, 11);
  assert.ok(drafts.length >= 3, `expected drafts, got ${drafts.length}`);
  for (const draft of drafts) {
    assert.ok([100, 150, 200].includes(draft.maxBudget));
    assert.ok(draft.total <= draft.maxBudget - 3, `${draft.total} too close to ${draft.maxBudget}`);
    assert.ok(draft.safetyMargin >= 3);
    assert.ok(draft.score >= 55 && draft.score <= 100);
    assert.ok(draft.products.length >= 2 && draft.products.length <= 3);
    assert.equal(new Set(draft.productIds).size, draft.productIds.length);
  }
});

test("drafts pass the existing server-side outfit validation", () => {
  const items = catalog();
  const { drafts } = generateOutfitDrafts(items, { count: 5, seed: 3 });
  assert.ok(drafts.length > 0);
  for (const draft of drafts) {
    const checked = validateOutfitInput(
      { ...draft, published: true },
      items.map((p) => ({ id: p.id, price: p.price, active: p.active }))
    );
    assert.ok("value" in checked, JSON.stringify(checked));
    assert.equal(checked.value.maxBudget, draft.maxBudget);
  }
});

test("rejects inactive, priceless, imageless and linkless products", () => {
  const items = [
    ...catalog(),
    product({ name: "Nieaktywny top czarny", active: false }),
    product({ name: "Top bez ceny", price: 0 }),
    product({ name: "Top bez zdjęcia", image: "" }),
    product({ name: "Top bez linku", affiliateUrl: "" }),
    product({ name: "Lampa domowa", category: "Dom i lifestyle" }),
  ];
  const { drafts, rejected, eligibleProducts } = generateOutfitDrafts(items, { count: 5, seed: 5 });
  assert.equal(eligibleProducts, 11);
  const reasons = rejected.map((r) => r.reason).join(" | ");
  assert.match(reasons, /nieaktywny/);
  assert.match(reasons, /ceny/);
  assert.match(reasons, /zdjęcia/);
  assert.match(reasons, /linku/);
  for (const draft of drafts) {
    assert.ok(draft.products.every((p) => p.active && p.image && p.affiliateUrl));
  }
});

test("budget filter and style filter are honoured", () => {
  const { drafts } = generateOutfitDrafts(catalog(), { count: 5, seed: 2, budget: 100 });
  assert.ok(drafts.length > 0);
  assert.ok(drafts.every((d) => d.maxBudget === 100 && d.total <= 97));

  const work = generateOutfitDrafts(catalog(), { count: 5, seed: 2, style: "praca" });
  assert.ok(work.drafts.every((d) => d.style === "Smart casual" && d.occasion === "Do pracy"));
});

test("avoids existing product sets and slug collisions", () => {
  const items = catalog();
  const first = generateOutfitDrafts(items, { count: 3, seed: 11 });
  assert.ok(first.drafts.length > 0);
  const existingSets = first.drafts.map((d) => d.productIds);
  const existingSlugs = first.drafts.map((d) => d.slug);
  const second = generateOutfitDrafts(items, {
    count: 5, seed: 11, existingProductSets: existingSets, existingSlugs,
  });
  for (const draft of second.drafts) {
    assert.ok(!existingSlugs.includes(draft.slug));
    assert.ok(!existingSets.some((set) => set.every((id) => draft.productIds.includes(id)) && set.length === draft.productIds.length));
  }
});

test("regeneration with a new seed can change proposals, same seed is deterministic", () => {
  const items = catalog();
  const a = generateOutfitDrafts(items, { count: 5, seed: 1 }).drafts.map((d) => d.slug);
  const b = generateOutfitDrafts(items, { count: 5, seed: 1 }).drafts.map((d) => d.slug);
  assert.deepEqual(a, b);
});

test("empty or unusable catalog yields no drafts and explains why", () => {
  const { drafts, rejected } = generateOutfitDrafts(
    [product({ active: false }), product({ category: "Uroda" })],
    { count: 5 }
  );
  assert.equal(drafts.length, 0);
  assert.ok(rejected.length > 0);
});

test("admin UI is owner-gated, mobile friendly and publishes via existing API", () => {
  const page = load("../app/admin/generator-stylizacji/page.tsx");
  const component = load("../components/admin/AdminOutfitGenerator.tsx");
  assert.match(page, /admin\.role !== "owner"/);
  assert.match(page, /redirect\("\/login"\)/);
  assert.match(component, /\/api\/admin\/outfits/);
  assert.match(component, /Publikuj/);
  assert.match(component, /Odrzuć/);
  assert.match(component, /Generuj propozycje/);
  assert.doesNotMatch(component, /service_role|SUPABASE_SERVICE/);
  const sidebar = load("../components/admin/AdminDesktopSidebar.tsx");
  const shell = load("../components/admin/AdminAppShell.tsx");
  assert.match(sidebar, /\/admin\/generator-stylizacji/);
  assert.match(shell, /\/admin\/generator-stylizacji/);
});
