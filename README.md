# 🎯 Dart – licznik wyników (PWA)

Aplikacja webowa do liczenia wyników w darta. Działa na iPhonie i Androidzie, także offline.

## Co umie (v0.4.2)
- Gracze i ich statystyki: średnia z 3 lotek, pierwsze 9, 180/140+/100+, najwyższy finisz, najlepszy leg, forma, najczęstsze sumy.
- Gry 501 / 301 / 101, sety i legi, kończenie na double (lub bez).
- **Shanghai** (1–7 albo 1–20): wpisujesz każdą lotkę (pudło / S / D / T), SHANGHAI wykrywany automatycznie.
- **Trening double – dookoła tarczy**: D1 → D20 → Bull, wynik to liczba lotek; statystyka skuteczności na każdy double.
- Wpisywanie sumy z klawiatury albo jednym tapem z szybkich przycisków. Przyciski uczą się najczęstszych sum gracza.
- Podgląd przed zatwierdzeniem: po wpisaniu sumy widać, ile zostanie (albo „FURA” / „KONIEC LEGA”).
- Przycisk **POZOSTAŁO**: wpisz, ile zostało (np. 32), a aplikacja sama policzy rzuconą sumę.
- Na kartach graczy średnia meczu / średnia bieżącego lega (np. ⌀ 63.40 / 81.00).
- Przycisk **NO SCORE** (fura) – aktywny, gdy graczowi zostało mniej niż 180.
- Lektor (do wyłączenia w Ustawieniach albo ikoną 🔊 w grze): odczytuje rzuconą sumę, a gdy następnemu graczowi zostało 170 lub mniej – „Pozostało 81, Mateusz. Triple 19, double 12.”
- Podpowiedzi zakończeń (np. 170 → T20 T20 Bull) widoczne na kartach wszystkich graczy.
- Cofanie rzutu (także po zakończonym meczu), rewanż.
- Ekran nie gaśnie w trakcie gry. Kopia danych: eksport/import pliku JSON.

## Instalacja na telefonie
Aplikacja musi być hostowana pod adresem **https** (wymaga tego tryb offline). Najprościej przez GitHub Pages:

1. Załóż repozytorium na GitHubie (np. `dart`) i wrzuć do niego zawartość tego folderu.
2. Settings → Pages → Source: *Deploy from a branch*, gałąź `main`, folder `/ (root)`.
3. Po minucie aplikacja będzie dostępna pod adresem `https://<twoj-login>.github.io/dart/`.

**iPhone:** otwórz adres w **Safari** → przycisk Udostępnij → „Do ekranu początkowego”.
**Samsung:** otwórz adres w **Chrome** → menu ⋮ → „Dodaj do ekranu głównego” / „Zainstaluj aplikację”.

## Aktualizacje
Po zmianie plików podbij `VERSION` w `sw.js` i wgraj pliki na nowo. Telefon pobierze nową wersję przy następnym uruchomieniu z internetem.

## Test lokalny na komputerze
```
python -m http.server 8765 --directory .
```
i otwórz http://localhost:8765
