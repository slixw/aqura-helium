# Aqura (Chromium/Helium base) roadmap

Base: Helium (`imputnet/helium`, Chromium 159.0.8154.112 at fork time),
461 patches, ungoogled-chromium style build (download Chromium source,
prune, patch, GN/ninja). Zen features cannot be ported as patches —
Zen is Firefox/XUL, this is Chromium/C++ — so they are reimplemented:

## Phase 1: Aqura = Helium, rebranded (this branch)
- [x] Clone Helium, branch `aqura`, upstream remote
- [x] Aqura app icon (`resources/branding/app_icon/`)
- [ ] Name substitution: fork `utils/name_substitution*.py` mapping
      Chrome/Chromium -> Aqura (keep exceptions like Chrome Web Store)
- [ ] Version/branding strings in patches (`patches/helium/`),
      `version.txt` policy, Linux packaging via `imputnet/helium-linux`
- [ ] CI build (Chromium builds need large/fast runners + sccache)

## Phase 2: Zen-like features, native Chromium implementations
- [ ] Vertical tabs + tab groups/workspaces (side panel, C++)
- [ ] Compact mode (auto-hide side tab strip)
- [ ] Split view (two web contents in one window)
- [x] Boosts (Arc/Zen-style): `patches/helium/ui/add-boosts.patch` adds
      per-site custom CSS with an editor (page context menu ->
      "Edit site Boost...") and a Zapper ("Zap element": hover to
      highlight, click to delete that component; the selector is
      re-applied on every visit to the site). Stored per host in the
      `aqura.boosts` pref; injected via isolated-world scripts on page
      load, in a matching squircle/mica editor card (grow-in
      animation, prominent Save) that also lists deleted components
      with Restore, and can arm the zapper itself. The zapper is
      Zen-style: bottom bar with hover preview, zapped-element
      chips with unzap, red highlight tint and crosshair cursor;
      elements are hidden (not removed) so unzap works in-session. Zap selections travel via
      localStorage and are migrated into the pref on the next load.
      Glance+Boosts ship as one patch (add-glance-and-boosts.patch),
      verified against Chromium 159 sources; not yet compiled (CI).
- [ ] Folders, essentials/pinned tabs, quick-info popovers
- [x] Glance peek preview: `patches/helium/ui/add-glance.patch` adds
      "Open in Glance" to the link context menu and a floating
      WebContents panel (closes on click-outside / window close),
      restyled to match Zen/Arc: squircle card (superellipse corners,
      mica-style translucent bubble background) over a dimmed browser
      window, with a header showing the page title plus
      "Open in tab" (split into a real tab, like Zen) and Close.
      Opening animates along Zen's arc (400ms, 30px lift) from the
      click point, closes with Zen's 150ms fade, and sits over a
      dimmed click-to-close backdrop. Cards paint soft layered
      shadows into a transparent window margin.
      Patch verified against Chromium 159 sources; not yet compiled
      (needs CI) and Esc-to-close is still TODO.
- [x] Aqura theme selector (Appearance settings): card mode
      System/Light/Dark using Zen's Boosts color tokens
      (light-dark(#fcfcfe, #171717) at mica opacity) plus accent
      presets (blue/violet/pink/orange/green/none) drawn as a
      squircle ring; panels repaint live on pref changes.
- [x] Glance settings toggle (`aqura.glance.enabled`, Appearance page,
      default on; hides the menu item and disables Shift+click) and
      Shift+click a link to peek in Glance instead of a new window
      (Linux/Windows; diverted in NormalizeDisposition).

## Notes
- Helium code is GPL-3.0 (with BSD-3 ungoogled imports); Aqura inherits
  those licenses for this codebase. Do not copy Zen (MPL) code into it.
- Local builds are impractical on the current 8 GB/4-core machine;
  Chromium builds belong in CI.
