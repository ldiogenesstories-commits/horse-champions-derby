# Horse Champions Derby

A family reimagining of Sega's Derby Owners Club: raise, train, groom and race your own horse, then breed the next generation. Paper-craft art, web-first, phone-friendly.

## Run
```
npm install
npm run dev        # local dev server (open on your phone via the LAN address)
npm run build      # single-file build in dist/index.html
npm run sim:test   # headless race balance check
```

## Phone apps (test wrapper)
`android/` and `ios/` are [Capacitor](https://capacitorjs.com) projects around the same web build.
After changing the game, run `npm run app:sync`, then open `android/` in Android Studio or
`ios/App/App.xcodeproj` in Xcode.

The **Phone test builds** workflow on GitHub builds both on every merge to `main`. Its run number
is the apps' build number; a store build made by hand needs a higher one (`BUILD_NUMBER` for
Android, "Build" in Xcode). From a run's page, download:
- `android-test-apk`: a debug APK to install on an Android phone
- `ios-simulator`: the app for Xcode's simulator, and a screenshot of it starting up

Putting it on a real iPhone needs signing with an Apple account. The app talks to the same
Supabase project as the website, so anything made while testing is real data there.

## Deploy (Vercel)
Import this repo in Vercel; it detects Vite. Build command `npm run build`, output `dist`.
Family play uses Supabase Realtime. The project URL and publishable key in `src/net/config.ts`
are public by design; they can be overridden with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Testing family play without the internet
Open the built file (or add `?local` to the URL) in several tabs of one browser: rooms link the tabs
directly, no server needed.

## Play stats
`src/stats/` decides what is recorded and where it goes. It is off until one of the two routes in
`src/stats/config.ts` is switched on; until then the age question never shows.
- **13 and up:** set `VITE_POSTHOG_KEY` in Vercel. Players are asked first, and can switch it off in Options.
- **Under 13:** a smaller set, to our own Supabase. Run `supabase/stats.sql`, then set `VITE_KIDS_STATS=on`.
  Keep this off until a children's-privacy lawyer has approved it.
- Open the game once with `?tester=1` on your own devices so they can be filtered out (`?tester=0` undoes it).
- Add an event in `Events` in `src/stats/stats.ts`, then call `track()`. Never send anything a player typed.

## Layout
- `src/sim/` race engine (seeded, fixed-step), field and foal generation, growth rules (bands, hidden peaks, tiers)
- `src/game/` Phaser race scene, portraits, full-body horse, jockey, barn critters, names
- `src/training/` the six drills, grooming kit, jockey room, grades
- `src/career/` 25-race career, retirement cards + QR, breeding
- `src/stats/` play stats: age question, consent, tracking
- `src/net/` family-play rooms (Supabase Realtime or local tabs) and the lobby
- `src/main.ts` stable hub, race office, results and the glue
