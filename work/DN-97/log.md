### 2026-12-26T12:52:59Z
Created.

### 2026-12-26T12:57:19Z
Seen in CI on #261 (run 51949168033, e2e 4, xiaomi-17-ultra), a branch with only unused code: e2e/passkey.spec.ts:196 expected the reader's spot under the card, y 472 against the card's end 736.5. The card's height looks like the one before the passkey step. To find out: is it only measured too early, or can the card really lie over the spot for a moment?
