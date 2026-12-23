"use client";

import { useMemo, useState } from "react";
import {
  generateOutfitDrafts,
  type GeneratedOutfitDraft,
  type GeneratorProduct,
  type OutfitStyleId,
} from "@/lib/outfit-generator";

type Props = {
  catalog: GeneratorProduct[];
  existingSlugs: string[];
  existingProductSets: string[][];
};

type DraftState = "pending" | "saving" | "published" | "saved" | "rejected" | "error";

const money = (value: number) =>
  value.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " zł";

const STYLE_OPTIONS: { id: OutfitStyleId; label: string }[] = [
  { id: "dowolny", label: "Dowolny styl" },
  { id: "streetwear", label: "Streetwear" },
  { id: "casual", label: "Casual" },
  { id: "praca", label: "Do pracy" },
  { id: "weekend", label: "Weekend" },
  { id: "elegancki", label: "Elegancki / wieczór" },
];

export default function AdminOutfitGenerator({ catalog, existingSlugs, existingProductSets }: Props) {
  const [style, setStyle] = useState<OutfitStyleId>("dowolny");
  const [budget, setBudget] = useState<"" | "100" | "150" | "200">("");
  const [count, setCount] = useState(5);
  const [seed, setSeed] = useState(1);
  const [drafts, setDrafts] = useState<GeneratedOutfitDraft[]>([]);
  const [states, setStates] = useState<Record<string, DraftState>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [rejectedSets, setRejectedSets] = useState<string[][]>([]);
  const [savedSlugs, setSavedSlugs] = useState<string[]>([]);
  const [generated, setGenerated] = useState(false);
  const [busy, setBusy] = useState(false);

  const result = useMemo(
    () =>
      generateOutfitDrafts(catalog, {
        count,
        style,
        budget: budget ? (Number(budget) as 100 | 150 | 200) : undefined,
        seed,
        existingSlugs: [...existingSlugs, ...savedSlugs],
        existingProductSets,
        rejectedProductSets: rejectedSets,
      }),
    [catalog, count, style, budget, seed, existingSlugs, savedSlugs, existingProductSets, rejectedSets]
  );

  function generate(nextSeed?: number) {
    setBusy(true);
    // Generowanie jest lokalne i szybkie; krótki stan ładowania dla czytelności na telefonie.
    window.setTimeout(() => {
      if (nextSeed !== undefined) setSeed(nextSeed);
      setDrafts(result.drafts);
      setStates({});
      setMessages({});
      setGenerated(true);
      setBusy(false);
    }, 150);
  }

  async function save(draft: GeneratedOutfitDraft, published: boolean) {
    setStates((prev) => ({ ...prev, [draft.slug]: "saving" }));
    try {
      const response = await fetch("/api/admin/outfits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: draft.slug,
          title: draft.title,
          occasion: draft.occasion,
          style: draft.style,
          intro: draft.intro,
          tip: draft.tip,
          whyItWorks: draft.whyItWorks,
          excluded: draft.excluded,
          productIds: draft.productIds,
          published,
        }),
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(data?.error ?? "Nie udało się zapisać stylizacji.");
      setSavedSlugs((prev) => [...prev, draft.slug]);
      setStates((prev) => ({ ...prev, [draft.slug]: published ? "published" : "saved" }));
      setMessages((prev) => ({
        ...prev,
        [draft.slug]: published
          ? `Opublikowano: /stylizacje/${draft.slug}`
          : "Zapisano jako szkic — opublikujesz w Kreatorze stylizacji.",
      }));
    } catch (error) {
      setStates((prev) => ({ ...prev, [draft.slug]: "error" }));
      setMessages((prev) => ({
        ...prev,
        [draft.slug]: error instanceof Error ? error.message : "Nie udało się zapisać stylizacji.",
      }));
    }
  }

  function reject(draft: GeneratedOutfitDraft) {
    setRejectedSets((prev) => [...prev, draft.productIds]);
    setStates((prev) => ({ ...prev, [draft.slug]: "rejected" }));
  }

  const visibleDrafts = drafts.filter((d) => states[d.slug] !== "rejected");

  return (
    <section aria-label="Generator stylizacji" className="mt-8">
      <div className="rounded-3xl border border-rose-100 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-black tracking-tight">Automatyczne propozycje</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">
          Generator łączy aktywne produkty ze zdjęciem i linkiem w gotowe zestawy
          do 100/150/200 zł z zapasem na zmiany cen. Nic nie publikuje się samo —
          każdą propozycję zatwierdzasz jednym kliknięciem.
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-black uppercase tracking-widest text-stone-500">
            Styl
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value as OutfitStyleId)}
              className="mt-2 min-h-12 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm font-bold normal-case tracking-normal text-stone-900"
            >
              {STYLE_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-black uppercase tracking-widest text-stone-500">
            Limit
            <select
              value={budget}
              onChange={(e) => setBudget(e.target.value as typeof budget)}
              className="mt-2 min-h-12 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm font-bold normal-case tracking-normal text-stone-900"
            >
              <option value="">Mieszaj 100/150/200 zł</option>
              <option value="100">Do 100 zł</option>
              <option value="150">Do 150 zł</option>
              <option value="200">Do 200 zł</option>
            </select>
          </label>
          <label className="text-xs font-black uppercase tracking-widest text-stone-500">
            Liczba propozycji
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="mt-2 min-h-12 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm font-bold normal-case tracking-normal text-stone-900"
            >
              {[3, 5, 8, 12].map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => generate()}
            disabled={busy}
            className="min-h-12 flex-1 rounded-xl bg-rose-700 px-6 text-sm font-black text-white disabled:opacity-60 sm:flex-none"
          >
            {busy ? "Generuję…" : generated ? "Generuj ponownie" : "Generuj propozycje"}
          </button>
          {generated && (
            <button
              type="button"
              onClick={() => generate(seed + 1)}
              disabled={busy}
              className="min-h-12 flex-1 rounded-xl border border-rose-200 bg-white px-6 text-sm font-black text-rose-700 disabled:opacity-60 sm:flex-none"
            >
              Inne propozycje ↻
            </button>
          )}
        </div>

        <p className="mt-4 text-xs font-bold text-stone-500">
          Produkty nadające się do stylizacji: {result.eligibleProducts} z {catalog.length}.
          {result.rejected.length > 0 && (
            <> Najczęstsze odrzucenia: {result.rejected.slice(0, 3).map((r) => `${r.reason} (${r.count})`).join("; ")}.</>
          )}
        </p>
      </div>

      {generated && visibleDrafts.length === 0 && (
        <div role="status" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-6 text-sm font-bold text-amber-900">
          Brak propozycji spełniających kryteria jakości dla wybranych filtrów.
          Spróbuj innego stylu/limitu albo uzupełnij katalog o aktywne produkty ze zdjęciem i linkiem.
        </div>
      )}

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        {visibleDrafts.map((draft) => {
          const state = states[draft.slug] ?? "pending";
          const done = state === "published" || state === "saved";
          return (
            <article key={draft.slug} className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
              <div className={`grid ${draft.products.length > 2 ? "grid-cols-3" : "grid-cols-2"}`}>
                {draft.products.map((product) => (
                  // Zdjęcia produktów pochodzą z Supabase Storage / zewnętrznych URL katalogu.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={product.id}
                    src={product.image}
                    alt={product.name}
                    loading="lazy"
                    className="aspect-[3/4] w-full object-cover"
                  />
                ))}
              </div>
              <div className="p-5">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-black uppercase tracking-widest">
                  <span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-700">{draft.style}</span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-600">{draft.occasion}</span>
                  <span className={`rounded-full px-2.5 py-1 ${draft.score >= 80 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                    Ocena {draft.score}/100
                  </span>
                </div>
                <h3 className="mt-3 text-lg font-black leading-snug">{draft.title}</h3>
                <p className="mt-2 text-sm leading-6 text-stone-600">{draft.intro}</p>

                <ul className="mt-4 space-y-1.5 text-sm">
                  {draft.products.map((product) => (
                    <li key={product.id} className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate font-semibold">{product.shortName || product.name}</span>
                      <span className="shrink-0 font-black">{money(product.price)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 flex items-baseline justify-between border-t border-stone-100 pt-3 text-sm">
                  <span className="font-bold text-stone-500">Suma (limit {draft.maxBudget} zł, zapas {money(draft.safetyMargin)})</span>
                  <span className="text-base font-black">{money(draft.total)}</span>
                </p>

                {draft.scoreReasons.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs font-semibold text-emerald-700">
                    {draft.scoreReasons.map((reason) => <li key={reason}>✓ {reason}</li>)}
                  </ul>
                )}
                {draft.warnings.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs font-semibold text-amber-700">
                    {draft.warnings.map((warning) => <li key={warning}>⚠ {warning}</li>)}
                  </ul>
                )}
                <p className="mt-3 break-all text-[11px] font-bold text-stone-400">/stylizacje/{draft.slug}</p>

                {messages[draft.slug] && (
                  <p role="status" className={`mt-3 rounded-xl px-3 py-2 text-xs font-bold ${state === "error" ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}>
                    {messages[draft.slug]}
                  </p>
                )}

                {!done && (
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => save(draft, true)}
                      disabled={state === "saving"}
                      className="min-h-12 rounded-xl bg-stone-900 px-2 text-sm font-black text-white disabled:opacity-60"
                    >
                      {state === "saving" ? "Zapisuję…" : "Publikuj"}
                    </button>
                    <button
                      type="button"
                      onClick={() => save(draft, false)}
                      disabled={state === "saving"}
                      className="min-h-12 rounded-xl border border-stone-200 bg-white px-2 text-sm font-black text-stone-700 disabled:opacity-60"
                    >
                      Szkic
                    </button>
                    <button
                      type="button"
                      onClick={() => reject(draft)}
                      disabled={state === "saving"}
                      className="min-h-12 rounded-xl border border-red-100 bg-white px-2 text-sm font-black text-red-700 disabled:opacity-60"
                    >
                      Odrzuć
                    </button>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
