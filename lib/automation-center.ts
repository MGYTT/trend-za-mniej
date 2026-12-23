/**
 * Centrum automatyzacji panelu admina — czysta, testowalna logika.
 *
 * System sam wykrywa problemy (ceny stylizacji względem limitów, nieaktywne
 * lub usunięte produkty, braki w katalogu, szkice gotowe do publikacji),
 * ale niczego nie zmienia bez kliknięcia właściciela. Ceny pochodzą
 * z katalogu Trend za Mniej, nie ze sklepu w czasie rzeczywistym.
 */

export type AutomationProduct = {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  price: number;
  image: string | null;
  affiliateUrl: string | null;
  active: boolean;
  featured?: boolean;
};

export type AutomationOutfit = {
  id: string;
  slug: string;
  title: string;
  occasion: string;
  style: string;
  intro?: string;
  productIds: string[];
  maxBudget: number;
  published: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type AlertSeverity = "critical" | "warning" | "info";

export type OutfitAlertKind =
  | "over-budget"
  | "low-margin"
  | "inactive-product"
  | "missing-product"
  | "missing-data";

export type OutfitAlert = {
  outfitId: string;
  outfitSlug: string;
  outfitTitle: string;
  published: boolean;
  severity: AlertSeverity;
  kind: OutfitAlertKind;
  message: string;
  /** Suma cen produktów znalezionych w katalogu (zł). */
  total: number;
  maxBudget: number;
  /** maxBudget - total; ujemny przy przekroczeniu limitu. */
  margin: number;
  suggestedAction: "hide" | "edit" | "generator" | "none";
};

export type OutfitCheck = {
  outfit: AutomationOutfit;
  total: number;
  margin: number;
  /** Czy stylizacja może być (dalej) opublikowana bez zmian. */
  publishable: boolean;
  alerts: OutfitAlert[];
};

const cents = (value: number) => Math.round(value * 100);
const money = (value: number) =>
  value.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " zł";

/** Minimalny bezpieczny zapas do limitu: min. 3 zł i 3% limitu (jak w generatorze). */
export function safetyMarginFor(maxBudget: number): number {
  return Math.max(3, Math.round(maxBudget * 3) / 100);
}

const SEVERITY_RANK: Record<AlertSeverity, number> = { critical: 0, warning: 1, info: 2 };

export function checkOutfit(
  outfit: AutomationOutfit,
  productsById: ReadonlyMap<string, AutomationProduct>
): OutfitCheck {
  const alerts: OutfitAlert[] = [];
  const base = {
    outfitId: outfit.id,
    outfitSlug: outfit.slug,
    outfitTitle: outfit.title,
    published: outfit.published,
    maxBudget: outfit.maxBudget,
  };
  let totalCents = 0;
  let blocking = false;

  for (const productId of outfit.productIds) {
    const product = productsById.get(productId);
    if (!product) {
      blocking = true;
      alerts.push({
        ...base,
        severity: outfit.published ? "critical" : "warning",
        kind: "missing-product",
        message: "Produkt z tej stylizacji nie istnieje już w katalogu — zestaw jest niekompletny.",
        total: 0,
        margin: outfit.maxBudget,
        suggestedAction: outfit.published ? "hide" : "edit",
      });
      continue;
    }
    if (Number.isFinite(product.price) && product.price > 0) totalCents += cents(product.price);
    if (!product.active) {
      blocking = true;
      alerts.push({
        ...base,
        severity: outfit.published ? "critical" : "warning",
        kind: "inactive-product",
        message: `Produkt „${product.name}” jest nieaktywny — stylizacja nie pokazuje się publicznie.`,
        total: 0,
        margin: outfit.maxBudget,
        suggestedAction: outfit.published ? "hide" : "edit",
      });
    }
    const missing: string[] = [];
    if (!Number.isFinite(product.price) || product.price <= 0) missing.push("ceny");
    if (!product.image) missing.push("zdjęcia");
    if (!product.affiliateUrl) missing.push("linku afiliacyjnego");
    if (missing.length > 0) {
      if (missing.includes("ceny")) blocking = true;
      alerts.push({
        ...base,
        severity: "warning",
        kind: "missing-data",
        message: `Produkt „${product.name}” nie ma ${missing.join(", ")}.`,
        total: 0,
        margin: outfit.maxBudget,
        suggestedAction: "edit",
      });
    }
  }

  const total = totalCents / 100;
  const margin = Math.round((outfit.maxBudget - total) * 100) / 100;

  if (Number.isFinite(outfit.maxBudget) && outfit.maxBudget > 0) {
    if (margin < 0) {
      blocking = true;
      alerts.push({
        ...base,
        severity: outfit.published ? "critical" : "warning",
        kind: "over-budget",
        message:
          `Suma ${money(total)} przekracza limit ${money(outfit.maxBudget)} o ${money(-margin)}.` +
          (outfit.published
            ? " Opublikowana stylizacja jest przez to ukryta na stronie publicznej."
            : " Szkic nie przejdzie publikacji bez zmiany składu."),
        total,
        margin,
        suggestedAction: outfit.published ? "hide" : "generator",
      });
    } else if (margin < safetyMarginFor(outfit.maxBudget)) {
      alerts.push({
        ...base,
        severity: "warning",
        kind: "low-margin",
        message: `Zapas do limitu to tylko ${money(margin)} (suma ${money(total)} / limit ${money(outfit.maxBudget)}). Mała zmiana ceny u sprzedawcy przekroczy deklarowany budżet.`,
        total,
        margin,
        suggestedAction: "edit",
      });
    }
  }

  for (const alert of alerts) {
    if (alert.total === 0) {
      alert.total = total;
      alert.margin = margin;
    }
  }
  alerts.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  return { outfit, total, margin, publishable: !blocking, alerts };
}

export function checkOutfits(
  outfits: readonly AutomationOutfit[],
  products: readonly AutomationProduct[]
): { checks: OutfitCheck[]; alerts: OutfitAlert[] } {
  const byId = new Map(products.map((p) => [p.id, p]));
  const checks = outfits.map((outfit) => checkOutfit(outfit, byId));
  const alerts = checks
    .flatMap((check) => check.alerts)
    .sort(
      (a, b) =>
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        Number(b.published) - Number(a.published) ||
        a.outfitTitle.localeCompare(b.outfitTitle, "pl")
    );
  return { checks, alerts };
}

/* ------------------------------------------------------------------ */
/* Audyt produktów                                                     */
/* ------------------------------------------------------------------ */

export type ProductIssueKind =
  | "no-image"
  | "no-price"
  | "no-link"
  | "no-category"
  | "inactive"
  | "suspicious-price";

export type ProductIssue = {
  productId: string;
  productSlug: string;
  productName: string;
  active: boolean;
  kind: ProductIssueKind;
  message: string;
};

export const PRODUCT_ISSUE_LABELS: Record<ProductIssueKind, string> = {
  "no-image": "Brak zdjęcia",
  "no-price": "Brak ceny",
  "no-link": "Brak linku afiliacyjnego",
  "no-category": "Brak kategorii",
  inactive: "Nieaktywny",
  "suspicious-price": "Podejrzana cena",
};

export function auditProducts(products: readonly AutomationProduct[]): {
  issues: ProductIssue[];
  counts: Record<ProductIssueKind, number>;
  productsWithIssues: number;
} {
  const issues: ProductIssue[] = [];
  const counts: Record<ProductIssueKind, number> = {
    "no-image": 0,
    "no-price": 0,
    "no-link": 0,
    "no-category": 0,
    inactive: 0,
    "suspicious-price": 0,
  };
  const add = (product: AutomationProduct, kind: ProductIssueKind, message: string) => {
    counts[kind] += 1;
    issues.push({
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      active: product.active,
      kind,
      message,
    });
  };

  for (const product of products) {
    if (!product.active) {
      add(product, "inactive", "Produkt jest nieaktywny i nie pokazuje się na stronie.");
      continue; // dla nieaktywnych nie raportujemy pozostałych braków
    }
    if (!product.image) add(product, "no-image", "Aktywny produkt bez zdjęcia.");
    if (!Number.isFinite(product.price) || product.price <= 0)
      add(product, "no-price", "Aktywny produkt bez poprawnej ceny.");
    else if (product.price > 1000)
      add(product, "suspicious-price", `Cena ${money(product.price)} wygląda na błędną dla tego katalogu.`);
    if (!product.affiliateUrl) add(product, "no-link", "Aktywny produkt bez linku afiliacyjnego.");
    if (!product.category?.trim()) add(product, "no-category", "Aktywny produkt bez kategorii — generator go pominie.");
  }

  return {
    issues,
    counts,
    productsWithIssues: new Set(issues.map((i) => i.productId)).size,
  };
}

/** Czy katalog promocji/kampanii jest przeterminowany (brak przeglądu > 30 dni). */
export function promotionsStaleness(
  updatedAtIso: string,
  now: Date = new Date()
): { days: number; stale: boolean } {
  const updated = new Date(updatedAtIso).getTime();
  if (!Number.isFinite(updated)) return { days: Number.POSITIVE_INFINITY, stale: true };
  const days = Math.floor((now.getTime() - updated) / 86_400_000);
  return { days, stale: days > 30 };
}

/* ------------------------------------------------------------------ */
/* Kolejka publikacji                                                  */
/* ------------------------------------------------------------------ */

export type QueueItem = {
  outfit: AutomationOutfit;
  total: number;
  margin: number;
  ready: boolean;
  /** Proponowana data publikacji (1 dziennie), tylko dla gotowych szkiców. */
  suggestedDate: string | null;
  blockers: string[];
};

export function buildPublicationQueue(
  outfits: readonly AutomationOutfit[],
  products: readonly AutomationProduct[],
  now: Date = new Date()
): QueueItem[] {
  const { checks } = checkOutfits(
    outfits.filter((o) => !o.published),
    products
  );
  const sorted = [...checks].sort((a, b) =>
    (a.outfit.updatedAt ?? a.outfit.createdAt ?? "").localeCompare(
      b.outfit.updatedAt ?? b.outfit.createdAt ?? ""
    )
  );
  let readyIndex = 0;
  return sorted.map((check) => {
    const ready = check.publishable;
    let suggestedDate: string | null = null;
    if (ready) {
      const date = new Date(now);
      date.setDate(date.getDate() + readyIndex);
      readyIndex += 1;
      suggestedDate = date.toISOString().slice(0, 10);
    }
    return {
      outfit: check.outfit,
      total: check.total,
      margin: check.margin,
      ready,
      suggestedDate,
      blockers: check.alerts
        .filter((a) => a.severity !== "info")
        .map((a) => a.message),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Raport dzienny                                                      */
/* ------------------------------------------------------------------ */

export type DailyReport = {
  publishedOutfits: number;
  draftOutfits: number;
  readyDrafts: number;
  criticalAlerts: number;
  warningAlerts: number;
  productIssues: number;
  productsWithIssues: number;
  recommendedAction: string;
  recommendedHref: string;
};

export function buildDailyReport(input: {
  outfits: readonly AutomationOutfit[];
  products: readonly AutomationProduct[];
  now?: Date;
}): DailyReport {
  const { alerts } = checkOutfits(input.outfits, input.products);
  const queue = buildPublicationQueue(input.outfits, input.products, input.now);
  const audit = auditProducts(input.products);
  const criticalAlerts = alerts.filter((a) => a.severity === "critical").length;
  const warningAlerts = alerts.filter((a) => a.severity === "warning").length;
  const readyDrafts = queue.filter((item) => item.ready).length;

  let recommendedAction: string;
  let recommendedHref = "/admin/centrum-automatyzacji";
  if (criticalAlerts > 0) {
    recommendedAction = `Najpierw napraw ${criticalAlerts} krytycznych alertów — opublikowane stylizacje mogą być ukryte na stronie.`;
  } else if (readyDrafts > 0) {
    recommendedAction = `Opublikuj dzisiejszy szkic z kolejki (${readyDrafts} gotowych do publikacji).`;
  } else if (warningAlerts > 0) {
    recommendedAction = `Przejrzyj ${warningAlerts} ostrzeżeń cenowych, zanim ceny u sprzedawcy przekroczą limity.`;
  } else if (audit.productsWithIssues > 0) {
    recommendedAction = `Uzupełnij dane ${audit.productsWithIssues} produktów z audytu katalogu.`;
  } else {
    recommendedAction = "Wszystko czyste. Wygeneruj nowe propozycje stylizacji.";
    recommendedHref = "/admin/generator-stylizacji";
  }

  return {
    publishedOutfits: input.outfits.filter((o) => o.published).length,
    draftOutfits: input.outfits.filter((o) => !o.published).length,
    readyDrafts,
    criticalAlerts,
    warningAlerts,
    productIssues: audit.issues.length,
    productsWithIssues: audit.productsWithIssues,
    recommendedAction,
    recommendedHref,
  };
}

/* ------------------------------------------------------------------ */
/* Treści social                                                       */
/* ------------------------------------------------------------------ */

const hashtag = (value: string) =>
  "#" +
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]+/g, "");

export function buildSocialPost(
  outfit: AutomationOutfit,
  products: readonly AutomationProduct[],
  siteUrl: string
): string {
  const byId = new Map(products.map((p) => [p.id, p]));
  const items = outfit.productIds
    .map((id) => byId.get(id))
    .filter((p): p is AutomationProduct => Boolean(p));
  const total = items.reduce(
    (sum, p) => sum + (Number.isFinite(p.price) && p.price > 0 ? p.price : 0),
    0
  );
  const base = siteUrl.replace(/\/+$/, "");
  const lines = [
    `${outfit.title} ✨`,
    "",
    outfit.intro?.trim() ||
      `Gotowa stylizacja ${outfit.occasion.toLowerCase()} w stylu ${outfit.style.toLowerCase()} — cały zestaw do ${money(outfit.maxBudget)}.`,
    "",
    ...items.map((p) => `• ${p.name} — ${money(p.price)}`),
    "",
    `Razem: ${money(total)} (limit ${money(outfit.maxBudget)})`,
    `Zobacz zestaw: ${base}/stylizacje/${outfit.slug}`,
    "",
    [
      hashtag("stylizacja"),
      hashtag(outfit.style),
      hashtag(outfit.occasion),
      hashtag("moda"),
      hashtag("taniezakupy"),
      hashtag("trendzamniej"),
    ]
      .filter((tag) => tag.length > 1)
      .join(" "),
    "",
    "Reklama · link afiliacyjny. Ceny z katalogu w dniu publikacji posta, bez kosztów dostawy.",
  ];
  return lines.join("\n");
}
