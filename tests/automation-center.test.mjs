import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  auditProducts,
  buildDailyReport,
  buildPublicationQueue,
  buildSocialPost,
  checkOutfits,
  promotionsStaleness,
} from "../lib/automation-center.ts";

const load = (file) => readFileSync(new URL(file, import.meta.url), "utf8");

let seq = 0;
const product = (overrides = {}) => {
  seq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
    slug: `produkt-${seq}`,
    name: `Produkt ${seq}`,
    category: "Spodnie",
    price: 40,
    image: "https://example.com/img.jpg",
    affiliateUrl: "https://onelink.shein.com/example",
    active: true,
    featured: false,
    ...overrides,
  };
};
const outfit = (overrides = {}) => ({
  id: `11111111-1111-4000-8000-${String(++seq).padStart(12, "0")}`,
  slug: `stylizacja-${seq}`,
  title: `Stylizacja testowa ${seq}`,
  occasion: "Weekend",
  style: "Casual",
  intro: "Wygodny zestaw na weekend do miasta i na spacer.",
  productIds: [],
  maxBudget: 100,
  published: true,
  createdAt: "2026-12-20T10:00:00Z",
  updatedAt: "2026-12-20T10:00:00Z",
  ...overrides,
});

test("over-budget published outfit is a critical alert with hide action", () => {
  const a = product({ price: 70 });
  const b = product({ price: 45 });
  const { alerts, checks } = checkOutfits(
    [outfit({ productIds: [a.id, b.id], maxBudget: 100, published: true })],
    [a, b]
  );
  const alert = alerts.find((x) => x.kind === "over-budget");
  assert.ok(alert);
  assert.equal(alert.severity, "critical");
  assert.equal(alert.suggestedAction, "hide");
  assert.equal(alert.total, 115);
  assert.equal(alert.margin, -15);
  assert.equal(checks[0].publishable, false);
});

test("low margin warns, healthy margin stays silent", () => {
  const a = product({ price: 60 });
  const b = product({ price: 39 });
  const tight = checkOutfits([outfit({ productIds: [a.id, b.id], maxBudget: 100 })], [a, b]);
  assert.ok(tight.alerts.some((x) => x.kind === "low-margin" && x.severity === "warning"));
  assert.equal(tight.checks[0].publishable, true);

  const c = product({ price: 30 });
  const d = product({ price: 40 });
  const healthy = checkOutfits([outfit({ productIds: [c.id, d.id], maxBudget: 100 })], [c, d]);
  assert.equal(healthy.alerts.length, 0);
});

test("inactive and missing products block publication", () => {
  const active = product({ price: 30 });
  const inactive = product({ price: 30, active: false, name: "Wycofany produkt" });
  const { alerts, checks } = checkOutfits(
    [outfit({ productIds: [active.id, inactive.id, "99999999-9999-4999-8999-999999999999"] })],
    [active, inactive]
  );
  assert.ok(alerts.some((x) => x.kind === "inactive-product" && x.severity === "critical"));
  assert.ok(alerts.some((x) => x.kind === "missing-product" && x.severity === "critical"));
  assert.equal(checks[0].publishable, false);
});

test("product audit counts issues and skips extra checks for inactive", () => {
  const good = product();
  const noImage = product({ image: null });
  const noPrice = product({ price: 0 });
  const noLink = product({ affiliateUrl: null });
  const noCategory = product({ category: "" });
  const inactive = product({ active: false, image: null, price: 0 });
  const expensive = product({ price: 5000 });
  const audit = auditProducts([good, noImage, noPrice, noLink, noCategory, inactive, expensive]);
  assert.equal(audit.counts["no-image"], 1);
  assert.equal(audit.counts["no-price"], 1);
  assert.equal(audit.counts["no-link"], 1);
  assert.equal(audit.counts["no-category"], 1);
  assert.equal(audit.counts.inactive, 1);
  assert.equal(audit.counts["suspicious-price"], 1);
  assert.equal(audit.productsWithIssues, 6);
});

test("publication queue plans one ready draft per day and flags blocked", () => {
  const a = product({ price: 30 });
  const b = product({ price: 40 });
  const c = product({ price: 90 });
  const ready1 = outfit({ productIds: [a.id, b.id], published: false, updatedAt: "2026-12-21T10:00:00Z" });
  const ready2 = outfit({ productIds: [a.id, b.id], published: false, updatedAt: "2026-12-22T10:00:00Z" });
  const blocked = outfit({ productIds: [c.id, b.id], published: false, maxBudget: 100, updatedAt: "2026-12-20T10:00:00Z" });
  const published = outfit({ productIds: [a.id, b.id], published: true });
  const queue = buildPublicationQueue(
    [ready2, blocked, published, ready1],
    [a, b, c],
    new Date("2026-12-23T12:00:00Z")
  );
  assert.equal(queue.length, 3);
  const ready = queue.filter((item) => item.ready);
  assert.equal(ready.length, 2);
  assert.equal(ready[0].suggestedDate, "2026-12-23");
  assert.equal(ready[1].suggestedDate, "2026-12-24");
  const blockedItem = queue.find((item) => !item.ready);
  assert.ok(blockedItem);
  assert.equal(blockedItem.suggestedDate, null);
  assert.ok(blockedItem.blockers.length > 0);
});

test("daily report recommends fixing critical alerts first", () => {
  const a = product({ price: 80 });
  const b = product({ price: 40 });
  const report = buildDailyReport({
    outfits: [outfit({ productIds: [a.id, b.id], maxBudget: 100, published: true })],
    products: [a, b],
    now: new Date("2026-12-23T12:00:00Z"),
  });
  assert.equal(report.criticalAlerts, 1);
  assert.equal(report.publishedOutfits, 1);
  assert.match(report.recommendedAction, /krytycznych/);
});

test("social post contains items, total, link, hashtags and disclosure", () => {
  const a = product({ name: "Czarna bluza", price: 54.99 });
  const b = product({ name: "Jeansy", price: 64.99 });
  const post = buildSocialPost(
    outfit({ productIds: [a.id, b.id], maxBudget: 150, slug: "weekend-casual-150" }),
    [a, b],
    "https://trendzamniej.pl/"
  );
  assert.match(post, /Czarna bluza/);
  assert.match(post, /119,98 zł/);
  assert.match(post, /https:\/\/trendzamniej\.pl\/stylizacje\/weekend-casual-150/);
  assert.match(post, /#trendzamniej/);
  assert.match(post, /Reklama · link afiliacyjny/);
});

test("promotions staleness flags reviews older than 30 days", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  assert.equal(promotionsStaleness("2026-12-20T00:00:00Z", now).stale, false);
  const old = promotionsStaleness("2026-10-25T00:00:00+02:00", now);
  assert.equal(old.stale, true);
  assert.ok(old.days > 30);
});

test("admin page is owner-gated and linked from navigation", () => {
  const page = load("../app/admin/centrum-automatyzacji/page.tsx");
  assert.match(page, /admin\.role !== "owner"/);
  assert.match(page, /AdminAutomationCenter/);
  const sidebar = load("../components/admin/AdminDesktopSidebar.tsx");
  const shell = load("../components/admin/AdminAppShell.tsx");
  const dashboard = load("../app/admin/page.tsx");
  const mobile = load("../components/admin/AdminMobileDashboard.tsx");
  for (const source of [sidebar, shell, dashboard, mobile]) {
    assert.match(source, /\/admin\/centrum-automatyzacji/);
  }
  const api = load("../app/api/admin/outfits/route.ts");
  assert.match(api, /togglePublished/);
});
