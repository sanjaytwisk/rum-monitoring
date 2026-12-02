---
status: accepted
---

# Base UI with CSS Modules and ECharts, in a contained UI package

The UI is built from unstyled Base UI primitives, styled with CSS Modules. We do not use Tailwind. Design tokens are CSS custom properties, and they are the single source of colour, spacing and type, including dark mode. Charts draw with ECharts on canvas, which copes with dense time series and covers time series, distributions and breakdowns in one library.

## Decisions

- **`packages/ui` holds the primitives, the tokens and the theme.** It contains Base UI wrappers with their CSS Modules, plus one plain ECharts component that takes series and axes, applies the token theme and handles resizing. ECharts is imported module by module, never whole. The package is consumed as TypeScript source like every internal package (ADR 0001). It never imports app or domain code.
- **Compositions live in the app that uses them.** The Chart component that knows about Chart definitions turns query results into series for the ECharts component. It lives in `apps/web`, alongside the Dashboard layout, the Segment picker and the Comparison view.

## Considered options

- **Tailwind with shadcn/ui** is what most agents reach for by default. We rejected it in favour of plain CSS scoped by CSS Modules, with Base UI for behaviour and accessibility.
- **uPlot** is the fastest for time series, but weak for distributions and breakdowns.
- **Recharts, visx or Observable Plot** draw SVG. They are slow with dense series, and visx means building every Chart by hand.
