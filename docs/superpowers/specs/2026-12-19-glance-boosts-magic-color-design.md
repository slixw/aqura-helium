# Aqura Glance/Boosts polish + Magic Color — design

Date: 2026-12-19. Status: settled in grilling rounds 1–4 (user answers),
written up for approval before implementation.

## Intent

Aqura is a Helium/Chromium fork that reimplements Zen Browser's signature
features natively. Glance (peek preview) and Boosts (per-site CSS + element
zapper) exist as patches and apply cleanly to Chromium 159, but are
uncompiled and visually rough. This round makes them match Zen's actual
design (measured from Zen's CSS/JS, not invented), and adds the remaining
Boosts pieces the user chose: magic color and focus mode. Fonts and share
are deferred by user choice. Proof comes from a CI compile after the
magic-color step; `slixw/aqura` is overwritten with this history only
after that compile succeeds.

## Settled decisions (grilling rounds 1–4)

- Real Aqura = Chromium/Helium (`aqura-helium`); Zen/Firefox fork frozen.
- Polish locally first; compile checkpoint after magic color; overwrite
  `slixw/aqura` only after a successful compile.
- v1 scope: Glance + Boosts (CSS, zap, magic color, focus) + theme
  selector for Aqura's own cards. No fonts, no share, no whole-browser
  theming in v1.
- Design bar: match Zen's tokens/layout literally where Chromium allows.
- Cadence: one feature per round, plan → approval → build → patch-verify.

## Glance sizing (next build step)

Zen detached Glance: fixed inset, browser container at 80% width and
full height, big shadow, squircle radius, arc open (400ms, 30px lift,
transform-origin at click), 150ms fade-out, dimmed backdrop.

Aqura change (small): final rect becomes width = 80% of anchor window
(capped 1600px), height = anchor height − 24px, horizontally centered,
y = anchor.y + 12. Arc/fade/backdrop/shadow/squircle already implemented.

## Magic color — approaches considered

1. **CSS `filter` sliders (rejected by user).** Post-render whole-page
   filter; also rotates photos, which Zen's does not.
2. **Blink paint-level color matrix filter (chosen).** Modeled on forced
   dark mode: `DarkModeColor()` in `GraphicsContext` already transforms
   every painted color via a `cc::ColorFilter`. We add an Aqura transform
   beside it: a serializable `SkColorFilters` matrix composition —
   hue-rotate (luma-axis rotation matrix) × saturate × brightness/
   contrast affine × optional invert — applied per paint operation.
   Images are drawn separately (dark mode gates them the same way), so
   photos stay untouched, matching Zen. A custom `SkColorFilter` subclass
   was considered and rejected: paint ops serialize to the GPU process,
   and only built-in filters survive that boundary — matrices do.
3. **SVG `feColorMatrix` via CSS `url()` filter (fallback only).** Same
   matrices, but applied as a whole-layer CSS filter (images included).
   Used only if approach 2 fails twice in CI.

Plumbing for approach 2 (all anchors verified in Chromium 159 sources):

- `third_party/blink/public/mojom/webpreferences/web_preferences.mojom`:
  add `aqura_boost_hue_deg`, `aqura_boost_saturation`,
  `aqura_boost_brightness`, `aqura_boost_contrast` (floats) and
  `aqura_boost_invert` (bool) next to `force_dark_mode_enabled`.
- `chrome/browser/chrome_content_browser_client.cc`: where
  `web_prefs->force_dark_mode_enabled` is set from profile prefs, also
  set the Aqura fields from the `aqura.boosts` dict for the host of the
  navigating WebContents (empty/identity values when no boost exists).
- Blink side: thread the fields through the WebPreferences→Settings
  conversion into `GraphicsContext`'s current dark-mode settings
  (`GetCurrentDarkModeSettings()`), then apply the composed matrix in
  the `DarkModeColor()` helper after the dark-mode invert. Exact
  settings-carrier type is the main implementation unknown; the plan
  step resolves it from `dark_mode_settings_builder.h` before coding.

Storage mirrors Zen's field names for future import compatibility:
boost dict gains `focus: []` and
`color: {hueDeg, saturation, brightness, contrast, smartInvert}`.

Editor: “Magic color” section with native Views sliders (hue 0–360,
saturation 0–200%, brightness 20–180%, contrast 20–180%) and an invert
checkbox, applied on Save (same flow as CSS). Identity defaults
(0°, 100%, 100%, 100%, off) produce no filter.

## Focus mode

Zap bar gains Zen's Zap/Focus mode toggle. Focus clicks collect
selectors into the boost's `focus` list (chips with remove, like zaps;
live spotlight preview in-page). Generation ports Zen's
`nsZenBoostsStyle.cpp` rules with Aqura class names: the focused
element is re-laid out centered (`:has()` chain with `display:contents`
ancestors) and everything else is dimmed/hidden per Zen's `kFocusRules`.
Editor's Deleted components section lists focus items with Restore too.

## Verification

- Regenerate the combined patch; `patch -p1 --batch` on a pristine
  Chromium 159 file set plus full-tree diff (the check used so far).
- First CI compile after magic color lands (new `slixw/aqura-helium`
  repo workflow or the overwrite target once green — order per above).
- No success claims before CI output exists (verification-before-completion).

## Non-goals / deferred

Fonts, share/export, whole-browser theming, Zen's gradient theme
generator, parent-page scale-down during Glance. Each returns as its
own grilling round if wanted.
