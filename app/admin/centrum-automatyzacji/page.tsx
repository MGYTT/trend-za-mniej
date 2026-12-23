import { redirect } from "next/navigation";
import Link from "next/link";
import AdminHeader from "@/components/admin/AdminHeader";
import AdminAutomationCenter from "@/components/admin/AdminAutomationCenter";
import { createClient } from "@/lib/supabase/server";
import { SHEIN_PROMOTIONS, SHEIN_PROMOTIONS_UPDATED_AT } from "@/lib/shein-promotions";
import { getSiteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function AdminAutomationCenterPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: admin } = await supabase.from("admins")
    .select("role").eq("user_id", userId).maybeSingle();

  if (!admin) redirect("/login");

  if (admin.role !== "owner") {
    return (
      <main className="min-h-screen bg-[#f7f7f8] text-stone-950">
        <AdminHeader />
        <div className="mx-auto max-w-4xl px-5 py-12">
          <h1 className="text-2xl font-black">Centrum automatyzacji</h1>
          <p className="mt-3 max-w-xl text-sm leading-7 text-stone-600">
            Kontrolą cen, kolejką publikacji i audytem katalogu zarządza właściciel serwisu.
          </p>
          <Link href="/admin" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-stone-900 px-5 text-sm font-bold text-white">
            Wróć do panelu
          </Link>
        </div>
      </main>
    );
  }

  const [productsResult, outfitsResult] = await Promise.all([
    supabase.from("products")
      .select("id,slug,name,category,price,image_url,affiliate_url,active,featured")
      .order("created_at", { ascending: false }),
    supabase.from("editorial_outfits")
      .select("id,slug,title,occasion,style,intro,product_ids,max_budget,published,created_at,updated_at")
      .order("updated_at", { ascending: false }),
  ]);

  return (
    <main className="min-h-screen bg-[#f7f7f8] pb-28 text-stone-950 lg:pb-8">
      <AdminHeader />
      <div className="mx-auto max-w-7xl px-5 pb-10 pt-7 sm:px-8 sm:pt-10">
        <nav aria-label="Okruszki administratora" className="text-xs font-bold text-stone-500">
          <Link href="/admin" className="hover:text-rose-700">Panel</Link>
          <span className="mx-2" aria-hidden="true">/</span>
          <span className="text-rose-700">Centrum automatyzacji</span>
        </nav>
        <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-rose-700">Trend Admin</p>
            <h1 className="mt-2 text-[clamp(1.9rem,6vw,2.8rem)] font-black tracking-[-0.05em]">
              Centrum automatyzacji
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-stone-600">
              Kontrola cen stylizacji, kolejka publikacji, audyt produktów i gotowe posty
              social w jednym miejscu. System wykrywa problemy sam — Ty zatwierdzasz
              jednym kliknięciem, także z telefonu.
            </p>
          </div>
          <Link href="/admin/generator-stylizacji"
            className="inline-flex min-h-11 items-center rounded-xl border border-rose-200 bg-white px-5 text-sm font-black text-rose-700">
            Generator stylizacji
          </Link>
        </div>
        {productsResult.error || outfitsResult.error ? (
          <div role="alert" className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-5 py-6 text-sm font-bold text-red-900">
            Nie udało się pobrać katalogu lub stylizacji. Odśwież stronę lub skontaktuj się z administratorem bazy.
          </div>
        ) : (
          <AdminAutomationCenter
            products={(productsResult.data ?? []).map((p) => ({
              id: p.id,
              slug: p.slug,
              name: p.name,
              category: p.category,
              price: Number(p.price),
              image: p.image_url,
              affiliateUrl: p.affiliate_url,
              active: Boolean(p.active),
              featured: Boolean(p.featured),
            }))}
            outfits={(outfitsResult.data ?? []).map((row) => ({
              id: row.id,
              slug: row.slug,
              title: row.title,
              occasion: row.occasion,
              style: row.style,
              intro: row.intro,
              productIds: (row.product_ids ?? []) as string[],
              maxBudget: Number(row.max_budget),
              published: Boolean(row.published),
              createdAt: row.created_at,
              updatedAt: row.updated_at,
            }))}
            promotionsUpdatedAt={SHEIN_PROMOTIONS_UPDATED_AT}
            promotionsCount={SHEIN_PROMOTIONS.length}
            siteUrl={getSiteUrl()}
          />
        )}
      </div>
    </main>
  );
}
