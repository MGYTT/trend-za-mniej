# Panel administratora (/admin)

Główna strona panelu to centrum dowodzenia właściciela — ma w 10 sekund
odpowiedzieć: co dziś zrobić, co klika i co wymaga decyzji. Działa tak samo
na telefonie (widok mobilny) i desktopie; katalog ofert i wszystkie dotychczasowe
akcje zostają poniżej dashboardu.

## Co pokazuje

- **Na dziś** — jedna rekomendowana akcja z logiki Centrum automatyzacji
  (krytyczne alerty → gotowy szkic → ostrzeżenia cenowe → braki katalogu →
  generowanie nowych stylizacji).
- **KPI kliknięć** — kliknięcia afiliacyjne `/go` dziś / 7 dni / 30 dni,
  trend 7 dni vs poprzednie 7 dni. Kliknięcie to zainteresowanie, nie zakup;
  przychód i prowizje sprawdza się w panelu sieci afiliacyjnej.
- **Top klikane produkty i stylizacje (30 dni)** — z linkami do edycji produktu.
  Kliknięcia ze stylizacji są rozpoznawane po `outfit_slug`, pozostałe jako
  bezpośrednie z produktu.
- **Do zrobienia** — krytyczne alerty cenowe, szkice gotowe do publikacji,
  produkty z brakami, ostrzeżenia cenowe; wszystko prowadzi do
  `/admin/centrum-automatyzacji`.
- **Ostatnie stylizacje** (opublikowane i szkice) oraz ostatnie oferty.
- Szybkie akcje: generator stylizacji, Centrum automatyzacji, dodawanie oferty,
  kreator stylizacji, statystyki, promocje SHEIN, social.

## Skąd dane

| Dane | Źródło |
| --- | --- |
| Kliknięcia | `affiliate_clicks` (`product_id`, `source`, `outfit_slug`, `created_at`), zapisywane przez `/go/[id]`; dashboard czyta ostatnie 30 dni (limit 10 000 wierszy) |
| Stylizacje, alerty, kolejka | `editorial_outfits` + logika `lib/automation-center.ts` |
| Produkty, braki katalogu | `products` + audyt z `lib/automation-center.ts` |
| Agregacja | czysta funkcja `buildAdminDashboard` w `lib/admin-dashboard.ts` (testy: `npm run test:admin-dashboard`) |

Bez migracji SQL — wykorzystany istniejący schemat. Ceny w alertach pochodzą
z katalogu, nie ze sklepu na żywo.
