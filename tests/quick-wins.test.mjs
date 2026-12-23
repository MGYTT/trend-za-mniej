import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  buildCardGoHref,
  canShowAffiliateCta,
  filterSitemapCategories,
  hasOutfitFilterParams,
  isThinCategory,
  resolveClickSource,
  stripSiteNameSuffix,
  THIN_CATEGORY_MIN_PRODUCTS,
} from "../lib/quick-wins.ts";

const load = (file) => readFileSync(new URL(file, import.meta.url), "utf8");

test("CTA href carries whitelisted card source and outfit verification params", () => {
  assert.equal(buildCardGoHref("p1", "card-home"), "/go/p1?source=card-home");
  assert.equal(
    buildCardGoHref("p 1", "outfit-card", "zestaw-100"),
    "/go/p%201?source=outfit-card&origin=outfit&look=zestaw-100",
  );
});

test("CTA only for active products with affiliate link", () => {
  assert.equal(canShowAffiliateCta({ active: true, affiliateUrl: "https://x" }), true);
  assert.equal(canShowAffiliateCta({ active: false, affiliateUrl: "https://x" }), false);
  assert.equal(canShowAffiliateCta({ active: true, affiliateUrl: "  " }), false);
  assert.equal(canShowAffiliateCta({ active: true, affiliateUrl: null }), false);
});

test("click source: card whitelist, outfit fallback, junk rejected", () => {
  assert.equal(resolveClickSource({ sourceParam: "card-okazje" }), "card-okazje");
  assert.equal(
    resolveClickSource({ sourceParam: "outfit-card", verifiedLook: "zestaw" }),
    "outfit-card",
  );
  assert.equal(resolveClickSource({ verifiedLook: "zestaw" }), "outfit");
  assert.equal(resolveClickSource({ sourceParam: "evil" }), "product");
  assert.equal(resolveClickSource({}), "product");
});

test("thin categories below threshold are excluded from sitemap entries", () => {
  assert.equal(THIN_CATEGORY_MIN_PRODUCTS, 3);
  assert.equal(isThinCategory(2), true);
  assert.equal(isThinCategory(3), false);
  const kept = filterSitemapCategories([
    { category: "Sukienki", activeProductCount: 12 },
    { category: "Etui", activeProductCount: 1 },
    { category: "Buty", activeProductCount: 3 },
  ]);
  assert.deepEqual(kept.map((entry) => entry.category), ["Sukienki", "Buty"]);
});

test("site name suffix stripped from page titles, sentence titles untouched", () => {
  assert.equal(
    stripSiteNameSuffix("Kody rabatowe i promocje sklepów | Trend za Mniej"),
    "Kody rabatowe i promocje sklepów",
  );
  assert.equal(stripSiteNameSuffix("Kontakt – Trend za Mniej"), "Kontakt");
  assert.equal(
    stripSiteNameSuffix("O nas – poznaj Trend za Mniej"),
    "O nas – poznaj Trend za Mniej",
  );
});

test("outfit filter params mark non-canonical view", () => {
  assert.equal(hasOutfitFilterParams({ budzet: "100" }), true);
  assert.equal(hasOutfitFilterParams({ okazja: ["Do pracy"] }), true);
  assert.equal(hasOutfitFilterParams({}), false);
  assert.equal(hasOutfitFilterParams({ budzet: " " }), false);
});

test("wiring: redirect 308, BingSiteAuth in public, CTA rel, sitemap cleanup", () => {
  const config = load("../next.config.ts");
  assert.match(config, /source: "\/kategorie\/:slug"/);
  assert.match(config, /destination: "\/kategoria\/:slug"/);
  assert.match(config, /permanent: true/);

  assert.equal(existsSync(new URL("../public/BingSiteAuth.xml", import.meta.url)), true);
  assert.equal(existsSync(new URL("../BingSiteAuth.xml", import.meta.url)), false);

  const cta = load("../components/AffiliateCta.tsx");
  assert.match(cta, /rel="sponsored nofollow noopener noreferrer"/);
  assert.match(cta, /Zobacz w SHEIN/);
  assert.match(cta, /min-h-11/);

  const card = load("../components/ProductCard.tsx");
  assert.match(card, /AffiliateCta/);
  // CTA poza linkiem do detali: footer po zamknięciu głównego Link.
  assert.ok(card.indexOf("</Link>") < card.indexOf("<AffiliateCta"));

  const sitemap = load("../app/sitemap.ts");
  assert.doesNotMatch(sitemap, /SHEIN_PROMOTIONS_UPDATED_AT/);
  assert.match(sitemap, /filterSitemapCategories/);
  assert.doesNotMatch(sitemap, /\/kategorie\/\$\{/);

  const go = load("../app/go/[id]/route.ts");
  assert.match(go, /resolveClickSource/);
});
