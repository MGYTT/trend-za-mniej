# Generator stylizacji

Automatyczne propozycje gotowych stylizacji w panelu admina:
**Panel → Generator stylizacji** (`/admin/generator-stylizacji`), dostępne
też z menu mobilnego („Więcej”) i szybkich działań na pulpicie.

## Jak używać (telefon)

1. Wybierz styl (streetwear / casual / do pracy / weekend / elegancki / dowolny),
   limit (100 / 150 / 200 zł albo mieszany) i liczbę propozycji.
2. Kliknij **„Generuj propozycje”**.
3. Przy każdej karcie widzisz zdjęcia, produkty, ceny, sumę, zapas do limitu,
   ocenę jakości 0–100, powody oceny i ostrzeżenia.
4. **„Publikuj”** zapisuje stylizację jako opublikowaną (widoczna na
   `/stylizacje/<slug>`), **„Szkic”** zapisuje bez publikacji (dokończysz
   w Kreatorze stylizacji), **„Odrzuć”** usuwa propozycję i nie pokazuje
   tego samego zestawu przy kolejnym generowaniu w tej sesji.
5. **„Inne propozycje ↻”** regeneruje zestaw propozycji.

Nic nie publikuje się automatycznie — każda stylizacja wymaga kliknięcia
właściciela. Zapis idzie przez istniejące `POST /api/admin/outfits`
(autoryzacja owner, walidacja i przeliczenie cen po stronie serwera)
do tabeli `editorial_outfits`. **Nie jest potrzebna żadna migracja SQL.**

## Jak działa generator (`lib/outfit-generator.ts`)

- Bierze tylko aktywne produkty z poprawną ceną, zdjęciem i linkiem afiliacyjnym.
- Łączy: góra + dół, góra + dół + dodatek/obuwie/torebka,
  góra + dół + okrycie, sukienka + obuwie/torebka, sukienka + okrycie.
- Limity 100/150/200 zł z zapasem bezpieczeństwa min. 3 zł i 3% limitu,
  żeby mała zmiana ceny u sprzedawcy nie przekroczyła deklarowanego budżetu.
- Scoring: kompletność zestawu, spójność kolorów (rozpoznawane z nazw
  produktów; neutralna baza + maks. jeden mocny akcent), dopasowanie do
  stylu, wykorzystanie budżetu, różnorodność względem istniejących
  stylizacji. Zestawy z oceną poniżej 55/100 są odrzucane.
- Unika powtórek: identycznych zestawów produktów co istniejące stylizacje
  i kolizji slugów; ten sam produkt występuje maks. w 2 propozycjach naraz.
- Generuje gotowy szkic: nazwę, slug, okazję, styl, opis, wskazówkę,
  dwa powody „dlaczego działa”, informację o wyłączeniach oraz propozycję
  SEO title/description (SEO jest podglądem w szkicu; publiczna strona
  stylizacji buduje metadata z tytułu i opisu jak dotychczas).

## Ograniczenia jakości danych

- Kolor i styl są rozpoznawane z **nazw produktów i kategorii** — im lepsze
  nazwy (kolor, fason) i poprawne kategorie w katalogu, tym lepsze propozycje.
  Gdy koloru nie da się rozpoznać, karta pokazuje ostrzeżenie.
- Ceny pochodzą z katalogu Trend za Mniej, nie ze sklepu w czasie rzeczywistym;
  przed publikacją warto zweryfikować cenę i dostępność u sprzedawcy
  (zgodnie z audytem afiliacji, issue #9).
- Generator nie sprawdza rozmiarów, składu ani dostępności wariantów.

## Testy

`npm run test:outfit-generator` — testy jednostkowe generatora
(limity i zapas, odrzucenia, walidacja szkiców istniejącym walidatorem
serwera, brak powtórek, determinizm seeda). Test jest też podpięty
do `npm run build`.
