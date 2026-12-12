---
name: PayGood collector package
description: Known package-registry incompatibility for PayGood's official React payment collector.
---

The official `@paygood1/collect-react` package and its `@paygood1/collect-core` dependency currently declare Vite 8.2.2 as a runtime dependency. Replit's package firewall returned HTTP 403 when pnpm tried to fetch that Vite package. Checked releases 0.17.0, 0.16.0, and 0.15.0; they share this dependency.

**Why:** A supported card collector keeps raw payment details out of the application server. Bypassing the package firewall or replacing the official collector with an unverified form could compromise payment security.

**How to apply:** Before resuming PayGood checkout work, verify whether PayGood has corrected the package metadata. If not, ask whether to wait for the official SDK fix or implement a lower-level Basis Theory collector with explicit integration testing. Never bypass the package firewall.
