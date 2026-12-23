import {
  buildCardGoHref,
  canShowAffiliateCta,
  type AffiliateCardSource,
} from "@/lib/quick-wins";

type AffiliateCtaProduct = {
  id: string;
  name?: string | null;
  shortName?: string | null;
  active?: boolean | null;
  affiliateUrl?: string | null;
  hasAffiliateUrl?: boolean;
};

/**
 * Przycisk „Zobacz w SHEIN” na karcie listy. Link afiliacyjny przez /go
 * z parametrem źródła; oznaczony rel sponsored nofollow, nowa karta.
 * Renderować POZA linkiem do detali (bez zagnieżdżonych linków).
 */
export default function AffiliateCta({
  product,
  source,
  lookSlug,
  className = "",
}: {
  product: AffiliateCtaProduct;
  source: AffiliateCardSource;
  lookSlug?: string | null;
  className?: string;
}) {
  if (!canShowAffiliateCta({ active: product.active, affiliateUrl: product.affiliateUrl ?? (product.hasAffiliateUrl ? "1" : null) })) return null;
  const name = product.shortName?.trim() || product.name?.trim() || "produkt";
  return (
    <a
      href={buildCardGoHref(product.id, source, lookSlug)}
      target="_blank"
      rel="sponsored nofollow noopener noreferrer"
      aria-label={`Zobacz w SHEIN (link afiliacyjny): ${name}`}
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-stone-950 px-3 text-xs font-extrabold text-white transition hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 sm:text-sm ${className}`}
    >
      Zobacz w SHEIN
      <span aria-hidden="true">↗</span>
    </a>
  );
}

/**
 * Lista elementów stylizacji z bezpośrednimi linkami afiliacyjnymi.
 * Każdy element to osobny produkt w SHEIN, więc CTA jest per element,
 * a nie jeden mylący przycisk dla całego zestawu.
 */
export function OutfitSheinLinks({
  lookSlug,
  products,
}: {
  lookSlug: string;
  products: readonly AffiliateCtaProduct[];
}) {
  const visible = products.filter((product) =>
    canShowAffiliateCta({ active: product.active, affiliateUrl: product.affiliateUrl ?? (product.hasAffiliateUrl ? "1" : null) }),
  );
  if (!visible.length) return null;
  return (
    <div className="mt-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500">
        Elementy w SHEIN · linki afiliacyjne
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {visible.map((product) => {
          const name =
            product.shortName?.trim() || product.name?.trim() || "Element";
          return (
            <li key={product.id}>
              <a
                href={buildCardGoHref(product.id, "outfit-card", lookSlug)}
                target="_blank"
                rel="sponsored nofollow noopener noreferrer"
                aria-label={`Zobacz w SHEIN (link afiliacyjny): ${name}`}
                className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-full border border-stone-300 bg-white px-3 text-xs font-bold text-stone-800 transition hover:border-rose-400 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
              >
                <span className="truncate">{name}</span>
                <span aria-hidden="true">↗</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
