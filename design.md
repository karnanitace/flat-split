# Design: FlatSplit

The locked system. Every screen shares it; change it on purpose. `src/app/tokens.css` is the source of truth for values.

## System
- Genre: editorial
- Shape: app screen
- Theme: brand (the owner's Editorial Finance + Scandinavian Minimalism palette, adjusted for contrast)
- Axes: light/roman-serif/chromatic-green · posture: restrained · modes: light + dark
- Signature: the statement. Hairline ledgers with aligned figures, closed by an accountant's double rule, and a split line that divides to show how an amount is shared.

## Colour
- Paper is ivory, ink is charcoal. Surfaces step by hairline before they step by fill.
- The forest accent is a signal only: the active nav item, your share, focus and selection. It never fills large areas.
- The primary button is ink, not accent.
- `--color-positive` and `--color-negative` carry money direction, always beside a sign or a word, never colour alone.

## Type
- Source Serif 4: screen titles, section heads and the headline balance.
- Schibsted Grotesk: everything else. Amounts use `Money`, which keeps digits tabular and separators natural.
- Labels are sentence case, one step smaller, untracked.

## Components
- Every amount goes through `Money`, with one format from `formatCurrency`.
- Lists are `.ledger` rows. Never a card per row, never a card in a card.
- Totals end in `.ledger__total`; balances use `BalanceSummary`.
- Shared amounts show `SplitLine`.
- Screens open with `PageHeader`. Lists show `LedgerSkeleton` while loading and `EmptyState` when empty. Failures use `Notice`.
- Links styled as buttons use `buttonClass`, so an `<a>` never wraps a `<button>`.
- Icons are Lucide at `strokeWidth` 1.75. No emoji in the interface.

## Layout
- Bottom nav under 60rem, top bar above it. `env(safe-area-inset-bottom)` is respected.
- Containers: `--container` for working screens, `--container-narrow` for forms and settings.
- Radius is 4px on controls and 8px on sheets. No shadows on surfaces.

## Motion
- State changes only: `--dur-micro` and `--dur-short`. Sheets slide once; reduced motion is honoured.

## Never
Gradients, glass, decorative circles, floating action buttons, spring or bounce on state changes.
