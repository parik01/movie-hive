# Original application baseline — running locally

2026-11-07 approved product refinement: original side drawer is replaced by a
centered Radix FilmCardDialog, with poster/metadata/up to four known cast members,
half-star personal rating, explicit review save, watched/favorite/watchlist flags,
and create/select collection. Personal data stored under movie-hive-library-v1
only in the current browser. Native source drawer file remains as history but
the view export points to film-card-dialog.tsx. Info/theme/GitHub buttons removed;
settings retained. This intentionally changes the original UI, after acceptance
of the original baseline. Shader/geometry/motion/loading pipeline unchanged.

Related films use known genres/cast in 1909-film local snapshot. JSON is fetched
only on first card open (1.394 MB raw), not bundled into startup JS. Cast is partial:
1696 films have four known names; unknown films show an unavailable state. Reviews
remain personal/local, descriptions may remain English. No backend or credentials.
Low FPS warning deferred while film modal is active to avoid competing dialogs.

Final build/typecheck pass: main JS715.34KB, gzip221.33KB. Targeted suite: 3 files,
5 passed. Existing full-suite snapshot failure documented below remains separate.
UI QA isolated at temporary origin4179, so test personal data did not modify4178.
Verified rating4.5, review, independent flags, create collection, close/reopen,
Escape, reload restoring collection, and add another film to existing collection.
QA server stopped and tab closed. Main4178 verified centered at offsetX0/Y~0,
loaded poster and four cast names. No mobile QA. Proof outputs/film-card-centered.png
and film-card-{main-verification,actions-qa,reload-qa}.json. User visual acceptance
of this new card remains pending.

Follow-up: controls.ts now discards obsolete asynchronous film requests and clears
the previous film on focus change. Preview idle timing also resets on focus/data
changes and waits for film metadata. Regression test controls.test.ts resolves
old/new requests out of order and passes; production build passes. Browser showed
Midnight Run preview matching its central poster after settling. This does not
constitute exhaustive validation of every rapid transition.

2026-11-07 refinement: FilmPreview now hides on pointer movement/wheel/down and
reveals after 500ms idle (100ms hide, existing smooth reveal). Native full film
drawer unchanged. This is an explicit source edit to film-preview.tsx; the
240-file archive match below describes the baseline before this refinement.
TypeScript/build passed; browser verified settled=false during scroll and
settled=true/opacity=1 after idle. Proof: outputs/preview-idle-after.png.

Current address: http://127.0.0.1:4178/ . Previous v7 remains separately at :4173.
The staging-only notes below are historical; installation was explicitly approved
and completed with lifecycle scripts disabled. Public npm registry, isolated
config/cache, no global install or credentials. Original manifest preserved as
package.upstream.json and bun.lock retained. npm has its own transitive lock.

Security patches: Vite 7.3.7, Valibot 1.5.0, UA Parser JS 2.0.10, Vitest 5.1.0.
Final npm audit: zero known advisories, not a guarantee of complete safety.
Production TypeScript checks and build pass. Main JS 707.24 KB, gzip 217.67 KB.
The Vite >500 KB chunk warning remains. Tests: 57 passed, one existing
ErrorBoundary snapshot failed (old CSS/platform-specific Linux stack vs Windows).
The snapshot was not rewritten to force success. Native SWC requires a build
outside the restricted sandbox on this machine; no ACL changes made.

All 240 app/ and voroforce/ files match the original archive. Explicit local
adaptations in vite.local.config.ts and local-webgl-compat.js:
- Loopback server, telemetry disabled, original texture layer counts 1/10/241.
- Fixed-host public asset proxy because upstream has no localhost CORS headers.
  Cookies and authorization stripped. Native compressed DDS/LOD loading retained.
- Shader ID representation changed from subnormal bit patterns to numeric floats;
  framebuffer bindings restored during asynchronous picking. No geometry, border
  or motion constants changed. This is an explicit shader compatibility patch.
- Localized JSON route overlays 1909 known TMDB-ID Russian titles, preserving
  original_title. Unknown titles, descriptions and UI labels remain original.
  Separate URL avoids cached unlocalized responses. Original React/Vaul UI retained.
- Diagnostic DOM HUD opt-in via ?localDiagnostics=1 only.

Browser verified: visible 50000-cell field, two workers, GL error zero; Russian
preview and full drawer for About Time (2013), close returns to field. Temporary
desktop viewport override reset. No mobile QA. Screenshots in outputs:
original-baseline-preview.png, original-baseline-card.png. Saved diagnostics:
original-baseline-diagnostics.json. Sample reload: mediaPreloadedMs=614,
firstReadyMs=1269. Cached/local observations, not a controlled cold-load benchmark
or proof of visual equivalence to deployed reference. Worker requests do not
appear in the main-thread resource timeline HUD.

Old v7 eagerly loaded 107999726 JPEG bytes and assembled a 204472320-byte RGBA
array. Original first low DDS: 639104 bytes, higher LOD progressive. These are
resource sizes, not measured total RAM or complete page-transfer benchmarks.

Run from this directory: npm run build, then npm run preview. Public upstream
resources require network; no live TMDB API credentials. Original LICENSE and
attribution retained. No publication, commit or push. User visual acceptance is
pending. This baseline does not implement accounts, collections or roulette.

## Historical staging notes (superseded by current status above)

Source: https://github.com/gnovotny/nothing-to-watch
Verified main revision: d5acf46805f0a9852d1c6e10b556ddca1c6295e9.
Archive SHA-256: 21D4E172E2B06F95F0620E25D1F7C623F0FF9854B51BF679AEEBFE830DC6B61F.

The complete archive is extracted here. Original app/, voroforce/, components,
styles, and configuration are preserved. The running v7 adapter is separate.

vite.local.config.ts only selects public original asset URLs, disables opt-in
telemetry, and binds the local server to 127.0.0.1:4178. It does not replace
media loading, film previews, drawers, shaders, or simulation settings.

package.install.json is a proposed project-local install manifest. Its direct
versions are pinned from the original bun.lock. Node/npm are available; Bun is
not installed. Npm would produce its own transitive package lock, so this is not
a byte-identical reproduction of Bun's complete dependency resolution.

Only runtime plus build/type-check/unit-test dependencies are proposed.
Cloudflare deployment, texture generation, Playwright browser installation,
formatters, and coverage tooling are excluded. Package lifecycle scripts must
remain disabled with --ignore-scripts. No global installation or credentials.

Before an approved install, preserve original package.json as package.upstream.json,
then use the reviewed package.install.json. Do not use the author's deployment,
cleanup, SEO, or e2e scripts for this task.

Acceptance sequence: run the original application as a separate baseline, verify
native compressed/LOD loading and original UI, measure startup, then apply the
existing Russian title data at the data boundary. Preserve the old catalog and
preferences. Do not call it a working replacement before browser verification.
