# Tilik Design Direction

- **Identity:** Independent pre-sign security auditor for Stellar AI agents. Reads like an archival financial audit dossier, not a generic dark-violet crypto dashboard.
- **Wordmark:** Text-only `Tilik` in Newsreader serif (no assumed icon or generated logo).
- **Dial:** ENERGY 2 / RHYTHM 3 / MOTION 1
  - **ENERGY 2:** Editorial confidence via crisp display serif, ink rules, and a double-bordered verdict stamp.
  - **RHYTHM 3:** Varied section compositions (asymmetric editorial opening with narrow spec ledger -> 2-column audit workbench -> full-width HTTP 402 probe band -> 4-row protocol sequence paired with definition list -> compact colophon footer).
  - **MOTION 1:** Hover, active, and focus state feedback only; zero entrance animations, zero pulses, zero loops, disabled under `prefers-reduced-motion: reduce`.
- **Identity Motif:** Double-rule ledger dividers (`2px` outer + `1px` inner) and a rectangular ink-stamped verdict seal (`SAFE TO SIGN`, `REVIEW REQUIRED`, `DO NOT SIGN`).
- **Palette (2 neutrals + 1 deliberate accent + semantic verdict inks, all WCAG AA verified):**
  - Light default: paper `#F6F4EF`, sheet `#FFFFFF`, recessed `#ECE8DF`, ink `#14171C`, muted `#4B525C`, interactive border `#767067`, single accent vermilion `#A63418` (`#FFFFFF` text).
  - Dark mode (`[data-theme="dark"]`): obsidian `#111315`, sheet `#181B1F`, recessed `#22262C`, ink `#F2F0EA`, muted `#B4B9C2`, interactive border `#7E8796`, single accent `#F07855` (`#111315` text).
  - Semantic verdict tones (always paired with explicit text labels): Light safe `#0F6546`/`#E4F3EC`, review `#8A4B00`/`#FEF2DC`, block `#A61B1B`/`#FDE8E8`; Dark safe `#6EE7B7`/`#10261E`, review `#FCD34D`/`#291F0C`, block `#FCA5A5`/`#2D1416`.
- **Typography:**
  - `Newsreader` (serif) for display headings and wordmark: gives the authority of a printed financial inspection sheet.
  - `IBM Plex Sans` (sans) for prose, buttons, and controls: clean utilitarian readability without AI default sans choices.
  - `IBM Plex Mono` (mono, `tabular-nums`) strictly for addresses, ledger heights, USDC deltas, and JSON payloads.
- **Radius & Elevation:** Sharp `2px` panels/tables/inputs and `4px` buttons (no `999px` pill soup); flat elevation separated by hairline rules with zero glassmorphism, zero glow, and zero drop-shadow stacks.
