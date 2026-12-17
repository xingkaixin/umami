# Upstream tracking

This fork selectively ports changes from [umami-software/umami](https://github.com/umami-software/umami).
Its original source is the Umami 3.3.1 snapshot. The package version is not an
upstream synchronization marker.

## Review checkpoints

Last reviewed: **2026-12-17** against fork commit `349a8274cf88e2631bde18088dee8b947043f42c`.

| Upstream branch | Reviewed through | Release context |
| --- | --- | --- |
| `master` | [`71b7be542490e6b7b342e4cf6873af592fbc1833`](https://github.com/umami-software/umami/commit/71b7be542490e6b7b342e4cf6873af592fbc1833) | v3.5.1 and the following dependency security updates |
| `dev` | [`7644cd5c13b3ff11c2ef80ac7f184e445e0baa46`](https://github.com/umami-software/umami/commit/7644cd5c13b3ff11c2ef80ac7f184e445e0baa46) | 41 new non-merge commits since `d583a1774`, through 2026-12-16 PST |

These are review checkpoints, not merge bases or claims of feature parity.
The review compared release changes and relevant source code with the fork's
existing selective ports. Older deferred work stays in the decisions below;
it does not need another discovery pass unless its scope or implementation changes.

## 2026-12-17 review

`master` was unchanged. The review excluded both previous checkpoints,
`71b7be542490e6b7b342e4cf6873af592fbc1833` and `d583a1774123f35c1cea75d201468ffcaa8a6b6b`.

### Ported

| Upstream commit | Behavior | Adaptation |
| --- | --- | --- |
| [`68e2b620c51c15835a3151622b20126cd087c3ed`](https://github.com/umami-software/umami/commit/68e2b620c51c15835a3151622b20126cd087c3ed) | Enforce a share's disabled `Filters` setting on the server, including property filter params and `body.filters` | Strip params in `parseRequest` and keep `eventType` on `/events` and `distinctId` on session `/activity`; skipped upstream GET `/journeys` and new en-US key |
| [`4387d913e5ce609e15bdaf284a76b4eaa59ce7d8`](https://github.com/umami-software/umami/commit/4387d913e5ce609e15bdaf284a76b4eaa59ce7d8) | Hide team `accessCode` in team lists for globally view-only callers | Pass `auth.user.role` into Drizzle `getUserTeams` and require admin or `websiteUpdate` alongside `teamUpdate` |
| [`dce3cb71b18c3bd305caa1a5bd17ced84b98fdf9`](https://github.com/umami-software/umami/commit/dce3cb71b18c3bd305caa1a5bd17ced84b98fdf9) | Prevent saved segments, active filters and table searches from overriding each other and isolate `match` groups | Assign free numbered keys via `getFreeFilterKey`, track `segmentKeys`/`segmentMatch`/`searchKey` in `getColumnFilters`, `getHeatmap` and `getRevenueMetrics`; skipped ClickHouse `hasEventColumnFilter` |
| [`0952ca27646fddf960175140610b8a14caaaaffe`](https://github.com/umami-software/umami/commit/0952ca27646fddf960175140610b8a14caaaaffe) | Keep multi-value filter items containing commas intact | Escape/unescape `\\` and `,` via `joinFilterValues`/`splitFilterValues` across `params.ts`, D1 property filters, filter UI components and cohort action values |
| [`d3c596d4b21cd9f29fb7ac6d4df406ed9d782bfc`](https://github.com/umami-software/umami/commit/d3c596d4b21cd9f29fb7ac6d4df406ed9d782bfc) | Count distinct realtime visitors across the full time window instead of summing per-minute buckets | Adapted to SQLite/D1 using a single `events` CTE plus `union all` total row instead of `GROUPING SETS` |
| [`4989ed305d09ea05b8c0ec9422cf779c97757432`](https://github.com/umami-software/umami/commit/4989ed305d09ea05b8c0ec9422cf779c97757432) | Prevent a single event from satisfying consecutive funnel steps | Carry `event_id` through D1 funnel level CTEs and require `we.event_id != l.event_id` |
| [`c90eab993cfd441b5882c1cff65c830298c2a0bf`](https://github.com/umami-software/umami/commit/c90eab993cfd441b5882c1cff65c830298c2a0bf), [`6e2db02f00ffbcbd4c4fba5f1dab64364b0f47ee`](https://github.com/umami-software/umami/commit/6e2db02f00ffbcbd4c4fba5f1dab64364b0f47ee), [`301a4691a5cd95ca00b5b95ce05ae486fef40774`](https://github.com/umami-software/umami/commit/301a4691a5cd95ca00b5b95ce05ae486fef40774), [`3b682c36dbcfb517935ef64b8ec1091ba9034e3b`](https://github.com/umami-software/umami/commit/3b682c36dbcfb517935ef64b8ec1091ba9034e3b) (breakdown part only) | Report `cls: 0` for stable painted pages when `layout-shift` is supported, flush pending shifts via `takeRecords()`, and include 0-CLS rows in performance breakdowns | Exclude `NULL` metric rows in D1 `getPerformanceMetrics` and drop the `> 0` filters in `Performance.tsx`; deferred per-metric `count` API/card changes and MCP updates |
| [`b78720edf9ee0f87b704150f5d4608cadf8deb97`](https://github.com/umami-software/umami/commit/b78720edf9ee0f87b704150f5d4608cadf8deb97) | Block `input[type="hidden"]` in recordings and strip query strings and fragments from recorded URLs | Applied to `src/recorder/index.js` while retaining `data-*` script config; added `src/recorder/index.test.ts` to the Vitest DOM project |
| [`13706ad5e3ae720fa5ef6ba97d5bca481c0ef4f9`](https://github.com/umami-software/umami/commit/13706ad5e3ae720fa5ef6ba97d5bca481c0ef4f9) | Hide Segments and Cohorts tabs in the filter dialog on mixed boards with multiple entities | Applied to the fork's react-zen 0.x `FilterEditForm` |
| [`f9b577c1d6d5a0aaabba68333f942690d2094f70`](https://github.com/umami-software/umami/commit/f9b577c1d6d5a0aaabba68333f942690d2094f70) | Respect `BASE_PATH` for layout icons and manifest assets | Prefix `layout.tsx` `<link>` hrefs with `process.env.basePath` and make manifest icon paths relative |
| [`32d9339b095e5b1076f3f76139de3a3950c04ffa`](https://github.com/umami-software/umami/commit/32d9339b095e5b1076f3f76139de3a3950c04ffa), [`a76977b1c3acc52eef03af5c34ebcc92e5061822`](https://github.com/umami-software/umami/commit/a76977b1c3acc52eef03af5c34ebcc92e5061822), [`ba96c23081bab00687debf2f3097c0c00ff2a565`](https://github.com/umami-software/umami/commit/ba96c23081bab00687debf2f3097c0c00ff2a565) | Correct Simplified Chinese, Korean and Russian translations | Limited strictly to keys existing in the fork's `en-US.json`; kept existing fork Chinese labels (`funnel`, `journey`, `retention`, `breakdown`, `filters`) and Russian `visit-duration` |

### Other decisions

| Status | Changes | Decision |
| --- | --- | --- |
| Already covered | Funnel first-step page filters (`bd906e7f1` ClickHouse part), funnel/goal board unavailability (`d978829e6`) | D1 `getFunnel` already applies `filterQuery` only to `level1`, and `BoardFunnel`/`BoardGoal` already show unavailable on mismatched websites |
| Deferred | AI traffic reports and automated request tracking (`8fdb36b0c`), built-in filters on funnel steps (`201cccf65` and remaining `bd906e7f1`), linked board panel badges (`7f8447b6e`), performance per-metric counts/empty cards (`3b682c36d` remainder), comparison date muted styling (`1b9c3525a`), component picker tweaks (`61ceab2db`), optional dead-code/devDependency cleanups (`2195a973b`, `321c2b7e0`, `5f4985d56`, `79fbd8cd5`, `c09ea91ff`) and Prisma/ClickHouse report tests (`81bbd9da9`) | Conservative policy for new features and non-bug refactors; revisit only when needed |
| Not applicable | NUL stripping for Postgres (`a1de3505f`), ClickHouse website-reset sparklines (`8da17fa8b`), error-tracking fixes (`587ce259f`, `fe91da519`), user-config upload (`94292126e`), board entity switcher (`988cd4f84`), react-zen 1.x breadcrumbs/BarChart/modal removals (`acab9ecef`, `e47729cbd`, `dd0a69d30`), Netlify config (`1b6f09997`) and new-feature i18n keys (`38c5858f2`, `91ce1eb8a`) | D1 accepts NUL and deletes rows on website reset; the other features, runtimes or UI components are absent from this fork |

## 2026-12-12 review

`master` was unchanged. The review excluded both previous checkpoints,
`71b7be542490e6b7b342e4cf6873af592fbc1833` and `1cf3962e26551e1c74b67740ee97704fc0008a04`.

### Ported

| Upstream commit | Behavior | Adaptation |
| --- | --- | --- |
| [`403807fb429ffd15633e5f0784d5d9a37b9f5f57`](https://github.com/umami-software/umami/commit/403807fb429ffd15633e5f0784d5d9a37b9f5f57) | Check raw team and base path prefixes before decoding encoded separators | Keep the read-only token policy, relative API URL handling and separate token-management route guards |
| [`04b3c661ccc8aa08a2515672e730149d8e1142fa`](https://github.com/umami-software/umami/commit/04b3c661ccc8aa08a2515672e730149d8e1142fa) | Revoke link and pixel shares on deletion | Use a D1 batch and reject legacy tokens for missing or soft-deleted entities |
| [`a0e945f3ec3e35a2a8719bcf448aa80b4b1c8918`](https://github.com/umami-software/umami/commit/a0e945f3ec3e35a2a8719bcf448aa80b4b1c8918) | Restrict heatmap previews to the configured website origin | Check the resolved URL before returning the iframe snapshot |
| [`7f38a87de88a3cdbf4732353559ae1ed382114e8`](https://github.com/umami-software/umami/commit/7f38a87de88a3cdbf4732353559ae1ed382114e8) | Pin GitHub Actions by SHA | Verified release tags for all five actions in the Cloudflare workflow, keeping their current major versions |
| [`8ef14447883995a2d6482d244f2f32b55a1f97c4`](https://github.com/umami-software/umami/commit/8ef14447883995a2d6482d244f2f32b55a1f97c4) | Prevent duplicate team membership on simultaneous joins and invitations | Use one conditional INSERT in D1 and retain the existing duplicate-member response. Existing rows are untouched |
| [`ea26376aec46aaaee191ea871b9457308b91feff`](https://github.com/umami-software/umami/commit/ea26376aec46aaaee191ea871b9457308b91feff) | Limit event and session data to the first 50 flattened properties per payload | Stop collecting properties once 50 rows have been produced |
| [`b590fe772696db352d7173d53c21c7c61fd53546`](https://github.com/umami-software/umami/commit/b590fe772696db352d7173d53c21c7c61fd53546) | Bound event types and paging fields to positive signed 32-bit integers | Validate in shared Zod schemas before computing offsets or issuing queries |
| [`f28d429946ed37f53dac6f22b6d832913cf20f63`](https://github.com/umami-software/umami/commit/f28d429946ed37f53dac6f22b6d832913cf20f63), [`b0a5ba85005865bf8819e7bb230e642f3e86f5c5`](https://github.com/umami-software/umami/commit/b0a5ba85005865bf8819e7bb230e642f3e86f5c5), [`8c88831a53b672acbd25041213bd660e222d8ac1`](https://github.com/umami-software/umami/commit/8c88831a53b672acbd25041213bd660e222d8ac1) | Keep vertical click positions and use representative preview dimensions for each viewport group | Use the widest matching breakpoint and the most common recorded width. Preserve the weighted sizing for scroll reports |
| [`533c4552443b44b6f0bd0fa6cc30171d52ea96bc`](https://github.com/umami-software/umami/commit/533c4552443b44b6f0bd0fa6cc30171d52ea96bc), [`7f3d214d04c8e4bf2aee8b453b04e38a832545b7`](https://github.com/umami-software/umami/commit/7f3d214d04c8e4bf2aee8b453b04e38a832545b7) | Keep the scroll overlay aligned with the preview and stabilize canvas width | Size the overlay to the content and reserve the scrollbar gutter in the existing heatmap view |
| [`e94bf29119b3e454b455cc8ceb34593ac5719af7`](https://github.com/umami-software/umami/commit/e94bf29119b3e454b455cc8ceb34593ac5719af7) | Keep calendar comparisons aligned through daylight saving transitions | Ported the range calculation only. Pass the timezone to the D1 overview and individual reports. The stats requests use compareTimezone to keep UTC date-property filtering intact |
| [`d02ad65d21ec0896a2f7b6710c21707b3a25826e`](https://github.com/umami-software/umami/commit/d02ad65d21ec0896a2f7b6710c21707b3a25826e), [`ab0ac1fc20d5839eed8e27916eb317569eaae8d9`](https://github.com/umami-software/umami/commit/ab0ac1fc20d5839eed8e27916eb317569eaae8d9) | Normalize legacy picker aliases and use a fixed test instant | Share the alias table between API and picker, including the Argentina aliases and the Jayapura correction needed for parity |
| [`72778fba50f402e85661995841cc25712de194bf`](https://github.com/umami-software/umami/commit/72778fba50f402e85661995841cc25712de194bf), [`4927349967ec4d78ebee85e80981c3f86209bd08`](https://github.com/umami-software/umami/commit/4927349967ec4d78ebee85e80981c3f86209bd08) | Remove future half-day buckets and run event comparison queries concurrently | Clamp the end once in the D1 list chart query for websites, links and pixels. Keep the existing event response shape |
| [`e3f7e797e53d5ae1360b7392b6a96dd63f628ce4`](https://github.com/umami-software/umami/commit/e3f7e797e53d5ae1360b7392b6a96dd63f628ce4), [`4adae146c9ae8a2f2654d089d118512b1b2962f1`](https://github.com/umami-software/umami/commit/4adae146c9ae8a2f2654d089d118512b1b2962f1), [`c270c9cc9615e26ce67111736ed7237231f67ac6`](https://github.com/umami-software/umami/commit/c270c9cc9615e26ce67111736ed7237231f67ac6) | Carry omitted duration units forward, skip untyped expanded metrics requests and show untranslated API errors | Use the original server message when the translation is missing |
| [`060d07f23e89585cdd94b6d6dbb3b7d8f7f7ee03`](https://github.com/umami-software/umami/commit/060d07f23e89585cdd94b6d6dbb3b7d8f7f7ee03) | Keep the final board row and recover empty layouts in edit mode | Share the row factory and sanitization between the existing board and dashboard editors |
| [`bc60c88e8c77b96eb395a8860fee02324c1cf396`](https://github.com/umami-software/umami/commit/bc60c88e8c77b96eb395a8860fee02324c1cf396), [`83658dda4aa1cf95c2432734387b45abba589c25`](https://github.com/umami-software/umami/commit/83658dda4aa1cf95c2432734387b45abba589c25), [`56e646f53913809f95ed814ae0f78b1a9cb1cd11`](https://github.com/umami-software/umami/commit/56e646f53913809f95ed814ae0f78b1a9cb1cd11) | Prevent overlapping weekly labels, allow mobile filter menus to scroll and correct Japanese translations | Retain react-zen 0.255 and use its available-height rules. Limit translations to local keys |

### Other decisions

| Status | Changes | Decision |
| --- | --- | --- |
| Already covered | Tracker isolation (`7e6891396`), portable CI (`23f3ceedf`), numeric expanded views (`f1e051d34`) | The local tests already restore listeners, timers and history. CI uses a GitHub-hosted runner. D1 returns numeric pageview totals and the table already formats numbers |
| Deferred | react-zen 1.x, Tailwind, Recharts, redesigned navigation, tables, filters, forms, board sources and share settings | Keep the existing UI and board permission model. Revisit styling, hydration and navigation fixes tied to those new components with the redesign |
| Deferred | User config API, installation inventory, update checks, theme options, Tajik, session property pages, new compare chart, goal and funnel overview endpoints and expanded breakdowns | Separate functionality and storage or query work. Retain current report routes and preferences |
| Deferred | Dependabot schedule (`bf8ba941f`) | Upstream targets `dev`. Automatic update PRs for this fork are a separate workflow decision |
| Not applicable | ClickHouse escaping and hourly reset rollups, Prisma startup, Docker, cloud CD, hosted quotas, Google integrations, annotations and error-report UI | These services, pages and deployment paths are absent from this fork |

## 2026-12-03 review

Reviewed against fork commit `31c67ef7e072b18cf47c9f075299b8d6f208ebd7`.

### Ported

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

### Other review decisions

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
