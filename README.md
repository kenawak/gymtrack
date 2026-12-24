# GymTrack

An offline gym log that runs as a **Telegram Mini App** and installs as a **PWA**. Tap the muscles you want to train, log your sets, and watch your numbers go up.

Based on GymMane by InlitX.

## What it does

- **Plans you can stick to.** Nine ready-made plans (Starter Full Body, Push Pull Legs, Upper / Lower, Strength Basics, Home No Equipment, Home Dumbbells, Glutes & Legs, Lean & Fit, Busy Week) or one built from five questions: goal, gym or home and the kit you have, days a week and which days, session length, focus muscles and experience. Every movement resolves to an exercise you can actually do with your kit. Today shows the day's workout; rep targets, rest times and automatic weight increases (double progression) are built in.
- **Body map → session.** Tap muscles front and back, get a suggested workout, swap or add exercises, start.
- **Live workout.** Animated drawing for each exercise, reps and weight steppers prefilled from last time, warm-up, drop and failure sets, a rest timer with a bell and haptics, and a pill that follows you around the app while a workout runs.
- **515 exercises** with animated drawings, steps, muscles worked, and your own history and estimated 1RM chart.
- **Progress.** Total volume, a consistency heatmap, weekly volume, a 30-day muscle map and your best lifts.
- **Routines** you can build, edit, start, or save from any past workout.
- **Levels, streaks, records and 36 medals,** with medal art made for GymTrack.
- **Your data stays on the device.** No account and no server. JSON backup and restore; in Telegram the backup is copied as text.

## AI coach

`functions/api/coach.ts` is a Cloudflare Pages Function that calls Claude (`claude-opus-5-5`, structured JSON output, server-side refusal fallback). It:

- builds a plan from goal (lose weight, gain weight, muscle, strength, fitness), body stats, training days, session length, kit, experience, favourite exercises and anything to avoid;
- revises the plan from a plain-language request ("swap bench for incline dumbbell press", "my knee hurts");
- writes a day of meals for calorie and macro targets that the app calculates itself (`src/lib/nutrition.ts`, Mifflin–St Jeor), respecting diet (including Orthodox fasting), cuisine and foods to avoid.

Every exercise the model returns is checked against the catalogue and the person's kit before it reaches the app. Without the coach (no key, offline, daily limit reached) the app falls back to the rule-based planner, with the person's favourites swapped in.

Set these as encrypted secrets in Cloudflare (Pages → gymtrack → Settings → Variables and secrets), then redeploy:

- `ANTHROPIC_API_KEY`: turns the coach on.
- `TELEGRAM_BOT_TOKEN`: verifies Telegram users so they get the higher daily limit (25 requests a day, against 8 per IP on the open web). Limits are counted in the `AI_LIMITS` KV namespace.

## Run it

```sh
pnpm install
pnpm dev            # http://localhost:5173
pnpm build          # static site in dist/, with service worker
node scripts/shots.mjs http://localhost:5173 shots   # phone screenshots of every screen
```

## Telegram

Live at [@GymTrackAppBot](https://t.me/GymTrackAppBot) (tap **Train**), and on the web at https://gymtrack-eq7.pages.dev.

The app works as a Mini App without any backend. Deploy `dist/` to any HTTPS static host, then in [@BotFather](https://t.me/BotFather):

1. `/newbot` (or pick an existing bot).
2. `/newapp` to register a Mini App with the deployed URL, or *Bot Settings → Menu Button* to open it from the chat.

Inside Telegram the app uses Telegram's back button, haptics, safe areas and colors, asks before closing while a workout runs, and prefills your first name.

Storage is per context: the Telegram Mini App and the installed PWA each keep their own data on the device. Move data between them with backup and restore.

## Data and assets from GymMane

`scripts/import-gymmane.mjs` pulls these from [GymMane](https://github.com/InlitX/GymMane) and writes them into the repo. Re-run it to pick up upstream changes:

```sh
pnpm import:gymmane
```

| What | Where | From |
|---|---|---|
| Exercise catalogue (515), timed/cardio modes | `src/data/exercises.json` | `lib/catalog/exercise_catalog.dart` |
| Body map, male and female | `src/data/body.json` | `lib/catalog/body_svg*.dart` |
| Exercise drawings (2–3 frames per file) | `public/art/` | `assets/art/` |
| Rest bell | `public/sounds/rest-over.wav` | `assets/audio/` |

The drawings are 27 MB in total, so the service worker caches each one the first time it is shown. *Settings → Save all drawings for offline* fetches the rest.

## License

The code is [GPL-3.0](LICENSE). The medal art in `public/badges/` and the plan engine are original to GymTrack. It is based on GymMane by InlitX, whose additional term under GPL section 7(b) requires keeping the attribution "Based on GymMane by InlitX"; the app shows it under *You → About*.

The exercise drawings in `public/art/` come from [Workout Guide](https://github.com/bryllim/workout-guide) by Bryl Lim, [Everkinetic](https://github.com/everkinetic/data) and [Open Exercise Art](https://github.com/AlexMollard/Open-Exercise-Art) by Alex Mollard, and stay under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See GymMane's [CREDITS.md](https://github.com/InlitX/GymMane/blob/main/CREDITS.md) for how each was made.

Fonts: Nunito, Archivo and Space Mono, under the SIL Open Font License. Icons: [Phosphor](https://phosphoricons.com) (MIT).
