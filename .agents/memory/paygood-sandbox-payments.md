---
name: PayGood sandbox payments
description: Merchant-specific PayGood sandbox payment behavior and safe test workflow.
---

The IAA PayGood sandbox merchant rejects `POST /payments` requests using `amount` and `currency` with “Raw amount compatibility is disabled.” Create or reuse a one-time catalog price and submit its `priceId` instead. A successful API response can remain `pending` briefly, so confirm the final payment status through the merchant payment list.

**Why:** PayGood's general API supports raw amounts, but this merchant's sandbox configuration disables that compatibility path.

**How to apply:** For future sandbox payment tests, use a USD one-time catalog price, a sandbox customer and payment instrument, and verify the eventual payment status before reporting success.
