# Centrum automatyzacji

Jedno miejsce w panelu admina do kontroli cen, publikacji i jakości katalogu:
**Panel → Centrum automatyzacji** (`/admin/centrum-automatyzacji`), dostępne
też z menu mobilnego („Więcej”), szybkich działań na pulpicie i dashboardu
mobilnego. Tylko właściciel (owner), jak Generator stylizacji.

## Jak używać (telefon)

1. Otwórz **Centrum automatyzacji** — na górze widzisz raport na dziś:
   alerty krytyczne, ostrzeżenia cenowe, szkice gotowe do publikacji,
   opublikowane stylizacje i produkty z problemami oraz jedną rekomendowaną
   akcję na dziś.
2. **Kontrola cen i stylizacji** — lista alertów posortowana od
   najpoważniejszych. Przy opublikowanej stylizacji z problemem kliknij
   **„Ukryj stylizację”**, albo przejdź do edycji / generatora po zamiennik.
3. **Kolejka publikacji** — szkice z proponowanym planem 1 dziennie.
   **„Publikuj teraz”** publikuje jednym kliknięciem; zablokowane szkice
   pokazują powody (przekroczony limit, nieaktywny produkt).
4. **Audyt produktów** — liczniki braków (zdjęcie, cena, link, kategoria,
   nieaktywne, podejrzana cena) i lista z przyciskami **„Edytuj”**.
   Osobno sygnalizowany jest przeterminowany przegląd kampanii SHEIN
   (ponad 30 dni).
5. **Gotowe posty social** — dla każdej opublikowanej stylizacji opis posta
   z produktami, sumą, linkiem, hashtagami i oznaczeniem afiliacyjnym.
   **„Kopiuj post”** i wklejasz gdzie chcesz.

## Co system robi sam, a co wymaga kliknięcia

Sam wykrywa i liczy: sumy stylizacji względem limitów `max_budget`
(100/150/200 zł), mały zapas do limitu (poniżej min. 3 zł i 3% limitu),
nieaktywne i usunięte produkty w zestawach, braki danych w katalogu,
gotowość szkiców do publikacji i treść postów social.

**Nic nie zmienia się bez kliknięcia właściciela**: publikacja i ukrywanie
idą przez istniejące `PATCH /api/admin/outfits` (autoryzacja owner,
walidacja po stronie serwera). Ukrycie działa zawsze, także dla zestawu
z nieaktywym produktem albo ponad limitem; publikacja jest blokowana,
gdy produkt jest nieaktywny/usunięty/bez ceny albo suma przekracza limit.

## Ograniczenia

- Ceny pochodzą z katalogu Trend za Mniej, nie ze sklepu w czasie
  rzeczywistym — alert oznacza ryzyko względem zapisanej ceny; przed
  publikacją warto zweryfikować ofertę u sprzedawcy (issue #9).
- Schemat bazy nie ma daty publikacji, więc kolejka jest propozycją planu
  (1 dziennie) z ręcznym zatwierdzaniem, a nie automatyczną publikacją
  o czasie. **Nie jest potrzebna żadna migracja SQL.**
- Opublikowana stylizacja, która przekroczy limit albo straci aktywny
  produkt, jest już dziś automatycznie pomijana na stronie publicznej
  (`managedOutfitConfig`) — centrum pokazuje to jako alert krytyczny,
  żeby dało się ją naprawić albo formalnie ukryć.
- Posty social są tylko do kopiowania; nie ma auto-publikacji w socialach.

## Testy

`npm run test:automation-center` — testy jednostkowe logiki centrum
(alerty cenowe, audyt produktów, kolejka publikacji, raport dzienny,
posty social, przeterminowanie kampanii, owner-gating i linki nawigacji).
Test jest też podpięty do `npm run build`.
