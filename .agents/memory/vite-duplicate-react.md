---
name: Vite duplicate React on lazy pages
description: Why "Invalid hook call" appeared in the sustainers web app and how to keep it from returning.
---
Lazily loaded pages with heavy deps (three, R3F, recharts) made Vite re-optimize dependencies mid-session, producing two React chunks and "Invalid hook call". Only one React version is installed; `resolve.dedupe` alone did not prevent it.

**Why:** Vite's optimizer only pre-bundles deps it discovers at startup.

**How to apply:** when adding a heavy dependency used only by a lazy page, add it to the web app's `optimizeDeps.include`.
