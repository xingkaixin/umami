# Upstream tracking

This fork selectively ports changes from [umami-software/umami](https://github.com/umami-software/umami).
Its original source is the Umami 3.3.1 snapshot. The package version is not an
upstream synchronization marker.

## Review checkpoints

Last reviewed: **2026-12-03** against fork commit `31c67ef7e072b18cf47c9f075299b8d6f208ebd7`.

| Upstream branch | Reviewed through | Release context |
| --- | --- | --- |
| `master` | [`71b7be542490e6b7b342e4cf6873af592fbc1833`](https://github.com/umami-software/umami/commit/71b7be542490e6b7b342e4cf6873af592fbc1833) | v3.5.1 and the following dependency security updates |
| `dev` | [`1cf3962e26551e1c74b67740ee97704fc0008a04`](https://github.com/umami-software/umami/commit/1cf3962e26551e1c74b67740ee97704fc0008a04) | Merged into `master` through 2026-12-01 |

These are review checkpoints, not merge bases or claims of feature parity.
The review compared release changes and relevant source code with the fork's
existing selective ports. Older deferred work stays in the decisions below;
it does not need another discovery pass unless its scope or implementation changes.

## Ported in this review

The source SHAs identify provenance. Implementations are adapted to this fork,
not cherry-picked together with unrelated upstream code.

| Upstream commit | Ported behavior | Adaptation |
| --- | --- | --- |
| [`f8b51b1d8c353a5ce6336e9ae6f9c56c1017d52c`](https://github.com/umami-software/umami/commit/f8b51b1d8c353a5ce6336e9ae6f9c56c1017d52c), [`cd130e47cd0e4e1578fee229d48c90a06bcb6c6a`](https://github.com/umami-software/umami/commit/cd130e47cd0e4e1578fee229d48c90a06bcb6c6a) | Make `hasPermission` synchronous and apply global user role checks to update, delete, team management, website transfer and team website creation permissions | Adapted to existing Drizzle permissions without upstream billing hooks |
| [`1ce6eefb68e2e462956cd7795bf80de4147e9ebe`](https://github.com/umami-software/umami/commit/1ce6eefb68e2e462956cd7795bf80de4147e9ebe) | Re-scope board share tokens to the board's current entities and live owner/team access on every request | Implemented via Drizzle batch queries using `json_each` against D1 |
| [`f2d7a0c0b62fbfd9c507b208d595870e86fde9d7`](https://github.com/umami-software/umami/commit/f2d7a0c0b62fbfd9c507b208d595870e86fde9d7) | Exclude `sessions` from board share access regardless of share parameter flags | Applied directly to `canViewWebsiteSection` |
| [`3241b707123d04e32e4d79d6f36a77a1ab592c93`](https://github.com/umami-software/umami/commit/3241b707123d04e32e4d79d6f36a77a1ab592c93) | Require a signed-in user's own access to list shares for boards, links and pixels | Matches existing `websites/[websiteId]/shares` policy |
| [`f3dc386f985a8665e9300dae2709aeedd59c0318`](https://github.com/umami-software/umami/commit/f3dc386f985a8665e9300dae2709aeedd59c0318) | Require current website access for saved report view, update and delete permissions | Adapted to local `src/permissions/report.ts` without billing checks |
| [`98937e71bd776a44c58190051a58cdac811a5daf`](https://github.com/umami-software/umami/commit/98937e71bd776a44c58190051a58cdac811a5daf) | Build object filters from client `operator` and `value` only | Prevents client-supplied `prefix` or extra fields from entering SQL builders |
| [`b272ba87809de4909aff182931fba2275a0d0dd3`](https://github.com/umami-software/umami/commit/b272ba87809de4909aff182931fba2275a0d0dd3) | Normalize request paths (decoding, slash/dot-segment collapse, case, `basePath`, `/teams/:teamId`, relative `API_URL`) before API token route checks | Adapted to the fork's read-only personal API token policy in `src/lib/api-token.ts` |
| [`4a3cf7add0e76a5358ae07359f8810bb65cc3be9`](https://github.com/umami-software/umami/commit/4a3cf7add0e76a5358ae07359f8810bb65cc3be9), [`1d39cdefc2c462c51123f0ac61eaec7bdcb51abe`](https://github.com/umami-software/umami/commit/1d39cdefc2c462c51123f0ac61eaec7bdcb51abe), [`9203699b131228296e9d03a50fbb17103650f3bc`](https://github.com/umami-software/umami/commit/9203699b131228296e9d03a50fbb17103650f3bc) | Raise security dependency floors (`next`, `cross-spawn`, `terser`) and drop vulnerable `tar` | Removed unused `tar` devDependency instead of upgrading to `8.x`; skipped `effect` override as absent from lockfile |
| [`3084ffcc92ce52fe5ce5f97b6fc1e7effa9223bb`](https://github.com/umami-software/umami/commit/3084ffcc92ce52fe5ce5f97b6fc1e7effa9223bb), [`437d65b1b8fd0244fefdc0f59665b65c41f57451`](https://github.com/umami-software/umami/commit/437d65b1b8fd0244fefdc0f59665b65c41f57451) | Stop delaying tracked link clicks for collector responses; wait only for async/thenable `beforeSend` | Keeps existing `data-before-send` lookup without `window.umamiConfig`; wraps thenable once via `Promise.resolve` |
| [`37ec4024feef010d567782ef9d744a8fca99b15b`](https://github.com/umami-software/umami/commit/37ec4024feef010d567782ef9d744a8fca99b15b), [`27ce7f3c60a8967930407ad76fc23e5255b8daee`](https://github.com/umami-software/umami/commit/27ce7f3c60a8967930407ad76fc23e5255b8daee), [`f212b61bfdae19bb47980d1585b281a88336d7e2`](https://github.com/umami-software/umami/commit/f212b61bfdae19bb47980d1585b281a88336d7e2) | Track page views on `popstate`, keep referrer intact if URL already handled, and ignore hash-only changes | Applied to `src/tracker/index.ts`; captures each navigation's URL and referrer when scheduling the delayed pageview so rapid back navigation does not overwrite pending entries |
| [`3e7e19a55f146ec21b4524bd6924aa213b9fad85`](https://github.com/umami-software/umami/commit/3e7e19a55f146ec21b4524bd6924aa213b9fad85) | Credit filtered revenue referrers/channels to the first event matching traffic-source filters and deduplicate tied first events | Adapted Postgres `DISTINCT ON` to SQLite/D1 `row_number() over (...)` with `event_id` tie-breaker and `coalesce` for nullable D1 source columns |
| [`78791e6e93a10533286f4edddf66f7c81f16d6e9`](https://github.com/umami-software/umami/commit/78791e6e93a10533286f4edddf66f7c81f16d6e9) | Include custom events in visit duration and bounce checks | Single pass for unfiltered `getWebsiteStats`; computes visit-level custom-event flags and duration before event filters/dimension grouping in filtered `getWebsiteStats`, `getBreakdown`, `getChannelExpandedMetrics` and `getSessionExpandedMetrics` |
| [`bef82142e8ff4542247ad7eb96113cc8eabea600`](https://github.com/umami-software/umami/commit/bef82142e8ff4542247ad7eb96113cc8eabea600) | Preserve trailing digits in property filter names | Applied to `parsePropertyFilters` and `serializePropertyFilters` |
| [`825b4335e5c536d4eae291b462f58e73a2b3b914`](https://github.com/umami-software/umami/commit/825b4335e5c536d4eae291b462f58e73a2b3b914) (step-type fix only) | Match funnel `path` steps only against pageviews and `event` steps only against custom events | Ported `event_type` filtering to D1 `getFunnel`; deferred the new `strict` order option |
| [`a27ede68a9a267083374239e85a779ff06fc7f6f`](https://github.com/umami-software/umami/commit/a27ede68a9a267083374239e85a779ff06fc7f6f) | Accept single-label hostnames in `DOMAIN_REGEX` | Applied directly to `src/lib/constants.ts` |
| [`397a8ed043525a2e26ab914a1e8eb17537f8c24b`](https://github.com/umami-software/umami/commit/397a8ed043525a2e26ab914a1e8eb17537f8c24b), [`1cf3962e26551e1c74b67740ee97704fc0008a04`](https://github.com/umami-software/umami/commit/1cf3962e26551e1c74b67740ee97704fc0008a04) (`error.tsx` only) | Add recoverable `src/app/(main)/error.tsx` route error boundary using `reset` | Made `reset` optional and fall back to `window.location.reload()` because vinext's server error boundary render passes `{ error }` without `reset` |
| [`19564c80fb9bc0cafbd180bf460b8e95be1bd2d2`](https://github.com/umami-software/umami/commit/19564c80fb9bc0cafbd180bf460b8e95be1bd2d2) (locale fallback only), [`05d6bc5d16924353cda65bf4f09dd77692dea110`](https://github.com/umami-software/umami/commit/05d6bc5d16924353cda65bf4f09dd77692dea110), [`32830c38e6e4417221ea5de552038c7aec977d51`](https://github.com/umami-software/umami/commit/32830c38e6e4417221ea5de552038c7aec977d51), [`fc9b1256dada8628590518fee361119998f67139`](https://github.com/umami-software/umami/commit/fc9b1256dada8628590518fee361119998f67139) | Deep English fallback for missing translations, default to English while loading, fix `ur-PK`/`si-LK`/`ga-ES` date locales and Russian `breakdown` label | Skipped the Google Ads account picker from `19564c80` |

## Other review decisions

| Status | Changes | Decision |
| --- | --- | --- |
| Already covered | Required 2FA, atomic attempt reservation, share revocation and section/row permissions, team/password permissions, entity ID conflicts, website transfers, collection input and cache-token binding | Existing D1 and permission implementations cover the relevant behavior |
| Already covered | Anonymous session claims, identified visit reuse, elapsed-period comparison, timezone/date fixes, recorder performance fixes, replay navigation/IDs, team website switcher, session referrers, 12/24-hour preference and `period` query parameters | Retain the existing implementations; do not replace them with upstream Prisma/PostgreSQL code |
| Already covered | Security dependency floors after v3.5.0 | Existing lockfile/overrides cover the relevant packages, including Undici, Zod, fast-uri, serialize-javascript, sucrase and minimatch |
| Deferred | Chart-bar date drill-down (and touch double-tap `2766ddb4`), retention shading and mobile Dashboard navigation | Optional frontend enhancements; this batch contains security and bug fixes only |
| Deferred | Annotations | Separate feature requiring a new D1 table, CRUD and chart markers |
| Deferred | `window.umamiConfig`, client salts and fixed server salts | Separate tracker configuration work; retain the current daily/weekly/monthly server rotation |
| Deferred | Browser error tracking | Separate feature requiring D1 storage, collection, issue queries, quotas and retention |
| Deferred | API keys, MCP, typed API client, redesigned analytics routes and event-response `visitId` | Separate API compatibility and authentication work |
| Deferred | `IGNORE_ASN` (`8801f6b1`) | Optional traffic filtering; if needed later on Workers, read `request.cf?.asn` directly instead of downloading GeoLite2-ASN |
| Deferred | Funnel strict order option (`825b4335`), maximized funnel/goal views (`3f5cc5c9`, `67eda323`, `a2bf8990`, `1cf3962e` timing) and Event properties board component (`46f1fddf`, `6e8b51ea`, `f41f01da`, `176febd9`, `4584b42e`, `e7b60261`) | Optional analytics/dashboard features; revisit only when needed |
| Deferred | Remaining UI changes, including device/unknown labels, language menu, preferences popover, form label spacing (`44ae0874`) and update-notice styling | Revisit when those interfaces are in scope |
| Not applicable | Google Ads/Search Console (`19564c80` Ads UI, `16626e96`, `97420fc8`, `6e90e122`), paid-plan restrictions and generated API client updates (`bcec3914`, `4dd971b3`, `fb138afe`) | Depend on upstream commercial Cloud services or unused generated client |
| Not applicable | Redis session/cache fixes, Docker/Podman (`1340e6c4`), PostgreSQL/ClickHouse-specific changes (`b7c37ba2`, `24a652e6`, `1cf3962e` ClickHouse/geo build), stray upstream files (`8be2d1e5`, `6fd5ce9a`) | Those runtimes or files are absent from this fork |
| Retained fork behavior | Public config loading and explicit strong administrator creation | Keep the existing configuration flow and administrator setup |

## Next review

1. Read this file before searching upstream history. Keep `origin` pointing to
   `xingkaixin/umami`.
2. Fetch both upstream branches before comparing them so both checkpoints are
   available in a fresh checkout. Keep local tracking refs without merging:

   ```sh
   git fetch --no-tags https://github.com/umami-software/umami.git \
     master:refs/remotes/upstream/master dev:refs/remotes/upstream/dev
   git log --no-merges --oneline upstream/master ^<master-checkpoint> ^<dev-checkpoint>
   git log --no-merges --oneline upstream/dev ^<master-checkpoint> ^<dev-checkpoint>
   ```

3. Exclude both checkpoints so a commit reviewed on `dev` is not reviewed again
   when it reaches `master`. Check actual code and fork history before marking a change as missing.
   Consult the deferred decisions instead of rediscovering older candidates.
4. Record each selected source SHA and its adaptation. Advance each branch's
   checkpoint only after reviewing its new commits, even if none are ported.
   A failed or partial review must leave that checkpoint unchanged.
