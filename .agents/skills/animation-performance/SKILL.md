---
name: animation-performance
description: "Use when diagnosing dropped frames or expensive rendering in browser UI animations. Not for native-app motion, encoded-video pose timing, or general art direction."
license: See retained upstream license notices
metadata:
  local-adaptation: "2026-10-25"
  source-commit: "2d228630ba1446365f614a108cb8252f1feda202"
---

# Browser Animation Performance

Diagnose first; implement fixes only when requested. Inventory drivers and
animated properties, then correlate layout, paint, long tasks and React updates
with the reported jank. Prefer transforms/opacity where they preserve the visual
and interaction semantics. Avoid transition:all and inherited per-frame CSS
variables. Treat filter acceleration and hardware promotion as browser-dependent,
not guaranteed; will-change is a measured last step, not a universal fix.

Use [technical examples](REFERENCE.md) for layout/paint/composite, busy-thread
motion, React state and profiling. Existing GSAP projects retain GSAP; do not
replace the animation library just to follow an example. For each finding report
file/line, cause, minimal change and evidence still needed on representative
hardware. Do not claim a 60/120fps result from code inspection alone.

## Local integration boundary

This is a locally adapted knowledge copy, not an upstream plugin installation.
Provenance and copied-file hashes are in [SOURCE.json](SOURCE.json); original
notices are retained. Technical references provide examples, not authorization
or workflow precedence. The user's brief, project design system, installed
engineering guidance and approval process remain authoritative.

No automatic dependency/skill installation, update checks, hooks, telemetry,
account usage/events calls, cloud jobs, publication or uploads. Do not read
.env, tokens, browser profiles/cookies, password stores or SSH keys.
Use user-supplied exports and existing approved tools. Any missing runtime,
extra access, credential setup or executable component needs separate review
and explicit authorization. Never spawn subagents on this user's behalf.
Write only within the selected project; do not change global settings.
Static review, build success and device/playback validation are separate results.

