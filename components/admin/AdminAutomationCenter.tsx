"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  auditProducts,
  buildDailyReport,
  buildPublicationQueue,
  buildSocialPost,
  checkOutfits,
  promotionsStaleness,
  PRODUCT_ISSUE_LABELS,
  type AutomationOutfit,
  type AutomationProduct,
  type OutfitAlert,
} from "@/lib/automation-center";

type Props = {
  products: AutomationProduct[];
  outfits: AutomationOutfit[];
  promotionsUpdatedAt: string;
  promotionsCount: number;
  siteUrl: string;
};

const money = (value: number) =>
  value.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " zł";

const SEVERITY_STYLE: Record<OutfitAlert["severity"], string> = {
  critical: "border-red-200 bg-red-50 text-red-950",
  warning: "border-amber-200 bg-amber-50 text-amber-950",
  info: "border-stone-200 bg-stone-50 text-stone-900",
};
const SEVERITY_LABEL: Record<OutfitAlert["severity"], string> = {
  critical: "Krytyczny",
  warning: "Ostrzeżenie",
  info: "Informacja",
};

export default function AdminAutomationCenter({
  products,
  outfits: initialOutfits,
  promotionsUpdatedAt,
  promotionsCount,
  siteUrl,
}: Props) {
  const router = useRouter();
  const [outfits, setOutfits] = useState(initialOutfits);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [showAllIssues, setShowAllIssues] = useState(false);

  const report = useMemo(
    () => buildDailyReport({ outfits, products }),
    [outfits, products]
  );
  const { alerts } = useMemo(() => checkOutfits(outfits, products), [outfits, products]);
  const queue = useMemo(
    () => buildPublicationQueue(outfits, products),
    [outfits, products]
  );
  const audit = useMemo(() => auditProducts(products), [products]);
  const promotions = useMemo(
    () => promotionsStaleness(promotionsUpdatedAt),
    [promotionsUpdatedAt]
  );
  const published = outfits.filter((o) => o.published);

  async function togglePublished(outfitId: string, nextPublished: boolean) {
    setBusyId(outfitId);
    try {
      const response = await fetch("/api/admin/outfits", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: outfitId, published: nextPublished }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(data?.error ?? "Nie udało się zmienić publikacji.");
      setOutfits((prev) =>
        prev.map((o) => (o.id === outfitId ? { ...o, published: nextPublished } : o))
      );
      setMessages((prev) => ({
        ...prev,
        [outfitId]: nextPublished ? "Opublikowano." : "Ukryto — stylizacja jest teraz szkicem.",
      }));
      router.refresh();
    } catch (error) {
      setMessages((prev) => ({
        ...prev,
        [outfitId]: error instanceof Error ? error.message : "Nie udało się zmienić publikacji.",
      }));
    } finally {
      setBusyId(null);
    }
  }

  async function copySocial(outfit: AutomationOutfit) {
    const text = buildSocialPost(outfit, products, siteUrl);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSlug(outfit.slug);
    } catch {
      setMessages((prev) => ({
        ...prev,
        [outfit.id]: "Kopiowanie niedostępne w tej przeglądarce — zaznacz tekst ręcznie.",
      }));
    }
  }

  const visibleIssues = showAllIssues ? audit.issues : audit.issues.slice(0, 15);

  return (
    <section aria-label="Centrum automatyzacji" className="mt-8 space-y-6">
      {/* Raport dzienny */}
      <div className="rounded-3xl border border-rose-100 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-black tracking-tight">Raport na dziś</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Alerty krytyczne", report.criticalAlerts],
            ["Ostrzeżenia cenowe", report.warningAlerts],
            ["Szkice gotowe", report.readyDrafts],
            ["Szkice razem", report.draftOutfits],
            ["Opublikowane", report.publishedOutfits],
            ["Produkty z problemami", report.productsWithIssues],
          ].map(([label, value]) => (
            <div key={label as string} className="rounded-2xl bg-stone-50 px-4 py-3">
              <p className="text-2xl font-black">{value}</p>
              <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-stone-500">{label}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-950">
          Rekomendacja: {report.recommendedAction}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/admin/generator-stylizacji"
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-rose-700 px-5 text-sm font-black text-white sm:flex-none"
          >
            Generator stylizacji
          </Link>
          <Link
            href="/admin/stylizacje"
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-rose-200 bg-white px-5 text-sm font-black text-rose-700 sm:flex-none"
          >
            Kreator ręczny
          </Link>
        </div>
        <p className="mt-3 text-xs leading-5 text-stone-500">
          System sam wykrywa problemy, ale niczego nie publikuje ani nie ukrywa bez Twojego
          kliknięcia. Ceny pochodzą z katalogu, nie ze sklepu na żywo.
        </p>
      </div>

      {/* Kontrola cen i stylizacji */}
      <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-black tracking-tight">Kontrola cen i stylizacji</h2>
        <p className="mt-2 text-sm leading-6 text-stone-600">
          Sumy zestawów względem limitów, nieaktywne i usunięte produkty, mały zapas do limitu.
        </p>
        {alerts.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
            Brak alertów — wszystkie stylizacje mieszczą się w limitach i mają aktywne produkty.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {alerts.map((alert, index) => (
              <li
                key={`${alert.outfitId}-${alert.kind}-${index}`}
                className={`rounded-2xl border px-4 py-4 ${SEVERITY_STYLE[alert.severity]}`}
              >
                <p className="text-xs font-black uppercase tracking-wide">
                  {SEVERITY_LABEL[alert.severity]} · {alert.published ? "Opublikowana" : "Szkic"}
                </p>
                <p className="mt-1 font-black">{alert.outfitTitle}</p>
                <p className="mt-1 text-sm leading-6">{alert.message}</p>
                <p className="mt-1 text-xs font-bold opacity-80">
                  Suma {money(alert.total)} / limit {money(alert.maxBudget)} · zapas {money(alert.margin)}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {alert.published && (
                    <button
                      type="button"
                      disabled={busyId === alert.outfitId}
                      onClick={() => togglePublished(alert.outfitId, false)}
                      className="min-h-11 rounded-xl bg-stone-900 px-4 text-sm font-black text-white disabled:opacity-60"
                    >
                      {busyId === alert.outfitId ? "Ukrywam…" : "Ukryj stylizację"}
                    </button>
                  )}
                  <Link
                    href="/admin/stylizacje"
                    className="inline-flex min-h-11 items-center rounded-xl border border-stone-300 bg-white px-4 text-sm font-black text-stone-900"
                  >
                    Otwórz edycję
                  </Link>
                  <Link
                    href="/admin/generator-stylizacji"
                    className="inline-flex min-h-11 items-center rounded-xl border border-stone-300 bg-white px-4 text-sm font-black text-stone-900"
                  >
                    Zamiennik z generatora
                  </Link>
                </div>
                {messages[alert.outfitId] && (
                  <p className="mt-2 text-sm font-bold">{messages[alert.outfitId]}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Kolejka publikacji */}
      <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-black tracking-tight">Kolejka publikacji</h2>
        <p className="mt-2 text-sm leading-6 text-stone-600">
          Szkice gotowe do publikacji z proponowanym planem 1 dziennie. Publikujesz jednym
          kliknięciem — harmonogram jest propozycją, system sam nie publikuje o czasie
          (schemat bazy nie ma daty publikacji).
        </p>
        {queue.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-stone-50 px-4 py-3 text-sm font-bold text-stone-700">
            Brak szkiców. Wygeneruj propozycje w Generatorze stylizacji i zapisz jako szkic.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {queue.map((item) => (
              <li key={item.outfit.id} className="rounded-2xl border border-stone-200 px-4 py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-black">{item.outfit.title}</p>
                    <p className="mt-1 text-xs font-bold text-stone-500">
                      Suma {money(item.total)} / limit {money(item.outfit.maxBudget)}
                      {item.ready && item.suggestedDate
                        ? ` · proponowana publikacja: ${item.suggestedDate}`
                        : " · zablokowany"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
                      item.ready ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {item.ready ? "Gotowy" : "Do poprawy"}
                  </span>
                </div>
                {item.blockers.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-stone-600">
                    {item.blockers.map((blocker, i) => (
                      <li key={i}>{blocker}</li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!item.ready || busyId === item.outfit.id}
                    onClick={() => togglePublished(item.outfit.id, true)}
                    className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-black text-white disabled:opacity-50"
                  >
                    {busyId === item.outfit.id ? "Publikuję…" : "Publikuj teraz"}
                  </button>
                  <Link
                    href="/admin/stylizacje"
                    className="inline-flex min-h-11 items-center rounded-xl border border-stone-300 bg-white px-4 text-sm font-black text-stone-900"
                  >
                    Zostaw szkic / edytuj
                  </Link>
                </div>
                {messages[item.outfit.id] && (
                  <p className="mt-2 text-sm font-bold text-stone-700">{messages[item.outfit.id]}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Audyt produktów */}
      <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-black tracking-tight">Audyt produktów</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {(Object.keys(PRODUCT_ISSUE_LABELS) as (keyof typeof PRODUCT_ISSUE_LABELS)[]).map(
            (kind) => (
              <span
                key={kind}
                className={`rounded-full px-3 py-1.5 text-xs font-black ${
                  audit.counts[kind] > 0
                    ? "bg-amber-50 text-amber-900"
                    : "bg-stone-50 text-stone-500"
                }`}
              >
                {PRODUCT_ISSUE_LABELS[kind]}: {audit.counts[kind]}
              </span>
            )
          )}
          <span
            className={`rounded-full px-3 py-1.5 text-xs font-black ${
              promotions.stale ? "bg-red-50 text-red-900" : "bg-stone-50 text-stone-500"
            }`}
          >
            Kampanie SHEIN ({promotionsCount}): przegląd {promotions.days} dni temu
            {promotions.stale ? " — przeterminowany" : ""}
          </span>
        </div>
        {audit.issues.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
            Katalog czysty — aktywne produkty mają zdjęcia, ceny, linki i kategorie.
          </p>
        ) : (
          <>
            <ul className="mt-4 divide-y divide-stone-100">
              {visibleIssues.map((issue, index) => (
                <li key={`${issue.productId}-${issue.kind}-${index}`} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black">{issue.productName}</p>
                    <p className="text-xs font-bold text-stone-500">
                      {PRODUCT_ISSUE_LABELS[issue.kind]} · {issue.message}
                    </p>
                  </div>
                  <Link
                    href={`/admin/edytuj/${issue.productId}`}
                    className="inline-flex min-h-11 shrink-0 items-center rounded-xl border border-stone-300 bg-white px-4 text-sm font-black text-stone-900"
                  >
                    Edytuj
                  </Link>
                </li>
              ))}
            </ul>
            {audit.issues.length > visibleIssues.length && (
              <button
                type="button"
                onClick={() => setShowAllIssues(true)}
                className="mt-3 min-h-11 rounded-xl border border-stone-300 bg-white px-4 text-sm font-black text-stone-900"
              >
                Pokaż wszystkie ({audit.issues.length})
              </button>
            )}
          </>
        )}
        {promotions.stale && (
          <p className="mt-4 text-sm font-bold text-red-900">
            Katalog kampanii SHEIN nie był przeglądany od {promotions.days} dni —{" "}
            <Link href="/admin/promocje-shein" className="underline">
              zweryfikuj kampanie i kody
            </Link>
            .
          </p>
        )}
      </div>

      {/* Treści social */}
      <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-black tracking-tight">Gotowe posty social</h2>
        <p className="mt-2 text-sm leading-6 text-stone-600">
          Opis posta z hashtagami i linkiem dla każdej opublikowanej stylizacji. Kopiujesz
          i wklejasz — bez auto-publikacji w socialach.
        </p>
        {published.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-stone-50 px-4 py-3 text-sm font-bold text-stone-700">
            Brak opublikowanych stylizacji.
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {published.map((outfit) => (
              <li key={outfit.id} className="rounded-2xl border border-stone-200 px-4 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-black">{outfit.title}</p>
                  <button
                    type="button"
                    onClick={() => copySocial(outfit)}
                    className="min-h-11 rounded-xl bg-stone-900 px-4 text-sm font-black text-white"
                  >
                    {copiedSlug === outfit.slug ? "Skopiowano ✓" : "Kopiuj post"}
                  </button>
                </div>
                <pre className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap rounded-xl bg-stone-50 px-4 py-3 text-xs leading-5 text-stone-700">
                  {buildSocialPost(outfit, products, siteUrl)}
                </pre>
                {messages[outfit.id] && (
                  <p className="mt-2 text-sm font-bold text-stone-700">{messages[outfit.id]}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
