# 🎯 Dart – licznik wyników (PWA)

Aplikacja webowa do liczenia wyników w darta. Działa na iPhonie i Androidzie, offline, z wpisywaniem wyników głosem po polsku.

## Co umie (v0.1)
- Gracze i ich statystyki: średnia z 3 lotek, pierwsze 9, 180/140+/100+, najwyższy finisz, najlepszy leg, forma, najczęstsze sumy.
- Gry 501 / 301 / 101, sety i legi, kończenie na double (lub bez).
- Wpisywanie sumy z klawiatury albo jednym tapem z szybkich przycisków. Przyciski uczą się najczęstszych sum gracza.
- **Głos po polsku**: „sto czterdzieści”, „sześćdziesiąt”, „zero”, „maks” (180), „cofnij”, „stop”.
  Tryb ciągłego nasłuchu (w Ustawieniach) – mówisz kolejne wyniki bez dotykania telefonu.
- Odczytywanie wyniku na głos („140. Zostaje 361”), podpowiedzi zakończeń (np. 170 → T20 T20 Bull).
- Przerzut (bust), cofanie rzutu (także po zakończonym meczu), rewanż.
- Ekran nie gaśnie w trakcie gry. Kopia danych: eksport/import pliku JSON.

## Instalacja na telefonie
Aplikacja musi być hostowana pod adresem **https** (wymagają tego mikrofon i tryb offline). Najprościej przez GitHub Pages:

1. Załóż repozytorium na GitHubie (np. `dart`) i wrzuć do niego zawartość tego folderu.
2. Settings → Pages → Source: *Deploy from a branch*, gałąź `main`, folder `/ (root)`.
3. Po minucie aplikacja będzie dostępna pod adresem `https://<twoj-login>.github.io/dart/`.

**iPhone:** otwórz adres w **Safari** → przycisk Udostępnij → „Do ekranu początkowego”.
**Samsung:** otwórz adres w **Chrome** → menu ⋮ → „Dodaj do ekranu głównego” / „Zainstaluj aplikację”.

Przy pierwszym użyciu mikrofonu telefon zapyta o zgodę. Na iPhonie musi być włączone dyktowanie
(Ustawienia → Ogólne → Klawiatura → Włącz dyktowanie).

## Aktualizacje
Po zmianie plików podbij `VERSION` w `sw.js` i wgraj pliki na nowo. Telefon pobierze nową wersję przy następnym uruchomieniu z internetem.

## Test lokalny na komputerze
```
python -m http.server 8765 --directory .
```
i otwórz http://localhost:8765
