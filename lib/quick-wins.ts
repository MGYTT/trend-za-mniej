/**
 * Paczka 1 quick wins: czysta logika CTA afiliacyjnego na kartach,
 * źródła kliknięć /go, cienkich kategorii i tytułów stron.
 * Bez zależności od Supabase — testowalna w Node.
 */

/** Źródła kliknięć z kart list (zapisywane w affiliate_clicks.source). */
export const AFFILIATE_CARD_SOURCES = [
  "card",
  "card-home",
  "card-category",
  "card-okazje",
  "card-tiktok",
  "card-product",
  "outfit-card",
] as const;

export type AffiliateCardSource = (typeof AFFILIATE_CARD_SOURCES)[number];

export function isAffiliateCardSource(
  value: string | null | undefined,
): value is AffiliateCardSource {
  return (
    typeof value === "string" &&
    (AFFILIATE_CARD_SOURCES as readonly string[]).includes(value)
  );
}

type CtaProduct = {
  active?: boolean | null;
  affiliateUrl?: string | null;
};

/** CTA pokazujemy tylko dla aktywnych produktów z linkiem afiliacyjnym. */
export function canShowAffiliateCta(product: CtaProduct): boolean {
  return product.active !== false && Boolean(product.affiliateUrl?.trim());
}

/**
 * Adres /go dla CTA na karcie. Dla kart stylizacji dokładamy origin=outfit
 * i slug zestawu, żeby /go mógł zweryfikować outfit_slug (dashboard /admin).
 */
export function buildCardGoHref(
  productId: string,
  source: AffiliateCardSource,
  lookSlug?: string | null,
): string {
  const params = new URLSearchParams({ source });
  if (lookSlug) {
    params.set("origin", "outfit");
    params.set("look", lookSlug);
  }
  return `/go/${encodeURIComponent(productId)}?${params.toString()}`;
}

/**
 * Źródło zapisywane w affiliate_clicks.source.
 * Zweryfikowana stylizacja wygrywa (zgodność z dotychczasowym "outfit"),
 * potem whitelista źródeł kart, inaczej dotychczasowe "product".
 */
export function resolveClickSource(input: {
  sourceParam?: string | null;
  verifiedLook?: string | null;
}): string {
  if (input.verifiedLook) {
    return isAffiliateCardSource(input.sourceParam)
      ? input.sourceParam
      : "outfit";
  }
  return isAffiliateCardSource(input.sourceParam)
    ? input.sourceParam
    : "product";
}

/**
 * Minimalna liczba aktywnych produktów, by kategoria trafiała do sitemapy.
 * Poniżej progu strona kategorii jest cienka (thin content) — zostaje
 * dostępna dla użytkowników, ale nie zgłaszamy jej wyszukiwarce.
 */
export const THIN_CATEGORY_MIN_PRODUCTS = 3;

export function isThinCategory(activeProductCount: number): boolean {
  return (
    !Number.isFinite(activeProductCount) ||
    activeProductCount < THIN_CATEGORY_MIN_PRODUCTS
  );
}

export type SitemapCategoryEntry = {
  category: string;
  activeProductCount: number;
  lastModified?: Date;
};

/** Kategorie do sitemapy: tylko te z co najmniej progiem produktów. */
export function filterSitemapCategories<T extends SitemapCategoryEntry>(
  entries: readonly T[],
): T[] {
  return entries.filter((entry) => !isThinCategory(entry.activeProductCount));
}

const SITE_NAME_SUFFIX = /\s*[|–—-]\s*Trend za Mniej\s*$/i;

/**
 * Usuwa sufiks nazwy serwisu z tytułu strony — layout dokleja go template'em
 * "%s | Trend za Mniej", więc tytuł z sufiksem dawał podwójną nazwę.
 * Nie rusza tytułów, w których nazwa jest częścią zdania (np. "O nas – poznaj
 * Trend za Mniej" nie kończy się separatorem przed nazwą w formie sufiksu…
 * uwaga: taki tytuł też zostanie przycięty do "O nas – poznaj", dlatego
 * stosować tylko tam, gdzie sufiks jest doklejony mechanicznie).
 */
export function stripSiteNameSuffix(title: string): string {
  return title.replace(SITE_NAME_SUFFIX, "").trim();
}

/** Czy parametry filtrów stylizacji oznaczają widok niekanoniczny (noindex). */
export function hasOutfitFilterParams(params: {
  budzet?: string | string[];
  okazja?: string | string[];
}): boolean {
  const present = (value: string | string[] | undefined) =>
    Array.isArray(value)
      ? value.some((item) => item.trim() !== "")
      : Boolean(value?.trim());
  return present(params.budzet) || present(params.okazja);
}
