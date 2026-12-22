# Tilik Design Direction (Gallery Light + Cobalt Reference)

- **Reference:** User-supplied clean gallery light UI (`Unic.` reference image).
- **Identity:** Airy white primary canvas (`#FFFFFF`) alternating with soft cool-gray bands (`#F7F8FA`), crisp near-black ink (`#111827`), solid Cobalt Blue primary actions (`#2E4CE6` Light / `#3B5BFF` Dark), generous negative space, rounded `16px`–`20px` showcase surfaces with whisper-soft diffuse elevation (`0 10px 30px rgba(15, 23, 42, 0.06)`), pastel icon tiles for the 2x2 protocol breakdown, horizontal preset cards in the gray band, and a working crescent-moon Dark Mode toggle.
- **Wordmark:** Text-only `Tilik.` in DM Sans bold with cobalt accent period.
- **Dial:** ENERGY 2 / RHYTHM 3 / MOTION 1
  - **ENERGY 2:** Crisp white gallery clarity anchored by a bold live-verdict visual canvas and cobalt CTAs.
  - **RHYTHM 3:** Centered editorial hero -> 2-column featured showcase split (live verdict visual + bid-style metric/action panel with prev/next cycling) -> asymmetric 3-column protocol intro + 2x2 pastel-tile grid -> soft-gray band with horizontal scenario cards -> white full inspection dossier + 402 probe -> minimal gallery footer.
  - **MOTION 1:** Subtle hover/active/focus transitions only; zero loops, disabled under `prefers-reduced-motion: reduce`.
- **Palette (all 22 pairs WCAG AA verified via contrast-check.py):**
  - Light default: canvas `#FFFFFF`, gray band `#F7F8FA`, ink `#111827`, muted `#525B6B`, border `#E5E7EB`, strong border `#8B93A1`, accent cobalt `#2E4CE6` (`#FFFFFF` text).
  - Dark mode (`[data-theme="dark"]`): canvas `#0E1117`, surface `#161B24`, recessed `#1D2430`, ink `#F3F4F6`, muted `#A3ACB9`, accent `#3B5BFF` (`#FFFFFF` text), cobalt link `#7C9AFF`.
  - Semantic verdict tones (paired with explicit text labels): Mint safe (`#0E6B47`/`#E7F8F0`), Amber review (`#8A4B00`/`#FFF5E5`), Rose block (`#B91C2E`/`#FEECEE`).
- **Typography:** `DM Sans` geometric sans for headings, labels, and body; `IBM Plex Mono` (`tabular-nums`) strictly for addresses, ledgers, amounts, and JSON.
