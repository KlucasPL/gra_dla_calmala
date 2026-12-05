# Pan Kleks i Stalowy Sen

Przeglądarkowa gra RPG po polsku, inspirowana pierwszoosobowymi dungeon crawlerami z lat 90. Pan Kleks wyrusza pod Akademię, zbiera drużynę z postaci z bajek i odkrywa, dlaczego w lochach zaroiło się od maszyn.

## Jak zagrać

Otwórz `index.html` w przeglądarce. Nie trzeba instalować zależności ani uruchamiać serwera. Na ekranie dotykowym użyj przycisków gry.

| Klawisze | Działanie |
|---|---|
| `↑` / `W`, `↓` / `S` | Krok w przód lub w tył |
| `←` / `A`, `→` / `D` | Obrót w lewo lub w prawo |
| `E` | Zbadaj pomieszczenie / wejdź w interakcję |
| `Q` | Wyślij oko na zwiad poza walką (1 MP) |
| `1`, `2`, `3`, `4` | Atak, czar, przedmiot, odwrót |

Wskazówki znajdziesz w dzienniku i pod aktualnym celem. Zbadaj pomieszczenia, żeby nie przeoczyć towarzyszy i wyposażenia. Jeżeli drużyna przegra, rozpocznij nową grę przyciskiem restartu.

Skrzynie w Piwnicy Piegów, Archiwum Zaginionych Bajek i Skarbcu Guzików otwierasz przez `E`. Każdą można opróżnić raz na rozgrywkę. Kliknij miksturę, eliksir lub zwój w ekwipunku, żeby go użyć.

## Pierwowzór

Wygląd Ambrożego Kleksa i pomysł wysyłania oka w koszyczku pod balonem pochodzą z [*Akademii pana Kleksa* Jana Brzechwy](https://lekturalni.pl/lektury/akademia-pana-kleksa/czytaj). Zużywanie many, piegowa iskra i laser to mechaniki wymyślone na potrzeby gry.

Wielki Elektronik i kula, którą kontroluje energię, nawiązują do filmu [*Wyspa Wynalazców*, drugiej części *Podróży pana Kleksa*](https://festiwalgdynia.pl/edycja/1986/filmy/wyspa-wynalazcow-cz-ii-filmu-podroze-pana-kleksa--1000001708). Filmowego Elektronika gra Henryk Bista. Robot strzegący kuli w podziemiach Akademii to autorski dodatek, nie wygląd Elektronika.

## Testy

`node --test` uruchamia testy silnika oraz test otwarcia gry w Chromium. Do testów potrzebny jest Node.js 22+ i Chromium w `PATH` (lub ścieżka ustawiona przez `CHROMIUM`). Gra nie wymaga Node.js.

## GitHub Pages

W ustawieniach repozytorium wybierz **Settings → Pages → Build and deployment → Source → GitHub Actions**. Workflow `Publish game to GitHub Pages` publikuje grę po każdym pushu do `main`; można go też uruchomić ręcznie z zakładki **Actions**. Po udanym wdrożeniu gra będzie dostępna pod adresem <https://klucaspl.github.io/gra_dla_calmala/>.
