# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.

Note: this project was downgraded from SDK 57 to SDK 54 on 2026-07-19 because the
App Store build of Expo Go available at the time only supported SDK 54 (SDK 55/56/57
builds were stuck in Apple review). Re-check https://expo.dev/changelog before
upgrading again — only bump the SDK once Expo Go for that version is confirmed
live on the App Store, not just published to npm.

Note: `.expo/types/router.d.ts` (typed routes) is only generated/refreshed by
`npx expo start`, NOT by `npx expo export`. After adding a new file under `app/`,
`tsc --noEmit` will report the new route string as invalid until you briefly run
`npx expo start` in the background (~15-20s is enough for it to reach "Waiting on
http://localhost:8081") and stop it again — no need to actually connect a device.

Note: this is an npm workspace monorepo (apps/mobile, apps/web, packages/core).
`react`/`react-dom` are pinned to a single version across the whole workspace via
`overrides` in the root package.json (must match whatever `react-native` in this
app requires) — if the two apps are ever allowed to diverge on React version again,
Metro will bundle two copies and every screen will crash with "Invalid hook call."
If dependencies get into a weird state after a version bump, wipe node_modules +
package-lock.json everywhere and reinstall clean rather than trying to patch
incrementally — an incomplete incremental update once left a stale nested copy of
@expo/cli that caused a confusing, unrelated-looking bundling error.
