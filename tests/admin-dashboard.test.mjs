import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildAdminDashboard } from "../lib/admin-dashboard.ts";

const load = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const now = new Date("2026-12-23T12:00:00");
const daysAgo = (days) => new Date(now.getTime() - days * 86_400_000).toISOString();

let seq = 0;
const product = (overrides = {}) => ({
  id: `p-${++seq}`, slug: `produkt-${seq}`, name: `Produkt ${seq}`,
  category: "Spodnie", price: 40, image: "https://example.com/i.jpg",
  affiliateUrl: "https://onelink.shein.com/x", active: true, ...overrides,
});
const outfit = (overrides = {}) => ({
  id: `o-${++seq}`, slug: `stylizacja-${seq}`, title: `Stylizacja ${seq}`,
  occasion: "Weekend", style: "Casual", productIds: [], maxBudget: 100,
  published: true, createdAt: daysAgo(2), updatedAt: daysAgo(1), ...overrides,
});
const click = (overrides = {}) => ({
  productId: null, source: "product", outfitSlug: null, createdAt: daysAgo(0), ...overrides,
});

test("click windows: today, 7d, 30d and trend vs previous week", () => {
  const p = product();
  const clicks = [
    click({ productId: p.id, createdAt: daysAgo(0) }),
    click({ productId: p.id, createdAt: daysAgo(3) }),
    click({ productId: p.id, createdAt: daysAgo(10) }),
    click({ productId: p.id, createdAt: daysAgo(20) }),
    click({ productId: p.id, createdAt: daysAgo(40) }),
  ];
  const d = buildAdminDashboard({ clicks, products: [p], outfits: [], now });
  assert.equal(d.clicksToday, 1);
  assert.equal(d.clicks7d, 2);
  assert.equal(d.clicks30d, 4);
  assert.equal(d.clicksTrendPercent, 100);
});

test("top products and outfits ranked by 30d clicks, unknown product skipped", () => {
  const a = product({ name: "Hit" });
  const b = product({ name: "Słaby" });
  const look = outfit({ slug: "hit-zestaw", title: "Hit zestaw", productIds: [a.id] });
  const clicks = [
    click({ productId: a.id, source: "outfit", outfitSlug: "hit-zestaw" }),
    click({ productId: a.id, source: "outfit", outfitSlug: "hit-zestaw", createdAt: daysAgo(2) }),
    click({ productId: b.id, createdAt: daysAgo(1) }),
    click({ productId: "usuniety", createdAt: daysAgo(1) }),
  ];
  const d = buildAdminDashboard({ clicks, products: [a, b], outfits: [look], now });
  assert.equal(d.topProducts[0].name, "Hit");
  assert.equal(d.topProducts[0].clicks30d, 2);
  assert.equal(d.topProducts.length, 2);
  assert.equal(d.topOutfits[0].title, "Hit zestaw");
  assert.equal(d.outfitClicks30d, 2);
  assert.equal(d.productClicks30d, 2);
});

test("todo counts combine critical alerts, ready drafts and product issues", () => {
  const expensive = product({ price: 130 });
  const cheap = product({ price: 50 });
  const broken = product({ image: null, category: null });
  const over = outfit({ productIds: [expensive.id], maxBudget: 100, published: true });
  const draft = outfit({ productIds: [cheap.id], maxBudget: 100, published: false });
  const d = buildAdminDashboard({ clicks: [], products: [expensive, cheap, broken], outfits: [over, draft], now });
  assert.equal(d.criticalAlerts, 1);
  assert.equal(d.readyDrafts, 1);
  assert.equal(d.productsWithIssues, 1);
  assert.equal(d.todoCount, 3);
  assert.match(d.report.recommendedAction, /krytycznych/);
  assert.equal(d.publishedOutfits, 1);
  assert.equal(d.draftOutfits, 1);
});

test("empty data is honest zeros, no fake trend", () => {
  const d = buildAdminDashboard({ clicks: [], products: [], outfits: [], now });
  assert.equal(d.clicks30d, 0);
  assert.equal(d.clicksTrendPercent, null);
  assert.deepEqual(d.topProducts, []);
  assert.match(d.report.recommendedAction, /Wszystko czyste/);
});

test("/admin page wires dashboard data, mobile summary and quick actions", () => {
  const page = load("../app/admin/page.tsx");
  const mobile = load("../components/admin/AdminMobileDashboard.tsx");
  assert.match(page, /buildAdminDashboard/);
  assert.match(page, /affiliate_clicks/);
  assert.match(page, /editorial_outfits/);
  assert.match(page, /Top klikane produkty/);
  assert.match(page, /Do zrobienia/);
  assert.match(page, /Ostatnie stylizacje/);
  assert.match(mobile, /recommendedAction/);
  assert.match(mobile, /clicks7d/);
  assert.match(mobile, /topProducts/);
});
