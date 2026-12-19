# Glance Sizing, Magic Color, and Focus Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish Aqura's Glance/Boosts feature set to Zen's design: Zen-sized Glance panel, Blink paint-level magic color, and Zen focus mode — then prove it with a CI compile.

**Architecture:** All work is one Chromium patch (`patches/helium/ui/add-glance-and-boosts.patch`) against Chromium 159.0.8154.112, generated from a working tree and verified by applying it to pristine sources. Magic color rides Blink's forced-dark-mode rails: new `WebPreferences` mojom fields set from the `aqura.boosts` pref in `ChromeContentBrowserClient`, consumed in `GraphicsContext` next to `DarkModeColor()` as a serializable matrix `cc::ColorFilter`.

**Tech Stack:** Chromium 159 (C++/Views/Blink), Helium patch system, GN/ninja via CI.

**Spec:** `docs/superpowers/specs/2026-12-19-glance-boosts-magic-color-design.md`

## Global Constraints

- Zen animation values verbatim: glance open 400ms, arc lift 30px, fade-out 150ms.
- Zen Boosts color tokens verbatim: light `#fcfcfe`, dark `#171717`, mica alpha ~220/255.
- Storage field names mirror Zen: `css`, `zap`, `focus`, `color:{hueDeg, saturation, brightness, contrast, smartInvert}`.
- No fonts, no share, no whole-browser theming in this plan (deferred by user).
- `slixw/aqura` (Zen fork) is overwritten only after a green CI compile.
- No success claim without CI output (verification-before-completion).

## Review Focus

- Boosts on WebUI/`chrome://`/extension pages or hostless URLs: must no-op, never inject.
- Pages with no boost entry: magic color must be exact identity (no filter created).
- Very small browser windows: Glance must clamp inside the anchor window.
- Pages where localStorage throws (blocked third-party contexts): zap migration must not crash the observer.
- Focus selectors matching `html`/`body`: generated spotlight CSS must not blank the page.

## File Structure

- Modify: `chrome/browser/ui/views/renderer_context_menu/glance_panel.cc` — Glance bounds.
- Modify: `chrome/browser/ui/views/renderer_context_menu/boosts.cc` — zap/focus JS, injector, editor Magic color + focus UI.
- Modify: `chrome/browser/ui/views/renderer_context_menu/boosts.h` — observer/storage helpers if signatures change.
- Create: `third_party/blink/renderer/platform/graphics/aqura_boost_color_filter.h/.cc` — matrix filter (Blink patch content).
- Modify: `third_party/blink/renderer/platform/graphics/graphics_context.cc` — apply filter beside `DarkModeColor()`.
- Modify: `third_party/blink/public/mojom/webpreferences/web_preferences.mojom` — five new fields after `force_dark_mode_enabled`.
- Modify: `chrome/browser/chrome_content_browser_client.cc` — set fields from `aqura.boosts` where `force_dark_mode_enabled` is set.
- Modify: Blink settings carrier file(s) identified in Task 2 Step 1.
- Regenerate: `patches/helium/ui/add-glance-and-boosts.patch` (single patch, pristine Chromium 159 → working tree).

---

### Task 1: Glance sizing to Zen proportions

**Files:**
- Modify: `chrome/browser/ui/views/renderer_context_menu/glance_panel.cc` (`ShowPanel` final-bounds computation)

**Interfaces:**
- Consumes: existing `final_bounds_`/`start_bounds_` animation fields.
- Produces: final card rect = 80% of anchor width (cap 1600px), height = anchor height − 24px (min 320px), centered x, y = anchor.y + (anchor.height − height)/2. Shadow-margin expansion lines after it stay unchanged.

- [ ] **Step 1: Change the bounds formula**

Replace the `width`/`height`/`final_bounds_` computation with the values above. No other behavior changes (arc origin, animation, backdrop untouched).

- [ ] **Step 2: Regenerate patch and verify application**

Run: regenerate `add-glance-and-boosts.patch` from pristine-union → working tree; `patch -p1 --batch` on a pristine copy; `diff -q` every touched file against the working tree.
Expected: clean apply, all files match.

- [ ] **Step 3: Commit**

`feat(glance): size panel to Zen proportions (80% width, near-full height)` with the regenerated patch.

### Task 2: Magic color plumbing recon (spike)

**Files:**
- Read: `third_party/blink/renderer/platform/graphics/dark_mode_settings_builder.h`, `graphics_context.h` (`GetCurrentDarkModeSettings()` definition), `third_party/blink/renderer/core/frame/settings.h` (WebPreferences → Settings mapping), `cc/paint/color_filter.h` (factory API).

**Interfaces:**
- Produces: the exact carrier type that carries `force_dark_mode_enabled` into `GraphicsContext`, and the exact `cc::ColorFilter` factory signature for a composed matrix. Record both in the task commit message.

- [ ] **Step 1: Extract and read the four files above from the Chromium 159 tarball**

- [ ] **Step 2: Write down, in the commit message: carrier type + file, factory signature, and the single application point in `graphics_context.cc`**

Expected: one named carrier, one named factory, one named apply-point. If no carrier reaches `GraphicsContext` without a new Settings field, that field is added in Task 3 via `web_preferences.mojom` → `settings.h` mapping (the standard route).

- [ ] **Step 3: Commit recon notes** as a comment block at the top of the new filter file created in Task 3 (no separate doc).

### Task 3: Magic color — prefs, mojom, Blink filter, editor

**Files:**
- Modify: `third_party/blink/public/mojom/webpreferences/web_preferences.mojom` (five fields after `force_dark_mode_enabled`, line ~394)
- Modify: `chrome/browser/chrome_content_browser_client.cc` (set fields beside `web_prefs->force_dark_mode_enabled`, ~line 4844, from `aqura.boosts` dict for the WebContents URL host; identity defaults 0/1/1/1/false when absent)
- Create: `third_party/blink/renderer/platform/graphics/aqura_boost_color_filter.h/.cc` (`class AquraBoostColorFilter` with `static sk_sp<cc::ColorFilter> Create(float hue_deg, float saturation, float brightness, float contrast, bool invert)` composing SkColorFilters matrices: hue-rotate (luma-axis) × saturate × brightness/contrast affine × optional invert; identity input returns `nullptr`)
- Modify: `third_party/blink/renderer/platform/graphics/graphics_context.cc` (apply beside `DarkModeColor()` per Task 2 findings)
- Modify: `third_party/blink/renderer/platform/graphics/BUILD.gn` (add sources)
- Modify: `chrome/browser/ui/views/renderer_context_menu/boosts.cc` (storage helpers `GetBoostColor`/`SetBoostColor` using Zen field names; editor “Magic color” section: `views::Slider` ×4 + invert `views::Checkbox`, loaded from pref, saved on Save Boost)

**Interfaces:**
- Consumes: `aqura.boosts` dict extended with `color:{hueDeg, saturation, brightness, contrast, smartInvert}`.
- Produces: per-host paint-time color transform with identity default; editor section labeled “Magic color”.

- [ ] **Step 1: Mojom fields + browser setters** (identity defaults; host from `web_contents->GetLastCommittedURL().host()`)

- [ ] **Step 2: Blink filter class + GraphicsContext application** (carrier from Task 2; identity → no filter object created)

- [ ] **Step 3: Storage helpers + editor Magic color section** (sliders: hue 0–360, saturation 0–200, brightness 20–180, contrast 20–180; invert checkbox; Save writes all fields)

- [ ] **Step 4: Regenerate patch; verify chain applies on pristine sources**

Run: same regenerate + `patch -p1 --batch` + diff-all procedure as Task 1 Step 2.
Expected: clean apply, all files match.

- [ ] **Step 5: Commit** `feat(boosts): magic color via Blink paint color filter`

### Task 4: Focus mode

**Files:**
- Modify: `chrome/browser/ui/views/renderer_context_menu/boosts.cc` (zap script mode toggle + chips for focus; `InjectBoosts` generates spotlight CSS from `focus` list, ported from Zen `kFocusRules` with `aqura-` class names; storage `AddFocusSelectors`/`RemoveFocusSelector`; editor Deleted components section lists focus items with Restore)

**Interfaces:**
- Consumes: boost dict `focus: []` (Task 3 storage shape).
- Produces: zap-bar Zap/Focus toggle; focus clicks preview live in-page and persist via the same localStorage migration (`__aqura_focus__` key, migrated on load like zaps).

- [ ] **Step 1: Zap bar mode toggle in the injected script** (Zap/Focus silver buttons; focus click adds selector chip + applies spotlight style element in-page; Esc/Done ends mode, applied rules remain)

- [ ] **Step 2: Injector generation for focus** (`:is(<selectors>)` + Zen spotlight rules; skip when guide selectors match `html`/`body` alone)

- [ ] **Step 3: Storage + editor listing/restore for focus items**

- [ ] **Step 4: Regenerate patch; verify chain; commit** `feat(boosts): focus mode with Zen spotlight CSS`

### Task 5: CI compile checkpoint, then overwrite

**Files:**
- Create: `.github/workflows/aqura-chromium.yml` in aqura-helium (adapted from helium-linux build: download Chromium via `utils/downloads.py`, prune/patch/substitute, `gn gen` with `flags.gn`, ninja `chrome`)
- Create (GitHub): repo `slixw/aqura-helium` via `gh repo create`

- [ ] **Step 1: Push `aqura` branch to `slixw/aqura-helium`, set it default, trigger workflow**

- [ ] **Step 2: Read the first compile errors; fix in place (max 2 fix rounds on the Blink wiring; then stop and report — fallback decision returns to user)**

- [ ] **Step 3: On green CI only: force-overwrite `slixw/aqura` with this history and set `aqura` default**

- [ ] **Step 4: Update `docs/ROADMAP.md` checkboxes from CI evidence; commit**
