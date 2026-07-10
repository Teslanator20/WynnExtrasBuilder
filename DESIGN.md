# Design System — „Hearth" (warm, handwerklich, präzise)

Zielsystem seit Juli 2026. Ersetzt „Aether" (violett-schwarz) vollständig — davor „AuroraUI" (Teal) und „PurpleUI".
Register: **product** — eine authentische, hochwertige Website. Kein „AI-Dark-Glass"-Look: kein Violett-Akzent, kein Glassmorphism auf Arbeitsflächen, keine farbigen Glow-Schatten. Der Wynn-Charakter kommt aus dem Smaragd-Akzent (Emeralds = Währung des Spiels), den game-exakten Rarity-Farben, Item-Sprites und dem Tooltip-Stil — nicht aus Fantasy-Fonts oder Ornamenten.

## Theme

Dark (Default) + Light (Toggle). Dark ist warmes Charcoal — neutral-warm statt violett- oder blau-schwarz, damit die Fläche „Werkstatt am Abend" liest statt „OLED-leer". Light ist Papier + Tinte. Beide teilen denselben Smaragd-Akzent (im Light Mode dunkler für AA-Kontrast).

## Farben (Quelle der Wahrheit: `@theme` in `src/index.css` + `src/theme/colors.ts`)

### Flächen (Dark)

| Token | Hex | Verwendung |
|---|---|---|
| `--color-bg-base` | `#131110` | Body-Hintergrund |
| `--color-bg-deep` | `#181512` | Header, Sidebar, tiefe Panels |
| `.panel` | `#1C1917` | Standard-Container (solide, 1px Border) |
| `.panel-subtle` | `#191613` | Sekundäre Flächen |
| `.panel-overlay` | `rgba(24,21,18,0.90)` + blur(20px) | NUR Overlays (Modals, Sheets) |
| `--dropdown-bg` / `--tooltip-bg` | `#211D19` / `#1E1A16` | Popovers |
| `--color-border` | `rgba(237,230,220,0.10)` | Standard-1px-Border |
| `--color-border-strong` | `#453F36` | Hover-/aktive Abgrenzung |

### Flächen (Light)

Papier `#FAF8F4` / deep `#F2EEE7`, Panels solid `#FFFFFF` bzw. `#FBFAF7`, Borders Ink-Alpha `rgba(28,25,23,…)`. Item-Tooltips bleiben dunkel (`[data-theme="dark"]`-Inseln) — Rarity-Farben lesen sich nur auf dunklem Grund.

### Akzent & Bedeutung

| Token | Dark | Light | Verwendung |
|---|---|---|---|
| `--color-accent` | `#34D399` | `#047857` | DER eine UI-Akzent: Links, aktive Tabs, Fokus, Primary-Buttons |
| `--color-accent-deep` | `#059669` | `#065F46` | Ambience, pressed states |
| `--color-accent-soft` | `#6EE7B7` | `#059669` | sparsames Highlight auf dunklen Flächen |
| `--color-on-accent` | `#062B1E` | `#FFFFFF` | Text auf Akzent-Flächen |
| `--color-gold` | `#DEC178` | `#A07C2C` | seltenes Highlight (Mythic-Momente, „locked"), max. 1× pro Screen |
| `--color-text-primary` | `#EDEAE4` | `#1C1917` | Fließtext, Werte |
| `--color-text-secondary` | `#B3ACA1` | `#57534E` | Labels, Metadaten (AA-geprüft) |
| `--color-text-muted` | `#8E877B` | `#79716B` | nur große/fette Schrift (≥3:1), nie Fließtext |

`--color-success` teilt den Akzent-Smaragd (Aktion + Erfolg = Grün, GitHub-Prinzip). `warning #FFAA00` / `error #FF5555` unverändert.

**Verboten:** Violett/Purple als UI-Farbe (`#C77DFF`-Ära), Teal/Cyan/Blau-Akzente, jede zweite Deko-Akzentfarbe, farbige Glow-`box-shadow`s.

### Spielfarben (unverändert — geerbte Sprache, unantastbar)

- **Rarity:** mythic `#AA00AA` · fabled `#FF5555` · legendary `#55FFFF` · rare `#FF55FF` · unique `#FFFF55` · set `#55FF55` · normal `#AAAAAA` · crafted `#00AAAA` (`theme/colors.ts` = Quelle der Wahrheit). Rarity-Chips tragen immer den Namen als Text (Farbenblindheit). Light Mode hat abgedunkelte Lesbarkeits-Varianten (legendary/unique/set) in `index.css`.
- **Elemente:** earth/thunder/water/fire/air aus `theme/elements.ts`; in UI immer mit Icon, nie nur Farbe.
- Rarity-Tints auf Cards (`rarityGlow`, `glowColor`-Prop von `Panel`) sind erlaubt — das ist Spielsprache, kein UI-Glow.

## Typografie

| Rolle | Font | Regeln |
|---|---|---|
| UI & Body | **Instrument Sans** | Standard für alles. Hierarchie über Gewicht (600/700) und Größe. |
| Große Headlines (Landing, Marketing-Flächen) | **Newsreader** (Serif, `--font-serif`, Klasse `font-serif`) | Nur H1/H2 auf redaktionellen Flächen, Gewicht 600, gern kursives Akzentwort. NIE in Tool-Screens (Builder, Atlas, Solver …). |
| Zahlen/Daten | **IBM Plex Mono** | Schadenswerte, EHP, IDs, Rolls, Hashes. `tabular-nums`. |

Keine Fantasy-/Display-Font. Ausnahme: `/profile` nutzt Pixelify Sans (pv-Replika, s. u.).

## Komponenten (`src/components/ui/`)

- **`Panel`** (ex-GlassCard) — Standard-Container: `.panel`-Klasse (solide Fläche, 1px Border), `--shadow-raised` bei `glow`-Prop, Hover = `--color-border-strong` + Elevation. `glowColor`-Prop = Rarity-Tint (behalten).
- **`Button`** (ex-PillButton) — primary (`bg-accent text-on-accent`), secondary (Border, Hover `border-accent/60`), ghost. Kein farbiger Hover-Schatten.
- **`Input`** (ex-GlowInput) — `bg-surface`, Fokus: `--shadow-focus` (2px-Smaragd-Ring). Kein Glow-Blur.
- **`DarkSelect` / `Dropdown`** — aktive States `bg-accent/15…20` + `text-accent`, Hintergrund `var(--dropdown-bg)`.
- **`Badge`** — Rarity-Chips mit game-exakten Tokens, immer mit Namen als Text.
- **`Tooltip` / `Modal`** — token-getrieben (`--tooltip-bg`, `.panel-overlay`); Blur ist NUR hier erlaubt (Overlay-Semantik). Item-Tooltips bewusst nah am Ingame-Look.
- **Schatten:** `--shadow-raised` / `--shadow-raised-lg` (neutrale Elevation), `--shadow-focus` (Akzent-Ring). Keine anderen farbigen Schatten.

## Layout & Navigation

- Z-Index-Skala (`:root` in `index.css`): dropdown 1000 · modal 2000 · tooltip 3000 · toast 4000. Keine Ad-hoc-Werte.
- Responsive strukturell (Sidebar kollabiert, Tabellen scrollen horizontal), Breakpoints 375 / 768 / 1024 / 1440.
- Ambience: eine neutrale „light-from-above"-Gradation (`body::before` + PageLayout), keine farbigen Orbs auf Tool-Screens. Landing darf EINEN dezenten Smaragd-Schimmer tragen.

## Motion

- Tool-Screens: 150–250ms `ease-out`, Motion nur für Zustand (Hover, Fokus, Öffnen/Schließen, Skeletons).
- Landing: langsame Drift-Atmosphäre erlaubt (`hearth-drift`), Inhalt ohne Animation vollständig lesbar.
- Jede Animation mit `prefers-reduced-motion: reduce`-Alternative.

## Ausnahme: `/profile` (pv-Replika)

`.pv-ingame`-Block in `index.css` + `ProfilePage.tsx`: bewusste Nachbildung des Ingame-/pv-GUIs (Pixelify Sans, Minecraft-Bevel-Panels, dark-locked). NICHT auf Hearth „aufräumen".

## Verbote (detector-enforced: `npx impeccable detect src/`)

- Kein `border-left`-Farbbalken als Card-Akzent.
- Kein Gradient-Text.
- Kein Glass/Blur auf Arbeitsflächen (`.panel-overlay` nur für Overlays).
- Kein zweiter Akzent. Gold ist Highlight, nicht Akzent.
- Keine farbigen Glow-Schatten, keine dekorativen `textShadow`s.
