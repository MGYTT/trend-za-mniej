import Link from "next/link";
import { redirect } from "next/navigation";

import AdminHeader from "@/components/admin/AdminHeader";
import AdminMobileDashboard from "@/components/admin/AdminMobileDashboard";
import AdminProductList from "@/components/admin/AdminProductList";
import DuplicateProtectionStatus from "@/components/admin/DuplicateProtectionStatus";
import { canManageOffer, type AdminRole, type AdminTeamMember } from "@/lib/admin-permissions";
import { createClient } from "@/lib/supabase/server";
import { buildAdminDashboard } from "@/lib/admin-dashboard";

type AdminRow = { user_id: string; display_name: string | null; role: AdminRole };
type CountResult = { count: number | null; error: { message: string } | null };

function safeCount(result: CountResult) {
  return result.error ? null : result.count ?? 0;
}

export default async function AdminPage({ searchParams }: {
  searchParams: Promise<{ notice?: string; view?: string }>;
}) {
  const params = await searchParams;
  const requestedView = params.view === "hidden" || params.view === "featured" || params.view === "active"
    ? params.view : "all";
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getClaims();
  const userId = authData?.claims?.sub;
  if (!userId) redirect("/login");

  const [currentAdminResult, ownerModeResult] = await Promise.all([
    supabase.from("admins").select("user_id, display_name, role").eq("user_id", userId).maybeSingle(),
    supabase.rpc("owner_role_exists"),
  ]);
  if (!currentAdminResult.data) redirect("/login");

  const currentAdmin = currentAdminResult.data as AdminRow;
  const currentRole = currentAdmin.role;
  const ownerModeActive = Boolean(ownerModeResult.data);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const adminRowsPromise = currentRole === "owner"
    ? supabase.from("admins").select("user_id, display_name, role").order("created_at", { ascending: true })
    : Promise.resolve({ data: [currentAdmin] as AdminRow[], error: null });

  const thirtyDaysAgo = new Date(today.getTime() - 29 * 86_400_000).toISOString();
  const [productsResult, clicksResult, todayClicksResult, adminsResult,
    campaignsUnreviewed, campaignsUndated, merchantUnverified, indexPending, indexFailed,
    outfitsResult, recentClicksResult] = await Promise.all([
    supabase.from("products").select("id, slug, name, short_name, price, old_price, category, image_url, affiliate_url, featured, active, created_at, updated_at, created_by, shein_product_key, shein_identity_status").order("created_at", { ascending: false }),
    supabase.from("affiliate_clicks").select("id", { count: "exact", head: true }),
    supabase.from("affiliate_clicks").select("id", { count: "exact", head: true }).gte("created_at", today.toISOString()),
    adminRowsPromise,
    supabase.from("shein_campaigns").select("id", { count: "exact", head: true }).eq("published", true).is("last_reviewed_at", null),
    supabase.from("shein_campaigns").select("id", { count: "exact", head: true }).eq("published", true).is("valid_until", null),
    supabase.from("extension_offers").select("id", { count: "exact", head: true }).eq("published", true).is("last_verified_at", null),
    supabase.from("search_index_queue").select("id", { count: "exact", head: true }).is("submitted_at", null),
    supabase.from("search_index_queue").select("id", { count: "exact", head: true }).is("submitted_at", null).not("last_error", "is", null),
    supabase.from("editorial_outfits").select("id,slug,title,occasion,style,intro,product_ids,max_budget,published,created_at,updated_at").order("updated_at", { ascending: false }),
    supabase.from("affiliate_clicks").select("product_id,source,outfit_slug,created_at").gte("created_at", thirtyDaysAgo).order("created_at", { ascending: false }).limit(10000),
  ]);

  const products = productsResult.data ?? [];
  const adminRows = (adminsResult.data ?? [currentAdmin]) as AdminRow[];
  const productCounts = new Map<string, number>();
  for (const product of products) {
    if (product.created_by) productCounts.set(product.created_by, (productCounts.get(product.created_by) ?? 0) + 1);
  }
  const teamMembers: AdminTeamMember[] = adminRows.map((admin) => ({
    userId: admin.user_id,
    displayName: admin.display_name?.trim() || "Administrator",
    role: admin.role,
    productCount: productCounts.get(admin.user_id) ?? 0,
  }));

  const activeProducts = products.filter((product) => product.active).length;
  const hiddenProducts = products.length - activeProducts;
  const featuredProducts = products.filter((product) => product.featured).length;
  const duplicateSummary = {
    total: products.length,
    withIdentity: products.filter((product) => Boolean(product.shein_product_key)).length,
    withoutIdentity: products.filter((product) => !product.shein_product_key).length,
    conflicts: products.filter((product) => product.shein_identity_status === "conflict").length,
  };
  const totalClicks = clicksResult.count ?? 0;
  const todayClicks = todayClicksResult.count ?? 0;
  const dashboard = buildAdminDashboard({
    clicks: (recentClicksResult.data ?? []).map((row) => ({
      productId: row.product_id, source: row.source,
      outfitSlug: row.outfit_slug, createdAt: row.created_at,
    })),
    products: products.map((product) => ({
      id: product.id, slug: product.slug, name: product.short_name || product.name,
      category: product.category, price: Number(product.price), image: product.image_url,
      affiliateUrl: product.affiliate_url, active: Boolean(product.active),
      featured: Boolean(product.featured),
    })),
    outfits: (outfitsResult.data ?? []).map((row) => ({
      id: row.id, slug: row.slug, title: row.title, occasion: row.occasion,
      style: row.style, intro: row.intro, productIds: (row.product_ids ?? []) as string[],
      maxBudget: Number(row.max_budget), published: Boolean(row.published),
      createdAt: row.created_at, updatedAt: row.updated_at,
    })),
  });
  const dashboardDataError = Boolean(outfitsResult.error || recentClicksResult.error);
  const displayName = currentAdmin.display_name?.trim() || "Administrator";
  const recentProducts = products.slice(0, 4).map((product) => ({
    id: product.id, slug: product.slug, shortName: product.short_name, category: product.category,
    imageUrl: product.image_url, price: product.price, active: product.active, featured: product.featured,
    canManage: canManageOffer({ currentUserId: userId, currentRole, ownerModeActive, productOwnerId: product.created_by }),
  }));

  const operational = [
    { label: "Kampanie bez kontroli", value: safeCount(campaignsUnreviewed), href: "/admin/terminy-promocji", tone: "amber", detail: "Wymagają potwierdzenia aktualności" },
    { label: "Kampanie bez terminu", value: safeCount(campaignsUndated), href: "/admin/terminy-promocji", tone: "amber", detail: "Automat nie może ich wygasić" },
    { label: "Oferty bez weryfikacji", value: safeCount(merchantUnverified), href: "/admin/terminy-promocji", tone: "rose", detail: "Pozostałe sklepy i partnerzy" },
    { label: "IndexNow oczekujące", value: safeCount(indexPending), href: "/admin/widocznosc", tone: "blue", detail: "Adresy czekające na zgłoszenie" },
    { label: "Błędy IndexNow", value: safeCount(indexFailed), href: "/admin/widocznosc", tone: "rose", detail: "Nieudane próby do sprawdzenia" },
  ];
  const readError = operational.some((item) => item.value === null);
  const attentionCount = hiddenProducts + duplicateSummary.conflicts + operational.reduce((sum, item) => sum + (item.value ?? 0), 0);

  return (
    <main className="min-h-screen bg-[#f7f7f8] text-stone-900">
      <AdminHeader />
      <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-8 xl:px-8">
        {params.notice === "foreign-offer" && (
          <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4" role="status">
            <p className="text-sm font-black text-amber-950">Oferta jest chroniona</p>
            <p className="mt-1 text-sm text-amber-800">Możesz ją zobaczyć, ale nie możesz zmieniać danych ani linku afiliacyjnego.</p>
          </div>
        )}

        <AdminMobileDashboard displayName={displayName} currentRole={currentRole} ownerModeActive={ownerModeActive}
          totalProducts={products.length} activeProducts={activeProducts} hiddenProducts={hiddenProducts}
          featuredProducts={featuredProducts} totalClicks={totalClicks} todayClicks={todayClicks}
          duplicateConflicts={duplicateSummary.conflicts} recentProducts={recentProducts}
          clicks7d={dashboard.clicks7d} clicks30d={dashboard.clicks30d}
          clicksTrendPercent={dashboard.clicksTrendPercent}
          publishedOutfits={dashboard.publishedOutfits} readyDrafts={dashboard.readyDrafts}
          criticalAlerts={dashboard.criticalAlerts} productIssues={dashboard.productsWithIssues}
          recommendedAction={dashboard.report.recommendedAction}
          recommendedHref={currentRole === "owner" ? dashboard.report.recommendedHref : "/admin/stylizacje"}
          topProducts={dashboard.topProducts.slice(0, 3)}
          recentOutfits={dashboard.recentOutfits.slice(0, 3)} />

        <div className="hidden lg:block">
          <section className="admin-desktop-workspace-hero overflow-hidden rounded-[30px] bg-stone-950 p-7 text-white 2xl:p-9" aria-labelledby="dashboard-title">
            <div className="grid gap-8 xl:grid-cols-[minmax(0,1.25fr)_minmax(320px,.75fr)] xl:items-end">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${attentionCount > 0 ? "bg-amber-400" : "bg-emerald-400"}`} />
                  <p className="text-[11px] font-black uppercase tracking-[.16em] text-stone-300">
                    {attentionCount > 0 ? `${attentionCount} elementów wymaga uwagi` : "System działa prawidłowo"}
                  </p>
                </div>
                <h1 id="dashboard-title" className="mt-4 text-[clamp(2rem,4vw,3.8rem)] font-black leading-[.98] tracking-[-.06em]">Dzień dobry, {displayName}</h1>
                <p className="mt-4 max-w-2xl text-sm leading-7 text-stone-300">{dashboard.report.recommendedAction} Kliknięcia to zainteresowanie, nie zakup — przychód sprawdzisz w panelu afiliacyjnym.</p>
                <div className="mt-6 flex flex-wrap gap-3">
                  {currentRole === "owner" && <Link href="/admin/autopilot" className="inline-flex min-h-12 items-center rounded-2xl bg-white px-5 text-sm font-black text-stone-950">Otwórz Autopilota →</Link>}
                  <Link href="/admin/nowa-oferta" className="inline-flex min-h-12 items-center rounded-2xl bg-rose-600 px-5 text-sm font-black text-white">+ Dodaj ofertę</Link>
                  <a href="#admin-offers" className="inline-flex min-h-12 items-center rounded-2xl border border-white/20 px-5 text-sm font-black text-white">Przejdź do katalogu</a>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <HeroMetric label="Kliknięcia dzisiaj" value={todayClicks} />
                <HeroMetric label="Kliknięcia 7 dni" value={dashboard.clicks7d} />
                <HeroMetric label="Kliknięcia 30 dni" value={dashboard.clicks30d} />
                <HeroMetric label="Do zrobienia" value={dashboard.todoCount} accent={dashboard.todoCount > 0} />
              </div>
            </div>
          </section>

          {readError && <div role="alert" className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-900">Nie udało się odczytać części danych operacyjnych. Symbol „—” nie oznacza zera.</div>}

          <section aria-labelledby="desktop-tasks" className="mt-7">
            <div className="flex items-end justify-between gap-4">
              <div><p className="text-[11px] font-black uppercase tracking-[.14em] text-rose-700">Priorytety</p><h2 id="desktop-tasks" className="mt-1 text-2xl font-black tracking-tight">Co wymaga decyzji</h2></div>
              {currentRole === "owner" && <Link href="/admin/autopilot" className="text-sm font-black text-rose-700">Pełna diagnostyka →</Link>}
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
              <ActionCard title="Ukryte oferty" value={hiddenProducts} detail="Sprawdź przed publikacją" href="/admin?view=hidden#admin-offers" important />
              <ActionCard title="Konflikty produktów" value={duplicateSummary.conflicts} detail="Możliwe duplikaty w katalogu" href="#admin-duplicate-review" important />
              {operational.slice(0, 2).map((item) => <ActionCard key={item.label} title={item.label} value={item.value} detail={item.detail} href={item.href} important />)}
            </div>
          </section>

          <section aria-labelledby="desktop-kpis" className="mt-8">
            <div className="flex items-end justify-between gap-4"><div><p className="text-[11px] font-black uppercase tracking-[.14em] text-rose-700">Kondycja serwisu</p><h2 id="desktop-kpis" className="mt-1 text-2xl font-black tracking-tight">Przegląd operacyjny</h2></div><Link href="/admin/statystyki" className="text-sm font-black text-rose-700">Pełne statystyki →</Link></div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
              <StatCard title="Kliknięcia dziś" value={todayClicks} />
              <StatCard title="Kliknięcia 7 dni" value={dashboard.clicks7d} />
              <StatCard title="Kliknięcia 30 dni" value={dashboard.clicks30d} />
              <StatCard title="Stylizacje opublikowane" value={dashboard.publishedOutfits} />
              <StatCard title="Szkice gotowe" value={dashboard.readyDrafts} />
              <StatCard title="Aktywne produkty" value={activeProducts} />
            </div>
          </section>

          <section className="mt-8 grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
            <div className="rounded-[26px] border border-stone-200 bg-white p-6 shadow-sm">
              <p className="text-[11px] font-black uppercase tracking-[.14em] text-rose-700">System</p><h2 className="mt-1 text-xl font-black">Stan usług i automatyzacji</h2>
              <div className="mt-5 divide-y divide-stone-100">
                {operational.slice(2).map((item) => <SystemRow key={item.label} {...item} />)}
              </div>
            </div>
            <div className="rounded-[26px] border border-stone-200 bg-white p-6 shadow-sm">
              <p className="text-[11px] font-black uppercase tracking-[.14em] text-rose-700">Szybkie działania</p><h2 className="mt-1 text-xl font-black">Najczęstsze narzędzia</h2>
              <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
                <QuickAction href="/admin/stylizacje" title="Kreator stylizacji" description="Buduj i publikuj gotowe zestawy" />
                <QuickAction href="/admin/generator-stylizacji" title="Generator stylizacji" description="Automatyczne propozycje jednym kliknięciem" />
                <QuickAction href="/admin/centrum-automatyzacji" title="Centrum automatyzacji" description="Kontrola cen, kolejka publikacji, audyt katalogu" />
                <QuickAction href="/admin/promocje-shein" title="Promocje SHEIN" description="Kampanie, kody i terminy" />
                <QuickAction href="/admin/seo" title="Kontrola SEO" description="Jakość opisów i kart produktów" />
                <QuickAction href="/admin/social" title="Social Media" description="Materiały do publikacji" />
              </div>
            </div>
          </section>

          {dashboardDataError && <div role="alert" className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-900">Nie udało się odczytać kliknięć lub stylizacji — liczby dashboardu mogą być niepełne.</div>}

          <section aria-labelledby="desktop-top" className="mt-8 grid gap-5 xl:grid-cols-2">
            <div className="rounded-[26px] border border-stone-200 bg-white p-6 shadow-sm">
              <p className="text-[11px] font-black uppercase tracking-[.14em] text-rose-700">Co klika</p>
              <h2 id="desktop-top" className="mt-1 text-xl font-black">Top klikane produkty (30 dni)</h2>
              {dashboard.topProducts.length > 0 ? (
                <ol className="mt-4 divide-y divide-stone-100">
                  {dashboard.topProducts.map((item, index) => (
                    <li key={item.productId} className="flex items-center gap-3 py-3">
                      <span className="w-6 text-sm font-black text-stone-400">{index + 1}.</span>
                      {item.image && <img src={item.image} alt="" loading="lazy" className="h-12 w-10 rounded-lg object-cover" />}
                      <span className="min-w-0 flex-1"><strong className="block truncate text-sm font-black">{item.name}</strong>
                      <small className="text-xs text-stone-500">{item.clicks7d} kliknięć w 7 dni{item.active ? "" : " · nieaktywny"}</small></span>
                      <b className="text-lg">{item.clicks30d}</b>
                      <Link href={`/admin/edytuj/${item.productId}`} className="text-sm font-black text-rose-700">Edytuj</Link>
                    </li>
                  ))}
                </ol>
              ) : <p className="mt-4 text-sm leading-6 text-stone-500">Brak kliknięć w ostatnich 30 dniach. Wygeneruj stylizację i opublikuj post social, żeby ruszyć ruch.</p>}
              {dashboard.topOutfits.length > 0 && (
                <p className="mt-4 text-xs leading-5 text-stone-500">Najlepsza stylizacja: <strong className="text-stone-800">{dashboard.topOutfits[0].title}</strong> — {dashboard.topOutfits[0].clicks30d} kliknięć z zestawu (łącznie {dashboard.outfitClicks30d} ze stylizacji, {dashboard.productClicks30d} bezpośrednio z produktów).</p>
              )}
            </div>
            <div className="rounded-[26px] border border-stone-200 bg-white p-6 shadow-sm">
              <p className="text-[11px] font-black uppercase tracking-[.14em] text-rose-700">Do zrobienia</p>
              <h2 className="mt-1 text-xl font-black">Decyzje na dziś</h2>
              <div className="mt-4 space-y-2">
                <TodoRow label="Krytyczne alerty cenowe" value={dashboard.criticalAlerts} href="/admin/centrum-automatyzacji" />
                <TodoRow label="Szkice gotowe do publikacji" value={dashboard.readyDrafts} href="/admin/centrum-automatyzacji" />
                <TodoRow label="Produkty z brakami w katalogu" value={dashboard.productsWithIssues} href="/admin/centrum-automatyzacji" />
                <TodoRow label="Ostrzeżenia cenowe" value={dashboard.warningAlerts} href="/admin/centrum-automatyzacji" />
              </div>
              <h3 className="mt-6 text-sm font-black">Ostatnie stylizacje</h3>
              {dashboard.recentOutfits.length > 0 ? (
                <ul className="mt-2 divide-y divide-stone-100">
                  {dashboard.recentOutfits.map((outfit) => (
                    <li key={outfit.id} className="flex items-center gap-3 py-2.5">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${outfit.published ? "bg-emerald-500" : "bg-amber-500"}`} />
                      <span className="min-w-0 flex-1 truncate text-sm font-bold">{outfit.title}</span>
                      <small className="shrink-0 text-xs text-stone-500">{outfit.published ? "opublikowana" : "szkic"} · do {outfit.maxBudget} zł</small>
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2 text-sm text-stone-500">Brak stylizacji — zacznij od generatora.</p>}
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href="/admin/generator-stylizacji" className="inline-flex min-h-11 items-center rounded-xl bg-rose-600 px-4 text-sm font-black text-white">Generuj stylizację</Link>
                <Link href="/admin/centrum-automatyzacji" className="inline-flex min-h-11 items-center rounded-xl border border-stone-200 px-4 text-sm font-black">Centrum automatyzacji</Link>
                <Link href="/admin/statystyki" className="inline-flex min-h-11 items-center rounded-xl border border-stone-200 px-4 text-sm font-black">Statystyki kliknięć</Link>
              </div>
            </div>
          </section>

          <section id="admin-duplicate-review" className="mt-8 scroll-mt-28" aria-label="Kontrola jakości katalogu">
            <div className="flex items-end justify-between gap-4"><div><p className="text-[11px] font-black uppercase tracking-[.14em] text-rose-700">Jakość danych</p><h2 className="mt-1 text-2xl font-black tracking-tight">Ochrona katalogu</h2></div><span className="text-sm text-stone-500">Tożsamość produktów i duplikaty</span></div>
            <DuplicateProtectionStatus initialSummary={duplicateSummary} />
          </section>
        </div>

        <div id="admin-offers" className="scroll-mt-24">
          <AdminProductList key={requestedView} initialStatus={requestedView} products={products}
            currentUserId={userId} currentRole={currentRole} ownerModeActive={ownerModeActive} teamMembers={teamMembers} />
        </div>
      </div>
    </main>
  );
}

function HeroMetric({ label, value, accent = false }: { label: string; value: number; accent?: boolean }) {
  return <div className={`rounded-2xl border p-4 ${accent ? "border-amber-300/40 bg-amber-300/10" : "border-white/10 bg-white/[.06]"}`}><p className="text-[11px] font-bold text-stone-400">{label}</p><p className="mt-1 text-3xl font-black tracking-[-.05em] text-white">{value.toLocaleString("pl-PL")}</p></div>;
}
function StatCard({ title, value }: { title: string; value: number }) {
  return <div className="rounded-[20px] border border-stone-200 bg-white p-5 shadow-sm"><p className="text-3xl font-black tracking-[-.05em] text-stone-950">{value.toLocaleString("pl-PL")}</p><p className="mt-2 text-sm font-black text-stone-600">{title}</p></div>;
}
function ActionCard({ title, value, detail, href, important }: { title: string; value: number | null; detail: string; href: string; important?: boolean }) {
  const active = value !== null && value > 0;
  return <Link href={href} className={`group rounded-[22px] border p-5 transition hover:-translate-y-0.5 hover:shadow-md ${active && important ? "border-amber-200 bg-amber-50" : "border-stone-200 bg-white"}`}><div className="flex items-start justify-between"><span className={`h-2.5 w-2.5 rounded-full ${active ? "bg-amber-500" : value === null ? "bg-stone-300" : "bg-emerald-500"}`} /><span className="text-stone-400 transition group-hover:translate-x-1">→</span></div><p className="mt-4 text-3xl font-black tracking-[-.05em]">{value === null ? "—" : value.toLocaleString("pl-PL")}</p><h3 className="mt-2 text-sm font-black">{title}</h3><p className="mt-1 text-xs leading-5 text-stone-500">{detail}</p></Link>;
}
function SystemRow({ label, value, detail, href }: { label: string; value: number | null; detail: string; href: string; tone: string }) {
  return <Link href={href} className="flex min-h-20 items-center gap-4 py-4"><span className={`h-3 w-3 rounded-full ${value === null ? "bg-stone-300" : value > 0 ? "bg-amber-500" : "bg-emerald-500"}`} /><span className="min-w-0 flex-1"><strong className="block text-sm font-black">{label}</strong><small className="mt-1 block text-xs text-stone-500">{detail}</small></span><b className="text-lg">{value === null ? "—" : value}</b><span className="text-stone-400">›</span></Link>;
}
function TodoRow({ label, value, href }: { label: string; value: number; href: string }) {
  return <Link href={href} className={`flex min-h-14 items-center gap-3 rounded-2xl border px-4 ${value > 0 ? "border-amber-200 bg-amber-50" : "border-stone-200"}`}><span className={`h-2.5 w-2.5 rounded-full ${value > 0 ? "bg-amber-500" : "bg-emerald-500"}`} /><span className="flex-1 text-sm font-black">{label}</span><b className="text-lg">{value}</b><span className="text-stone-400">›</span></Link>;
}
function QuickAction({ href, title, description }: { href: string; title: string; description: string }) {
  return <Link href={href} className="group flex min-h-20 items-center rounded-2xl border border-stone-200 px-4 transition hover:border-rose-200 hover:bg-rose-50/40"><span><strong className="block text-sm font-black">{title}</strong><small className="mt-1 block text-xs text-stone-500">{description}</small></span><span className="ml-auto text-rose-700 transition group-hover:translate-x-1">→</span></Link>;
}