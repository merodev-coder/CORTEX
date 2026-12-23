# Mandatory Frontend Design Rules

These 17 rules apply to every CORTEX website and desktop frontend implementation:

1. Fewer alignment lines.
2. Meta tags + preview image.
3. 24 FPS or more.
4. All shades the same hue.
5. Buttons on one line.
6. Eased gradients.
7. Slashed zeros in code.
8. Fade overlaps as a group.
9. Highlights stick out.
10. Use my design system.
11. Keep the focus ring.
12. Nothing scrolls sideways.
13. No thin small text.
14. Urgency in words.
15. Full screens in svh.
16. Tint shadows on color.
17. Hang the quote marks.

## CORTEX design system

- Midnight Indigo `#16183B`, Ivory `#F6F3E9`, Citron `#DCF64C`.
- Preserve a consistent indigo hue family for shade variations and use citron as a deliberate accent.
- Liquid Glass is the primary control language. Use official components and documented composition; do not edit or reimplement files under `components/liquid-glass/`.
- Maintain readable contrast, visible keyboard focus, responsive layouts, and reduced-motion support. Avoid horizontal overflow.
- A deploy action must reflect real task state: Deploy, Deploying…, Deployed ✓ only after success.
