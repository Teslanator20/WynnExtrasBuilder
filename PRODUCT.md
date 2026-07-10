# Product

## Register

product

## Users

Wynncraft-Spieler in zwei Gruppen:

1. **Theorycrafter & Endgame-Raider** (Kernzielgruppe): planen, optimieren und vergleichen Builds für Raids (NOTG, NOL, TCC, TNA), tracken wöchentliche Loot Pools und Aspects. Nutzen das Tool als zweiten Bildschirm neben dem laufenden Spiel — abends, in dunkler Umgebung, oft mitten im Content. Dark Theme ist hier keine Ästhetik-Entscheidung, sondern physikalisch begründet.
2. **Einsteiger & Casual-Spieler**: kommen über geteilte Build-Links oder die Browse-Seite, wollen einen fertigen Build verstehen und nachbauen, ohne das Stat-System zu beherrschen.

Job to be done: „Gib mir in Sekunden einen besseren Build als den, den ich trage — und lass mich verstehen, warum er besser ist."

## Product Purpose

WynnExtras Builder ist der Build-Planer, Item-Browser und Loot-Tracker für Wynncraft — das Web-Gegenstück zur WynnExtras-Mod. Er ersetzt den veralteten WynnBuilder durch ein schnelleres, schöneres, community-fähiges Tool (öffentliche Builds, Profile, Bibliothek mit Sync).

Erfolg heißt: Der Builder wird das Standard-Tool, das in Wynncraft-Discords verlinkt wird, und treibt Downloads der WynnExtras-Mod.

## Brand Personality

**Handwerklich, präzise, warm.**

Eine Werkstatt am Abend statt arkaner Nebel: warmes Charcoal, echte Kanten, ein einziger Smaragd-Akzent — Emeralds sind Wynncrafts Währung, jeder Spieler liest die Farbe sofort. Unter der ruhigen Oberfläche arbeitet ein präzises Werkzeug; große Headlines dürfen redaktionelle Serif-Qualität haben (Newsreader), die Zahlen bleiben Mono und exakt. Copy ist sachlich und kompetent, mit gelegentlichem Lore-Augenzwinkern; nie albern, nie Marketing-Pathos. Die Stimmung sagt „gebaut von Leuten, die das Spiel spielen", die Zahlen sagen „exakt".

## Anti-references

- **Der „AI-Dark-Glass"-Look (frühere eigene Zustände):** schwarz-violetter Grund, Glass-Cards, farbige Glow-Schatten, Pill-Buttons, drei konkurrierende Akzentfarben. Auch die „Aether"-Ära (violett-schwarz, `#C77DFF`) ist Anti-Referenz.
- **WynnBuilder-Optik:** funktional, aber verwahrlost. Wir erben die Datendichte, nicht das Aussehen.
- **SaaS-Landing-Klischees:** Hero-Metric-Template, Gradient-Text, Eyebrow-Kicker über jeder Section, identische Card-Grids.
- **Pixel-Art-Kitsch:** Wynncraft-Identität heißt Farbsprache des Spiels (Rarity, Emeralds), nicht Minecraft-Textur-Cosplay.

## Design Principles

1. **Die Werkstatt verschwindet im Handwerk.** Tool-Screens (Builder, Atlas, Solver) dienen zuerst Dichte und Lesbarkeit; Fantasy ist Atmosphäre an den Rändern (Titel, Rahmen, Glows), nie Hindernis im Arbeitsfluss.
2. **Rarity ist die Farbsprache.** Bedeutung kommt aus Wynncrafts eigenen Farbcodes (Mythic-Violett, Fabled-Rot, Legendary-Cyan …). Der Akzent markiert Aktionen und Zustände — nie Dekoration.
3. **Vom Spiel geerbt, nicht kopiert.** Jedes visuelle Element muss sich auf Wynncraft zurückführen lassen (Aspects, Raid-Atmosphäre, Item-Tooltips) — sonst hat es keinen Platz.
4. **Ein Blick, eine Antwort.** Die Kernzahlen eines Builds (Schaden, EHP, Mana) sind auf jedem Screen ohne Suchen lesbar. Hierarchie schlägt Ornament.
5. **Ein System, alle Screens.** Gleiche Buttons, gleiche Panels, gleiche Tooltips überall. Abweichung ist ein Bug.

## Accessibility & Inclusion

- **WCAG 2.1 AA verbindlich:** Textkontrast ≥4.5:1 (auch Placeholder und „muted" Text), große Texte ≥3:1, sichtbare Fokus-Ringe, vollständige Tastaturbedienung.
- **Reduced Motion:** jede Animation hat eine `prefers-reduced-motion`-Alternative (Crossfade oder instant).
- **Farbenblindheit:** Rarity wird nie allein über Farbe kommuniziert — Chips tragen immer den Rarity-Namen als Text; Element-Farben (Earth/Fire) bekommen Icons.
