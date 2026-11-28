# Design

Minimal, dark, modern. The base is shared with money_splitter and money_personal. main-quest adds a few RPG accents and nothing more. When in doubt: less.

See it: `npm run dev`, then http://localhost:5175/?data=fixtures. `docs/design-preview.html` is the original static specimen.

## Base

| Use | Value |
|---|---|
| Background | `#09090b` (zinc-950) |
| Surface | zinc-900 at 50%, zinc-900 on hover |
| Border | zinc-800 at 50%, 1px |
| Text | zinc-100 primary, zinc-300 secondary, zinc-500 muted |
| Primary button | zinc-100 background, zinc-900 text, one per view |
| Radius | 12px cards and buttons |
| Font | Inter, falling back to the system font; tabular figures for numbers |
| Header | 56px, sticky, translucent with blur |

No gradients, heavy shadows or colour accents.

## RPG accents

Only these three:

1. **Mark** (`assets/logo/mark.svg`): an 8-bit sword on a 16×16 grid. Also the favicon.
2. **Wordmark** (`assets/logo/wordmark.svg`): "MAIN QUEST" in pixel blocks. In the header and README only. `banner.svg` is the version with its own background.
3. **XP bar** for goal progress: 10 square segments, 3px gaps, zinc-100 filled, zinc-800 empty. Fill `floor(percent / 10)` segments, so it never overstates, and always show the real numbers beside it.

Pixel art is scaled by whole multiples (16, 32, 48 for the mark; heights 7, 14, 21 for the wordmark) so edges stay sharp.

## Charts

Greys only, to keep the no-colour rule. Because identity cannot rest on colour, every chart needs a legend or key, a 2px gap between stacked parts, exact values on hover or beside the mark, and a table view of the same figures.

## Not doing

No pixel fonts for body text or headings, no game wording ("quest log", "level up"), no sprites, sounds or animation. Labels say what things are: Goals, Savings, Coming up.
