/**
 * Automatyczny generator propozycji stylizacji.
 *
 * Czysta logika bez zależności od Supabase/React — dzięki temu jest w pełni
 * testowalna jednostkowo. Generator NIGDY nie publikuje sam: zwraca szkice,
 * które właściciel zatwierdza jednym kliknięciem w panelu admina
 * (zapis przez istniejące POST /api/admin/outfits do `editorial_outfits`).
 */

export type GeneratorProduct = {
  id: string;
  slug: string;
  name: string;
  shortName?: string | null;
  category: string;
  price: number;
  image: string;
  affiliateUrl: string;
  active: boolean;
  featured?: boolean;
};

export type OutfitStyleId =
  | "streetwear"
  | "casual"
  | "praca"
  | "weekend"
  | "elegancki"
  | "dowolny";

export type GeneratorOptions = {
  /** Ile propozycji zwrócić (1–12, domyślnie 5). */
  count?: number;
  /** Limit budżetu w zł; pominięty = mieszaj 100/150/200. */
  budget?: 100 | 150 | 200;
  style?: OutfitStyleId;
  /** Ziarno losowości — zmiana = inne propozycje przy regeneracji. */
  seed?: number;
  /** Slugi istniejących stylizacji (unikanie kolizji adresów). */
  existingSlugs?: readonly string[];
  /** Zestawy id produktów istniejących stylizacji (unikanie powtórek). */
  existingProductSets?: readonly (readonly string[])[];
  /** Id produktów odrzuconych w tej sesji — nie proponuj ich ponownie w tych samych zestawach. */
  rejectedProductSets?: readonly (readonly string[])[];
};

export type GeneratedOutfitDraft = {
  slug: string;
  title: string;
  occasion: string;
  style: string;
  intro: string;
  tip: string;
  whyItWorks: [string, string];
  excluded: string;
  productIds: string[];
  products: GeneratorProduct[];
  total: number;
  maxBudget: number;
  /** Zapas do limitu w zł (ochrona przed małymi zmianami cen). */
  safetyMargin: number;
  /** Ocena jakości 0–100. */
  score: number;
  scoreReasons: string[];
  warnings: string[];
  seoTitle: string;
  seoDescription: string;
};

export type GeneratorResult = {
  drafts: GeneratedOutfitDraft[];
  /** Powody, dla których część katalogu/zestawów odrzucono (diagnostyka dla admina). */
  rejected: { reason: string; count: number }[];
  eligibleProducts: number;
};

type Slot = "top" | "bottom" | "dress" | "outer" | "shoes" | "bag" | "accessory";

const SLOT_CATEGORIES: Record<Slot, readonly string[]> = {
  top: ["Koszulki i T-shirty", "Topy", "Bluzki", "Body", "Koszule", "Bluzy", "Swetry", "Kardigany"],
  bottom: ["Spodnie", "Jeansy", "Legginsy", "Szorty", "Spódnice"],
  dress: ["Sukienki", "Kombinezony", "Komplety i zestawy"],
  outer: ["Marynarki i żakiety", "Kurtki i płaszcze", "Kamizelki"],
  shoes: ["Buty"],
  bag: ["Torebki"],
  accessory: ["Biżuteria", "Akcesoria"],
};

const CATEGORY_SLOT = new Map<string, Slot>(
  (Object.entries(SLOT_CATEGORIES) as [Slot, readonly string[]][]).flatMap(
    ([slot, categories]) => categories.map((category) => [category, slot] as const)
  )
);

export function slotForCategory(category: string): Slot | null {
  return CATEGORY_SLOT.get(category.trim()) ?? null;
}

const NEUTRAL_COLORS = ["czarn", "biał", "bial", "beż", "bezow", "szar", "kremow", "brąz", "braz", "granat", "khaki", "oliwkow"];
const COLOR_WORDS: Record<string, string> = {
  czarn: "czerń", "biał": "biel", bial: "biel", "beż": "beż", bezow: "beż",
  szar: "szarość", kremow: "krem", "brąz": "brąz", braz: "brąz", granat: "granat",
  khaki: "khaki", oliwkow: "oliwka", czerwon: "czerwień", "róż": "róż", rozow: "róż",
  "niebiesk": "niebieski", jeans: "denim", denim: "denim", zielon: "zieleń",
  "żółt": "żółć", zolt: "żółć", fiolet: "fiolet", pomarańcz: "pomarańcz",
  moro: "moro", kraciast: "krata", wzorzyst: "wzór", "wzor": "wzór",
};

function detectColor(product: GeneratorProduct): string | null {
  const text = `${product.name} ${product.shortName ?? ""} ${product.slug}`.toLocaleLowerCase("pl-PL");
  for (const [needle, label] of Object.entries(COLOR_WORDS)) {
    if (text.includes(needle)) return label;
  }
  return null;
}

function isNeutral(color: string | null): boolean {
  if (!color) return false;
  return NEUTRAL_COLORS.some((needle) => COLOR_WORDS[needle] === color);
}

const STYLE_PROFILES: Record<
  Exclude<OutfitStyleId, "dowolny">,
  { label: string; occasion: string; keywords: string[]; avoid: string[] }
> = {
  streetwear: {
    label: "Streetwear", occasion: "Na co dzień",
    keywords: ["bluza", "kaptur", "moro", "cargo", "oversize", "luźn", "luzn", "jeans", "t-shirt", "koszulka"],
    avoid: ["eleganck", "mini sukienka", "bluzka z wiązaniem"],
  },
  casual: {
    label: "Casual", occasion: "Na co dzień",
    keywords: ["casual", "basic", "t-shirt", "koszulka", "jeans", "spodnie", "sweter", "top"],
    avoid: ["wieczorow", "eleganck"],
  },
  praca: {
    label: "Smart casual", occasion: "Do pracy",
    keywords: ["koszula", "bluzka", "eleganck", "prosta nogawka", "prostymi nogawkami", "marynarka", "żakiet", "zakiet"],
    avoid: ["moro", "kaptur", "szorty", "mini", "sportow", "jogi"],
  },
  weekend: {
    label: "Swobodny casual", occasion: "Na weekend",
    keywords: ["luźn", "luzn", "kraciast", "jeans", "bluza", "koszula", "szerok"],
    avoid: ["eleganck", "wieczorow"],
  },
  elegancki: {
    label: "Prosta elegancja", occasion: "Na wieczór",
    keywords: ["eleganck", "sukienka", "mini", "botki", "marszczen", "dopasowan"],
    avoid: ["moro", "kaptur", "sportow", "jogi", "cargo"],
  },
};

function styleAffinity(product: GeneratorProduct, style: Exclude<OutfitStyleId, "dowolny">): number {
  const profile = STYLE_PROFILES[style];
  const text = `${product.name} ${product.category}`.toLocaleLowerCase("pl-PL");
  let score = 0;
  for (const keyword of profile.keywords) if (text.includes(keyword)) score += 2;
  for (const keyword of profile.avoid) if (text.includes(keyword)) score -= 6;
  return score;
}

/** Deterministyczny PRNG (mulberry32) — regeneracja zmienia seed. */
function rng(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const slugify = (value: string) =>
  value
    .toLocaleLowerCase("pl-PL")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);

const money = (value: number) =>
  value.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " zł";

type Candidate = {
  products: GeneratorProduct[];
  slots: Slot[];
  style: Exclude<OutfitStyleId, "dowolny">;
  budget: number;
  total: number;
  score: number;
  reasons: string[];
  warnings: string[];
};

function evaluate(
  products: GeneratorProduct[],
  slots: Slot[],
  style: Exclude<OutfitStyleId, "dowolny">,
  budget: number,
  existingSets: readonly (readonly string[])[],
  random: () => number
): Candidate | { reject: string } {
  const totalCents = products.reduce((sum, p) => sum + Math.round(p.price * 100), 0);
  const total = totalCents / 100;
  // Zapas bezpieczeństwa: min. 3 zł i min. 3% limitu, żeby mała zmiana ceny
  // u sprzedawcy nie przekroczyła deklarowanego budżetu stylizacji.
  const requiredMargin = Math.max(3, budget * 0.03);
  if (total > budget - requiredMargin) {
    return { reject: `Suma bez zapasu bezpieczeństwa do limitu ${budget} zł` };
  }
  const ids = products.map((p) => p.id);
  for (const existing of existingSets) {
    const overlap = ids.filter((id) => existing.includes(id)).length;
    if (overlap === ids.length) return { reject: "Zestaw już istnieje (te same produkty)" };
  }

  let score = 40;
  const reasons: string[] = [];
  const warnings: string[] = [];

  // Kompletność zestawu.
  if (slots.includes("top") && slots.includes("bottom")) { score += 14; reasons.push("Kompletna baza: góra + dół"); }
  if (slots.includes("dress")) { score += 12; reasons.push("Sukienka/komplet jako baza zestawu"); }
  if (slots.some((s) => s === "shoes" || s === "bag" || s === "accessory")) { score += 8; reasons.push("Zawiera dodatek/obuwie, nie tylko ubrania"); }
  if (slots.includes("outer")) { score += 6; reasons.push("Warstwa wierzchnia na chłodniejsze dni"); }
  if (products.length >= 3) score += 4;

  // Kolory: neutralna baza + maks. jeden mocny akcent/wzór.
  const colors = products.map(detectColor);
  const known = colors.filter((c): c is string => Boolean(c));
  const neutralCount = known.filter(isNeutral).length;
  const strongCount = known.length - neutralCount;
  if (known.length === 0) {
    warnings.push("Nie rozpoznano kolorów z nazw produktów — sprawdź zdjęcia przed publikacją.");
  } else if (strongCount <= 1 && neutralCount >= 1) {
    score += 14; reasons.push(`Spójna paleta: ${[...new Set(known)].join(" + ")}`);
  } else if (strongCount >= 2) {
    score -= 10; warnings.push(`Kilka mocnych kolorów/wzorów (${[...new Set(known)].join(", ")}) — może się gryźć.`);
  }
  if (new Set(known).size === 1 && known.length >= 2) { score += 4; reasons.push("Total look w jednym kolorze"); }

  // Dopasowanie do stylu.
  const affinity = products.reduce((sum, p) => sum + styleAffinity(p, style), 0);
  score += Math.max(-16, Math.min(16, affinity));
  if (affinity >= 4) reasons.push(`Produkty pasują do stylu „${STYLE_PROFILES[style].label}”`);
  if (affinity < 0) warnings.push("Część produktów słabo pasuje do wybranego stylu.");

  // Cena względem limitu: dobrze wykorzystany, ale nie napięty budżet.
  const fill = total / budget;
  if (fill >= 0.55 && fill <= 0.92) { score += 8; reasons.push(`Budżet wykorzystany w ${Math.round(fill * 100)}% z zapasem ${money(budget - total)}`); }
  else if (fill < 0.4) { score -= 4; warnings.push("Zestaw jest wyraźnie poniżej limitu — limit w tytule może wyglądać na zawyżony."); }

  // Różnorodność względem istniejących stylizacji.
  const maxOverlap = existingSets.reduce(
    (max, existing) => Math.max(max, ids.filter((id) => existing.includes(id)).length), 0
  );
  if (maxOverlap >= 2) { score -= 8; warnings.push("Zestaw mocno pokrywa się z istniejącą stylizacją."); }
  if (products.some((p) => p.featured)) score += 3;

  // Lekki szum zależny od seeda: regeneracja daje inne, wciąż dobre zestawy.
  score += random() * 6;

  return { products, slots, style, budget, total, score: Math.round(Math.max(0, Math.min(100, score))), reasons, warnings };
}

function buildDraft(candidate: Candidate, takenSlugs: Set<string>): GeneratedOutfitDraft {
  const profile = STYLE_PROFILES[candidate.style];
  const colors = [...new Set(candidate.products.map(detectColor).filter((c): c is string => Boolean(c)))];
  const colorPart = colors.length ? colors.slice(0, 2).join(" i ") : profile.label.toLocaleLowerCase("pl-PL");
  const title = `${profile.label}: ${colorPart} do ${candidate.budget} zł`.replace(/^./, (c) => c.toUpperCase()).slice(0, 120);

  let slug = slugify(`${profile.label}-${colorPart}-do-${candidate.budget}-zl`);
  if (slug.length < 5) slug = `stylizacja-do-${candidate.budget}-zl`;
  let unique = slug;
  let suffix = 2;
  while (takenSlugs.has(unique)) unique = `${slug}-${suffix++}`;
  takenSlugs.add(unique);

  const names = candidate.products.map((p) => (p.shortName?.trim() || p.name.trim()).toLocaleLowerCase("pl-PL"));
  const listText = names.length > 2
    ? `${names.slice(0, -1).join(", ")} i ${names[names.length - 1]}`
    : names.join(" i ");
  const intro = `Gotowy zestaw „${profile.label.toLocaleLowerCase("pl-PL")}” ${profile.occasion.toLocaleLowerCase("pl-PL")}: ${listText}. Suma zapisanych cen to ${money(candidate.total)}, czyli poniżej limitu ${candidate.budget} zł, a elementy możesz nosić także osobno z własną garderobą.`.slice(0, 700);
  const tip = "Przed zakupem porównaj rozmiary i długości z ubraniami, które już nosisz, oraz sprawdź kolor i skład wybranego wariantu w sklepie. Ceny pochodzą z katalogu Trend za Mniej i mogą się różnić u sprzedawcy.".slice(0, 700);
  const hasShoesOrBag = candidate.slots.some((s) => s === "shoes" || s === "bag");
  const excluded = hasShoesOrBag
    ? "Pozostałe dodatki, okrycie wierzchnie i koszt dostawy nie są wliczone do sumy zestawu."
    : "Buty, torba, dodatki i koszt dostawy nie są wliczone do sumy zestawu; dobierz je z własnej garderoby.";
  const whyItWorks: [string, string] = [
    candidate.reasons[0]
      ? `${candidate.reasons[0]} — elementy tworzą czytelną, kompletną bazę bez dokupowania kolejnych części.`.slice(0, 350)
      : "Elementy zestawu uzupełniają się fasonem i tworzą kompletną bazę na co dzień.",
    candidate.reasons[1]
      ? `${candidate.reasons[1]}. Każdy element możesz też łączyć z innymi rzeczami z szafy.`.slice(0, 350)
      : "Każdy element możesz nosić osobno, więc zestaw nie jest zakupem na jedną okazję.",
  ];

  return {
    slug: unique,
    title,
    occasion: profile.occasion,
    style: profile.label,
    intro,
    tip,
    whyItWorks,
    excluded,
    productIds: candidate.products.map((p) => p.id),
    products: candidate.products,
    total: candidate.total,
    maxBudget: candidate.budget,
    safetyMargin: Math.round((candidate.budget - candidate.total) * 100) / 100,
    score: candidate.score,
    scoreReasons: candidate.reasons,
    warnings: candidate.warnings,
    seoTitle: `${title} | Gotowa stylizacja Trend za Mniej`.slice(0, 120),
    seoDescription: `${profile.label} ${profile.occasion.toLocaleLowerCase("pl-PL")} do ${candidate.budget} zł: ${listText}. Suma ${money(candidate.total)} bez dostawy. Zobacz produkty i linki.`.slice(0, 200),
  };
}

/**
 * Generuje propozycje stylizacji z aktywnego katalogu.
 * Zwraca wyłącznie szkice do zatwierdzenia — nic nie zapisuje ani nie publikuje.
 */
export function generateOutfitDrafts(
  catalog: readonly GeneratorProduct[],
  options: GeneratorOptions = {}
): GeneratorResult {
  const count = Math.max(1, Math.min(12, options.count ?? 5));
  const random = rng(options.seed ?? 1);
  const rejectedCounts = new Map<string, number>();
  const reject = (reason: string) => rejectedCounts.set(reason, (rejectedCounts.get(reason) ?? 0) + 1);

  const eligible: { product: GeneratorProduct; slot: Slot }[] = [];
  for (const product of catalog) {
    if (!product.active) { reject("Produkt nieaktywny"); continue; }
    if (!Number.isFinite(product.price) || product.price <= 0) { reject("Brak poprawnej ceny"); continue; }
    if (!product.image?.trim()) { reject("Brak zdjęcia produktu"); continue; }
    if (!product.affiliateUrl?.trim()) { reject("Brak linku afiliacyjnego"); continue; }
    const slot = slotForCategory(product.category);
    if (!slot) { reject(`Kategoria „${product.category}” nie pasuje do stylizacji`); continue; }
    eligible.push({ product, slot });
  }

  const bySlot = (slot: Slot) =>
    shuffled(eligible.filter((e) => e.slot === slot).map((e) => e.product), random);
  const tops = bySlot("top"), bottoms = bySlot("bottom"), dresses = bySlot("dress");
  const outers = bySlot("outer"), shoes = bySlot("shoes"), bags = bySlot("bag"), accessories = bySlot("accessory");
  const extras = shuffled([...shoes, ...bags, ...accessories], random);

  const styles = options.style && options.style !== "dowolny"
    ? [options.style]
    : (Object.keys(STYLE_PROFILES) as Exclude<OutfitStyleId, "dowolny">[]);
  const budgets = options.budget ? [options.budget] : [100, 150, 200];
  const existingSets = [...(options.existingProductSets ?? []), ...(options.rejectedProductSets ?? [])];

  const candidates: Candidate[] = [];
  const seenCombos = new Set<string>();
  const consider = (products: GeneratorProduct[], slots: Slot[]) => {
    const key = products.map((p) => p.id).sort().join("|");
    if (seenCombos.has(key)) return;
    seenCombos.add(key);
    for (const style of styles) {
      for (const budget of budgets) {
        const result = evaluate(products, slots, style, budget, existingSets, random);
        if ("reject" in result) { reject(result.reject); continue; }
        if (result.score < 55) { reject("Zestaw poniżej progu jakości (ocena < 55/100)"); continue; }
        candidates.push(result);
      }
    }
  };

  // Kombinacje: góra+dół, góra+dół+dodatek, góra+dół+okrycie,
  // sukienka+obuwie/torebka, sukienka+okrycie. Limity pętli chronią przed
  // eksplozją kombinatoryczną przy dużym katalogu.
  const cap = <T,>(items: T[], max: number) => items.slice(0, max);
  for (const top of cap(tops, 40)) {
    for (const bottom of cap(bottoms, 40)) {
      consider([top, bottom], ["top", "bottom"]);
      for (const extra of cap(extras, 12)) {
        consider([top, bottom, extra], ["top", "bottom", slotForCategory(extra.category)!]);
      }
      for (const outer of cap(outers, 10)) {
        consider([top, bottom, outer], ["top", "bottom", "outer"]);
      }
    }
  }
  for (const dress of cap(dresses, 30)) {
    for (const extra of cap([...shoes, ...bags], 16)) {
      consider([dress, extra], ["dress", slotForCategory(extra.category)!]);
    }
    for (const outer of cap(outers, 10)) {
      consider([dress, outer], ["dress", "outer"]);
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  // Wybór finałowy: różnorodność — ten sam produkt maks. w 2 propozycjach,
  // różne style/budżety preferowane, brak identycznych zestawów.
  const takenSlugs = new Set((options.existingSlugs ?? []).map((s) => s.toLocaleLowerCase("pl-PL")));
  const usage = new Map<string, number>();
  const drafts: GeneratedOutfitDraft[] = [];
  for (const candidate of candidates) {
    if (drafts.length >= count) break;
    if (candidate.products.some((p) => (usage.get(p.id) ?? 0) >= 2)) continue;
    if (drafts.some((d) => d.productIds.every((id) => candidate.products.some((p) => p.id === id)))) continue;
    for (const p of candidate.products) usage.set(p.id, (usage.get(p.id) ?? 0) + 1);
    drafts.push(buildDraft(candidate, takenSlugs));
  }

  return {
    drafts,
    rejected: [...rejectedCounts.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    eligibleProducts: eligible.length,
  };
}
