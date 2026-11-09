# HabitBar

A menu-bar habit and hobby tracker for macOS (also runs on Windows/Linux). It sits at the top of your screen next to the clock, shows today's progress (for example `3/5`), and opens a popup with your goals, dashboard and calendar.

## Features

- **Goals:** daily, weekly (e.g. 3x per week) or monthly targets, each with an emoji, color and category
- **Quick check-ins** from the menu-bar popup, plus back-filling past days
- **Dashboard:** completion % and bar charts per week, month and year, with a progress bar for every goal
- **Calendar:** month view and a year-at-a-glance heatmap, colored by how much you completed
- **Streaks:** current and best streak per goal (weekly/monthly goals count by period)
- **Notes on every goal**, plus an optional **target date** with a countdown (for example "finish the course by 31 Dec")
- **Check-in notes:** tap the pencil on a habit to record what you did that day
- **Journal and mood:** rate your mood 1 to 5, tag how you feel (calm, anxious, motivated, ...) and write a diary entry. The Journal tab shows mood by day, which goals go with better days (last 90 days), and all entries. The Calendar has a Mood view.
- **Export for analysis:** save any month or year as an AI-ready Markdown report or a CSV spreadsheet (see below)
- A **daily reminder** notification and **launch at login**
- **Backup / restore** of everything as JSON. Data is stored locally and never leaves your computer unless you export and share a file.

## Export a month or year for AI analysis

Open **Journal > Export month or year for AI analysis** (or Settings > Export report). Pick Month or Year, choose a format, and click **Save file**. You can also click **Copy report text** and paste it straight into a chat.

- **AI-ready report (Markdown):** summary, goals with streaks and target dates, goal notes, mood breakdown, how mood lines up with each goal, and a day-by-day log with journal text and check-in notes.
- **Spreadsheet (CSV):** one row per day with mood, feelings, which goals were done, the journal and check-in notes.

To analyze it, attach the file in a Claude chat and ask something like: "What patterns do you see between my habits and my mood this month?" The report contains your private journal, so share it only with services you trust. The app itself never sends anything anywhere.

## Run it (development)

```bash
npm install
npm start
```

## Build the .dmg (on a Mac)

```bash
npm install
npm run dist
```

The installers appear in `dist/`: one for Apple Silicon (`arm64`) and one for Intel (`x64`).
Open the `.dmg`, drag **HabitBar** into **Applications**, and launch it. The icon appears in the menu bar.

### No Mac handy? Build it on GitHub

1. Push this folder to a GitHub repository.
2. Open the **Actions** tab, choose **Build HabitBar DMG**, and click **Run workflow**. Download the `.dmg` files from the run's artifacts.
3. To publish a download link for others, push a tag such as `v1.0.0`. The DMGs are attached to the GitHub Release automatically.

## Sharing with other people (important)

The build is **unsigned**, so macOS Gatekeeper will warn people the first time. They can open it with right-click > **Open**, or in **System Settings > Privacy & Security > Open Anyway**. For a smooth install with no warning, sign and notarize the app with an Apple Developer account (US$99/year): set `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` in the build environment and add `"notarize": true` under `build.mac` in `package.json`.

## Project layout

```
src/main.js       menu-bar tray, popup window, storage, reminders
src/preload.js    safe bridge between the UI and the main process
src/stats.js      date math, percentages, streaks, mood insights (unit-tested)
src/report.js     builds the Markdown / CSV export (unit-tested)
src/renderer.js   UI: Today, Stats, Calendar, Journal, Goals
src/styles.css    light/dark theme
test/             npm test
```
