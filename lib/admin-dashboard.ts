/**
 * Dashboard właściciela /admin — czysta, testowalna agregacja.
 *
 * Źródła: affiliate_clicks (product_id, source, outfit_slug, created_at —
 * zapisywane przez /go/[id]), katalog produktów i editorial_outfits.
 * Kliknięcie to nie zakup: dashboard pokazuje zainteresowanie, nie przychód.
 */
import {
  auditProducts,
  buildDailyReport,
  buildPublicationQueue,
  checkOutfits,
  type AutomationOutfit,
  type AutomationProduct,
  type DailyReport,
} from "./automation-center.ts";

export type DashboardClick = {
  productId: string | null;
  source: string | null;
  outfitSlug: string | null;
  createdAt: string;
};

export type TopClickedProduct = {
  productId: string;
  name: string;
  slug: string;
  image: string | null;
  price: number;
  active: boolean;
  clicks30d: number;
  clicks7d: number;
};

export type TopClickedOutfit = {
  slug: string;
  title: string;
  published: boolean;
  clicks30d: number;
};

export type AdminDashboard = {
  clicksToday: number;
  clicks7d: number;
  clicks30d: number;
  /** Kliknięcia z ostatnich 7 dni vs poprzednie 7 dni (punkty procentowe zmiany). */
  clicksTrendPercent: number | null;
  outfitClicks30d: number;
  productClicks30d: number;
  topProducts: TopClickedProduct[];
  topOutfits: TopClickedOutfit[];
  publishedOutfits: number;
  draftOutfits: number;
  readyDrafts: number;
  criticalAlerts: number;
  warningAlerts: number;
  productIssues: number;
  productsWithIssues: number;
  activeProducts: number;
  totalProducts: number;
  report: DailyReport;
  recentOutfits: AutomationOutfit[];
  todoCount: number;
};

const DAY = 86_400_000;

export function buildAdminDashboard(input: {
  clicks: readonly DashboardClick[];
  products: readonly AutomationProduct[];
  outfits: readonly AutomationOutfit[];
  now?: Date;
  topLimit?: number;
}): AdminDashboard {
  const now = input.now ?? new Date();
  const topLimit = input.topLimit ?? 5;
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  let clicksToday = 0;
  let clicks7d = 0;
  let clicksPrev7d = 0;
  let clicks30d = 0;
  let outfitClicks30d = 0;
  let productClicks30d = 0;
  const byProduct = new Map<string, { d30: number; d7: number }>();
  const byOutfit = new Map<string, number>();

  for (const click of input.clicks) {
    const at = new Date(click.createdAt).getTime();
    if (!Number.isFinite(at) || at > now.getTime()) continue;
    const age = now.getTime() - at;
    if (at >= startOfToday.getTime()) clicksToday += 1;
    if (age <= 7 * DAY) clicks7d += 1;
    else if (age <= 14 * DAY) clicksPrev7d += 1;
    if (age > 30 * DAY) continue;
    clicks30d += 1;
    if (click.outfitSlug) {
      outfitClicks30d += 1;
      byOutfit.set(click.outfitSlug, (byOutfit.get(click.outfitSlug) ?? 0) + 1);
    } else {
      productClicks30d += 1;
    }
    if (click.productId) {
      const entry = byProduct.get(click.productId) ?? { d30: 0, d7: 0 };
      entry.d30 += 1;
      if (age <= 7 * DAY) entry.d7 += 1;
      byProduct.set(click.productId, entry);
    }
  }

  const productsById = new Map(input.products.map((p) => [p.id, p]));
  const topProducts = [...byProduct.entries()]
    .map(([productId, counts]) => {
      const product = productsById.get(productId);
      return product
        ? {
            productId,
            name: product.name,
            slug: product.slug,
            image: product.image,
            price: product.price,
            active: product.active,
            clicks30d: counts.d30,
            clicks7d: counts.d7,
          }
        : null;
    })
    .filter((item): item is TopClickedProduct => item !== null)
    .sort((a, b) => b.clicks30d - a.clicks30d || b.clicks7d - a.clicks7d)
    .slice(0, topLimit);

  const outfitsBySlug = new Map(input.outfits.map((o) => [o.slug, o]));
  const topOutfits = [...byOutfit.entries()]
    .map(([slug, clicks30]) => {
      const outfit = outfitsBySlug.get(slug);
      return {
        slug,
        title: outfit?.title ?? slug,
        published: outfit?.published ?? false,
        clicks30d: clicks30,
      };
    })
    .sort((a, b) => b.clicks30d - a.clicks30d)
    .slice(0, topLimit);

  const report = buildDailyReport({ outfits: input.outfits, products: input.products, now });
  const { alerts } = checkOutfits(input.outfits, input.products);
  const queue = buildPublicationQueue(input.outfits, input.products, now);
  const audit = auditProducts(input.products);
  const criticalAlerts = alerts.filter((a) => a.severity === "critical").length;
  const warningAlerts = alerts.filter((a) => a.severity === "warning").length;
  const readyDrafts = queue.filter((item) => item.ready).length;

  const recentOutfits = [...input.outfits]
    .sort((a, b) =>
      (b.updatedAt ?? b.createdAt ?? "").localeCompare(a.updatedAt ?? a.createdAt ?? "")
    )
    .slice(0, 5);

  return {
    clicksToday,
    clicks7d,
    clicks30d,
    clicksTrendPercent:
      clicksPrev7d > 0
        ? Math.round(((clicks7d - clicksPrev7d) / clicksPrev7d) * 100)
        : null,
    outfitClicks30d,
    productClicks30d,
    topProducts,
    topOutfits,
    publishedOutfits: report.publishedOutfits,
    draftOutfits: report.draftOutfits,
    readyDrafts,
    criticalAlerts,
    warningAlerts,
    productIssues: audit.issues.length,
    productsWithIssues: audit.productsWithIssues,
    activeProducts: input.products.filter((p) => p.active).length,
    totalProducts: input.products.length,
    report,
    recentOutfits,
    todoCount: criticalAlerts + readyDrafts + audit.productsWithIssues,
  };
}
