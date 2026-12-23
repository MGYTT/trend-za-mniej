
import Link from "next/link";

import ProductPhoto from "@/components/ProductPhoto";

import AffiliateCta from "@/components/AffiliateCta";

import {
  formatPrice,
  type Product,
} from "@/lib/products";

import type { AffiliateCardSource } from "@/lib/quick-wins";

type ProductCardProps = {
  product: Product;
  compactOnMobile?: boolean;
  /** Źródło kliknięcia CTA na karcie (affiliate_clicks.source). */
  ctaSource?: AffiliateCardSource;
};

export default function ProductCard({
  product,
  compactOnMobile = false,
  ctaSource = "card",
}: ProductCardProps) {
  const name =
    product.shortName?.trim() ||
    product.name?.trim() ||
    "Produkt";

  const category =
    product.category?.trim() ||
    "Znalezisko";

  const soldText = product.sold?.trim();

  return (
    <article
      className={`group flex h-full min-w-0 flex-col overflow-hidden border border-stone-200 bg-white shadow-[0_4px_18px_rgba(28,25,23,0.05)] transition hover:-translate-y-0.5 hover:border-rose-200 hover:shadow-md focus-within:ring-2 focus-within:ring-rose-200 motion-reduce:transform-none ${
        compactOnMobile
          ? "rounded-[16px] sm:rounded-[24px]"
          : "rounded-[24px]"
      }`}
    >
      <Link
        href={`/produkt/${product.slug}`}
        aria-label={`Zobacz szczegóły produktu: ${name}`}
        className="flex w-full min-w-0 flex-1 flex-col focus-visible:outline-none"
      >
        {/* ZOPTYMALIZOWANE ZDJĘCIE */}

        <div
          className={`relative w-full overflow-hidden bg-[#F6F4F2] ${
            compactOnMobile
              ? "aspect-square md:aspect-[4/5]"
              : "aspect-[4/5]"
          }`}
        >
          <ProductPhoto
            src={product.image}
            alt={product.name || name}
            sizes={
              compactOnMobile
                ? "(max-width: 767px) 47vw, (max-width: 1279px) 31vw, 24vw"
                : "(max-width: 419px) 94vw, (max-width: 767px) 48vw, (max-width: 1279px) 31vw, 24vw"
            }
            className="transition-transform duration-500 motion-safe:group-hover:scale-[1.035]"
          />

          {/* OZNACZENIA */}

          {product.featured && (
            <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-1 text-[10px] font-extrabold text-rose-700 shadow-sm sm:left-3 sm:top-3 sm:px-3 sm:py-1.5 sm:text-xs">
              Wybrane
            </span>
          )}
        </div>

        {/* TREŚĆ */}

        <div
          className={`flex min-w-0 flex-1 flex-col ${
            compactOnMobile
              ? "p-2.5 sm:p-4"
              : "p-3.5 sm:p-4"
          }`}
        >
          <p className="truncate text-[10px] font-extrabold uppercase tracking-[0.06em] text-rose-700 sm:text-xs">
            {category}
          </p>

          <h3
            className={`mt-1.5 line-clamp-2 min-h-[2.55em] font-extrabold leading-[1.3] tracking-[-0.02em] text-stone-900 group-hover:text-rose-700 ${
              compactOnMobile
                ? "text-[13px] sm:text-base"
                : "text-[15px] sm:text-base"
            }`}
          >
            {name}
          </h3>

          {soldText && (
            <p
              className={`mt-1 truncate text-xs text-stone-500 ${
                compactOnMobile
                  ? "hidden sm:block"
                  : "block"
              }`}
            >
              {soldText}
            </p>
          )}

          {/* CENA */}

          <div className="mt-auto pt-3 sm:pt-4">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <strong
                className={`font-black leading-tight tracking-[-0.04em] text-stone-950 ${
                  compactOnMobile
                    ? "text-[18px] sm:text-2xl"
                    : "text-xl sm:text-2xl"
                }`}
              >
                {formatPrice(product.price)}
              </strong>

            </div>

            <p
              className={`mt-1 text-xs leading-5 text-stone-500 ${
                compactOnMobile
                  ? "hidden sm:block"
                  : "block"
              }`}
            >
              Cena zapisana przy publikacji
            </p>

          </div>
        </div>
      </Link>

      {/* AKCJE: detal + bezpośrednie CTA afiliacyjne (osobne linki) */}
      <div
        className={`flex gap-2 ${
          compactOnMobile ? "px-2.5 pb-2.5 sm:px-4 sm:pb-4" : "px-3.5 pb-3.5 sm:px-4 sm:pb-4"
        }`}
      >
        <Link
          href={`/produkt/${product.slug}`}
          aria-label={`Zobacz szczegóły produktu: ${name}`}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-50 px-2 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 sm:text-sm"
        >
          {compactOnMobile ? (
            <>
              <span className="sm:hidden">Zobacz</span>
              <span className="hidden sm:inline">Zobacz szczegóły</span>
            </>
          ) : (
            "Zobacz szczegóły"
          )}
          <ArrowIcon />
        </Link>
        <AffiliateCta product={product} source={ctaSource} className="flex-1" />
      </div>
    </article>
  );
}

function ArrowIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5"
    >
      <path d="M5 12h14m-6-6 6 6-6 6" />
    </svg>
  );
}
