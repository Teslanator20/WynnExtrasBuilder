# Design System — „Aether" (Wynncraft-Identität, düster-mystisch, clean)

Zielsystem für das Redesign. Ersetzt „AuroraUI" (Teal/Cyan) und die veraltete „PurpleUI"-Doku.
Register: **product** — eine cleane, moderne Website. Der Wynn-Charakter kommt aus Palette (Violett-Dunkel + Rarity-Farben), Item-Sprites und Tooltip-Stil — **nicht** aus Fantasy-Fonts, Ornamenten oder Lore-Sprache. Kein Roleplay.

## Theme

Ein einziges Dark Theme (kein Light Mode). Physische Szene: Spieler sitzt abends neben dem laufenden Spiel — tiefe Dunkelheit mit violettem Unterton statt reinem Schwarz, damit die Fläche „mystisch" statt „OLED-leer" liest.

## Farben (OKLCH, mit Hex-Fallback)

### Flächen

| Token | OKLCH | ≈ Hex | Verwendung |
|---|---|---|---|
| `--bg-void` | `oklch(0.13 0.02 305)` | `#0D0A12` | Body-Hintergrund |
| `--bg-deep` | `oklch(0.17 0.025 305)` | `#161020` | Panels, Sidebar, Header |
| `--bg-raised` | `oklch(0.21 0.03 305)` | `#1E1729` | Cards, Inputs, Hover-Flächen |
| `--bg-overlay` | `oklch(0.24 0.035 305)` | `#251C33` | Dropdowns, Tooltips, Modals |
| `--border-subtle` | `oklch(0.32 0.03 305)` | `#3A2F4A` | Standard-1px-Border |
| `--border-strong` | `oklch(0.45 0.05 305)` | `#5C4A75` | Fokus-nahe Abgrenzung, aktive Panels |

Glass/Blur nur noch für Overlays (Tooltips, Modals) — nie als Default-Card-Material.

### Akzent & Bedeutung

| Token | OKLCH | ≈ Hex | Verwendung |
|---|---|---|---|
| `--aether` | `oklch(0.72 0.18 310)` | `#C77DFF` | Interaktiv: Links, aktive Tabs, Fokus-Ringe, Primary-Buttons. Einziger UI-Akzent. |
| `--aether-deep` | `oklch(0.45 0.22 310)` | `#7B2FBF` | Glows, Landing-Atmosphäre, Ornament |
| `--gold` | `oklch(0.80 0.12 85)` | `#DEC178` | Sparsame Highlights: Erfolgs-Momente, „Mythic gefunden", Ornament-Linien. Max. 1× pro Screen. |
| `--text-primary` | `oklch(0.95 0.01 305)` | `#F2EFF6` | Fließtext, Werte |
| `--text-secondary` | `oklch(0.75 0.02 305)` | `#B3ABC2` | Labels, Metadaten (AA-geprüft auf `--bg-raised`) |
| `--text-muted` | `oklch(0.65 0.02 305)` | `#948CA3` | Nur große/fette Schrift (≥3:1), nie Fließtext |

Verboten: Teal `#15E0BE`, Cyan `#22D3EE`, Landing-Blau — komplett ersetzen. Kein zweiter Deko-Akzent.

### Spielfarben (unverändert — das ist die geerbte Sprache)

- **Rarity:** mythic `#AA00AA` · fabled `#FF5555` · legendary `#55FFFF` · rare `#FF55FF` · unique `#FFFF55` · set `#55FF55` · normal `#AAAAAA` · crafted `#00AAAA` (aus `theme/colors.ts`, bleibt Quelle der Wahrheit). Rarity-Chips tragen immer den Namen als Text (Farbenblindheit).
- **Elemente:** earth/thunder/water/fire/air wie in `colors.ts`; in UI immer mit Icon, nie nur Farbe.
- **Status:** success `#4ADE80` · warning `#FFAA00` · error `#FF5555`.

## Typografie

| Rolle | Font | Regeln |
|---|---|---|
| UI, Body & Headlines | **Instrument Sans** | Eine Familie für alles (product register). Headlines über Gewicht (600/700) und Größe, keine Display-Font. Fixe rem-Skala, Ratio 1.2: 12 / 14 (Basis) / 17 / 20 / 24 / 29 px. |
| Zahlen/Daten | **IBM Plex Mono** | Schadenswerte, EHP, IDs, Stat-Rolls, Hash-Strings. `font-variant-numeric: tabular-nums`. |

Keine Fantasy-/Display-Font — der Charakter kommt aus Farbe und Inhalt. Inter wird vollständig ersetzt. Body-Zeilenlänge ≤ 75ch; Tabellen dürfen dichter.

## Komponenten (Vokabular — ersetzt GlassCard/PillButton-Welt)

- **`Panel`** — Standard-Container: `--bg-raised`, 1px `--border-subtle`, radius 10px, kein Blur, kein Glow. Ersetzt `GlassCard` überall in Tool-Screens.
- **`Button`** — rechteckig, radius 8px. Varianten: primary (`--aether`-Fläche, dunkler Text `#1A0E24`), secondary (Border + transparenter Grund), ghost, danger. Keine Pills mehr. Alle Zustände: default/hover/focus/active/disabled/loading.
- **`Input`** — `--bg-raised`, Fokus: 2px `--aether`-Ring (ersetzt Purple-Glow-Blur). Placeholder mind. 4.5:1.
- **`RarityChip`** — Rarity-Farbe als Text + getönter Hintergrund (Farbe · 12% Alpha), immer mit Namen.
- **`ItemTooltip`** — dunkelster Ton `--bg-overlay`, Item-Name in Rarity-Farbe, Lore-Zeilen kursiv `--text-secondary` — bewusst nah am Ingame-Tooltip.
- **`StatBar`** — Kernzahlen (DPS, EHP, Mana) in Plex Mono, groß, immer sichtbar (sticky im Builder).
- **Empty States** — erklären den nächsten Schritt und verlinken ihn („Noch kein Build — im Builder starten →"), nie nur „Empty".

## Layout & Navigation

- Nav-Gruppierung (12 Items → 5): **Builder** (Builder · Solver · Compare · Crafter · Custom) · **Items** (Atlas) · **Loot** (Loot Pool · Gambits · Leaderboard · TWP) · **Community** (Browse · Library) · **Profil**. Dropdowns per Klick, mobile als Sheet.
- Z-Index-Skala semantisch: dropdown 100 · sticky 200 · modal-backdrop 300 · modal 400 · toast 500 · tooltip 600.
- Responsive strukturell (Sidebar kollabiert, Tabellen scrollen horizontal mit fixierter Namensspalte), nicht über fluid type. Breakpoints: 375 / 768 / 1024 / 1440.

## Motion

- Tool-Screens: 150–250ms, `ease-out` (quart). Motion nur für Zustand: Hover, Fokus, Öffnen/Schließen, Laden (Skeletons statt Spinner).
- Landing: langsame Aether-Atmosphäre erlaubt (drifting Glow hinter dem Hero, Framer Motion vorhanden) — aber Inhalt ist ohne Animation vollständig sichtbar.
- Jede Animation mit `prefers-reduced-motion: reduce`-Alternative.
- Keine Layout-Property-Animationen (die `padding-left`-Transition in `index.css:188` fixen).

## Verbote (aus dem Audit, verbindlich)

- Keine `border-left`-Farbbalken als Card-Akzent (9 Vorkommen entfernen: LandingPage ×2, LibraryPage, RaidPoolView, ProfilePage, AspectsTab, RaidsTab, SolverEquipment, TwpPage).
- Kein Gradient-Text, keine Eyebrow-Kicker über jeder Section, kein Hero-Metric-Template.
- Kein Glass als Default, kein Blur auf Arbeitsflächen.
- Keine dritte Akzentfarbe. Gold ist Highlight, nicht Akzent.
