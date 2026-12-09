# Accessibility

Target: **WCAG 2.2 AA**. Emergency software must work for stressed caregivers, older adults, low vision and keyboard-only users.

| Need | What MedBridge does |
|---|---|
| Language | 9 languages (English, हिन्दी, తెలుగు, தமிழ், ಕನ್ನಡ, മലയാളം, मराठी, বাংলা, ગુજરાતી) for the UI, alerts, SBAR handoff and disclaimers; `<html lang>` follows the chosen language so screen readers switch voice |
| Keyboard | Skip-to-main link, native `<button>`/`<select>`/`<a>` controls, visible `focus-visible` rings, logical tab order through the 3-step flow |
| Screen readers | Landmarks (`banner`, `nav`, `main`, `contentinfo`), `aria-live` status for health and errors, `role="status"` notices, labelled icon buttons (e.g. "Remove: Warf 5mg"), `aria-pressed` on toggles |
| Vision | WCAG AA colour contrast in light and dark themes; severity is never shown by colour alone (text labels CRITICAL / HIGH / RED_IMMEDIATE) |
| Motion | Honors `prefers-reduced-motion` (no smooth scrolling or animated transitions when set) |
| Mobile | Responsive to 360 px with no horizontal scroll; touch targets ≥ 30 px; tap-to-call 112 / 108 |
| Print | 1-page `@media print` summary for paper hand-over in the ER |
| Input | Type, upload photos/PDFs, or record voice: no single input mode is required |
