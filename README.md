# RunPK: Pakistan races and virtual medal runs

A mobile app (React Native + Expo) that lists:

- **Pakistan**: every upcoming 5K, 10K, half marathon, marathon and ultra the scraper can find (Lahore, Karachi, Islamabad, Sukkur and more).
- **Virtual**: runs and challenges worldwide that post a physical medal to you.
- **Free Runs**: events with no entry fee that still give a medal, T-shirt or gifts.
- **Saved**: your favourites, with local reminders.

Each event shows its name, date, city or "virtual", distances, registration link, deadline (when the organiser publishes one), fee, and whether it gives a medal. You can search and filter by city (chips on the Pakistan tab), distance, date, virtual or in-person, and medal.

For virtual runs, the app also shows **whether the medal ships to Pakistan**, read from each organiser's shipping policy or event text:
- **Ships to PK**: names Pakistan or says worldwide/global shipping.
- **Intl shipping**: ships internationally, but Pakistan isn't named.
- **No PK shipping**: for example "shipping to USA only".
- **Not stated**: ask the organiser before you pay.

The detail page quotes the sentence it found. Use the ✈️ Ships to PK chip to filter.

**Nothing is hand-typed.** The `pipeline/` scraper reads the source websites live, de-duplicates the results, drops past events and writes `events.json`. The app downloads that feed. Pull down on any list to refresh.

```
pipeline/          scraper + API server (Node 20+)
  src/sources/     one reader per website
  src/scrape.mjs   runs all sources, merges, writes data/events.json
  src/server.mjs   API: GET /api/events, POST /api/refresh
app/               Expo app (expo-router, TypeScript)
  assets/events.json   offline copy of the last scrape (written by the scraper)
.github/workflows/scrape.yml   optional: scrape every 6 h on GitHub, publish online
```

## 1. Run it on your phone (Expo Go)

You need Node 20+ on the PC and **Expo Go** from the Play Store on the phone, on the same Wi-Fi.

Terminal 1, the events server (scrapes on start, then every 6 hours):

```powershell
cd "D:\Running Events App\pipeline"
npm install
npm run serve
```

Terminal 2, the app:

```powershell
cd "D:\Running Events App\app"
npm install
npx expo start
```

Scan the QR code with Expo Go. The app finds the events server on your PC by itself. If it doesn't, open **⚙ (top right) → Events server** and enter the "on your Wi-Fi" address the server printed, for example `http://192.168.1.10:4000`.

If Windows Firewall asks about Node.js, allow it on **Private networks**, or the phone can't reach the server.

## 2. Refreshing the data

| How | What happens |
| --- | --- |
| Pull down on a list | App downloads the latest feed from the server |
| ⚙ → **Scrape all sources now** | Server re-scrapes every site right away (2–5 min) |
| Server running | Re-scrapes automatically every 6 hours (`REFRESH_HOURS` to change) |
| `npm run scrape` in `pipeline/` | One-off scrape; also updates the app's offline copy |
| GitHub Action | Scrapes every 6 h in the cloud and publishes the feed online (see section 4) |

Daily scrape on Windows without keeping the server open (Task Scheduler):

```powershell
schtasks /Create /SC DAILY /ST 06:00 /TN "RunPK scrape" /TR "cmd /c cd /d \"D:\Running Events App\pipeline\" && npm run scrape >> data\task.log 2>&1"
```

Test one source without touching the real feed: `node src/scrape.mjs irwu` (writes `data/partial.json`).

## 3. Sources

| Source | Covers | How it's read |
| --- | --- | --- |
| islamabadrunwithus.com | Islamabad races | sitemap → event pages → schema.org JSON-LD |
| sundaymarathon.com | Pakistan races | country list → race pages → JSON-LD |
| finishers.com | Pakistan races | Pakistan page → event pages → JSON-LD |
| endorphinsrunning.com | Pakistan races | race sitemap filtered to Pakistani cities → JSON-LD |
| allevents.in | Lahore, Karachi, Islamabad, Rawalpindi, Faisalabad, Multan, Peshawar | city listings → running events only → JSON-LD |
| lahore-marathon.com | Lahore Marathon | finds the current edition from the homepage, reads date, fees, distances |
| karachimarathon.org | Karachi Marathon | date, distances, registration link |
| theconqueror.events | Virtual challenges (medal shipped worldwide) | challenge list + product data |
| adventure.mypacer.com | Virtual races with medals | public Shopify product feed |
| virtualrunevent.com | Virtual races with medals | public Shopify product feed |
| worldrunevents.com | World Run virtual event | page text |
| runsignup.com | Open virtual races with medals | public REST API |

How the scraper behaves:

- It checks **robots.txt** before every request and skips anything disallowed. It identifies itself (`RunEventsPKBot/1.0`) and waits at least 2 seconds between requests to the same site (longer if robots.txt asks).
- Sites that block bots are not scraped. **MedalMad** and **Ahotu** return 403. **Strava** forbids scrapers in its robots.txt and terms; it could only be added through its official API with your own login.
- "Medal: Yes" means the event page mentions a medal. Otherwise the app says "Not stated" rather than guessing.

Add a site: write a `{ id, name, run(ctx) }` object in `src/sources/pakistan.mjs` or `virtual.mjs` that returns events, then add it to the exported list.

## 4. Live data everywhere (optional, free)

This is already set up. The repo is https://github.com/atif143/runpk-events.

- `.github/workflows/scrape.yml` runs every 6 hours on GitHub's servers. It scrapes every source and commits the new `pipeline/data/events.json`.
- The app (`app/app.json` → `expo.extra.feedUrl`) reads it from:
  `https://raw.githubusercontent.com/atif143/runpk-events/main/pipeline/data/events.json`
- Run it right away: **Actions → Scrape running events → Run workflow**.
- GitHub pauses scheduled workflows in repos with no activity for 60 days. The bot's own commits normally keep it active; if it ever pauses, click **Enable workflow** on the Actions page.

The app tries, in order: your events server → the online feed → its last downloaded copy → the bundled copy.

## 5. Build the APK

A ready APK is in the project root: **`RunPK.apk`**. Copy it to your phone and open it to install (allow "install unknown apps"). It's signed with the debug key, which is fine for personal use but not for the Play Store.

**Live data in the APK:** the APK reads the GitHub feed (section 4), so it's live anywhere with internet. Pull down to refresh. If your PC server is running, you can also enter its address in ⚙ → Events server and use **Scrape all sources now**.

To rebuild (about 15–20 min). Windows has a 260-character path limit that breaks native C++ builds inside `D:\Running Events App\...`, so build from a short-path copy using CMake 3.31.6 (its ninja supports long paths; install once with `sdkmanager "cmake;3.31.6"`):

```powershell
robocopy "D:\Running Events App\app" D:\rpkb /MIR /XD "D:\Running Events App\app\android" .expo .cxx
cd D:\rpkb
npx expo prebuild --platform android
$sdk = "$env:LOCALAPPDATA\Android\Sdk" -replace '\\','\\'
Set-Content android\local.properties "sdk.dir=$sdk`ncmake.dir=$sdk\\cmake\\3.31.6" -Encoding ascii
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
cd android
.\gradlew assembleRelease "-PreactNativeArchitectures=arm64-v8a,armeabi-v7a"
copy app\build\outputs\apk\release\app-release.apk "D:\Running Events App\RunPK.apk"
```

App icon: `python app/scripts/make-icons.py` regenerates all icon sizes.

Cloud alternative (needs a free Expo account): `npx eas-cli@latest build -p android --profile preview`.

## Reminders

Tap the 🔔 on an event. You get local notifications a week before, the evening before race day (6 PM Pakistan time), 2 days before registration closes when the deadline is known, and 5 days before a virtual run's window ends. They work offline, with no server and no account.
