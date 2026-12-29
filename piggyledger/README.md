# PiggyLedger

PiggyLedger is a retro-inspired, portfolio-ready savings companion. It turns savings goals into a playful visual journey while keeping every balance and transaction clearly identified as simulated demo data.

## Product vision

The app combines goal tracking, simulated family and group saving, achievement feedback, and an evolving piggy character. It is designed as an interactive local showcase—not as a banking or payments platform.

## Core features

- **Solo, Family, and Friends goals:** Create personal or sample group savings goals.
- **Family approval queue:** Child withdrawal requests can be approved or declined by a Parent in the demo.
- **Simulated wallet:** Add demo funds, deposit into goals, and withdraw within validated limits.
- **Passbook:** Filter and search wallet and goal transactions.
- **Evolving Piggy:** Piggy stages respond to goal progress and key actions.
- **What-If Simulator:** Compare weekly and monthly contributions and target-date pacing without changing balances.
- **Achievements:** Eight milestone checks derived from actual demo state.
- **Piggy Wrapped:** Swipeable monthly recap slides with a downloadable PNG summary card.
- **Piggy Letter:** Generates a goal-specific letter through Firebase/OpenAI when server setup is complete.
- **Ask Piggy:** Contextual, per-goal multi-turn chat with persisted local demo conversations.
- **Demo controls:** Persistent local state, role switcher, sound toggle, and confirmed reset.

## Tech stack

- React 19
- Vite 8
- JavaScript and CSS
- Browser `localStorage`
- Firebase callable Cloud Functions
- OpenAI API through Firebase Functions
- No authentication, bank integration, payment gateway, or production database

## Project structure

```text
src/
  App.jsx                  App shell and navigation
  demoStore.js             localStorage demo state and transaction validation
  finance.js               Currency and financial calculation utilities
  aiService.js             Firebase callable AI client
  components/
    Common.jsx             Reusable UI primitives
    DemoViews.jsx          Core goals, wallet, passbook, and settings views
    EvolvingPiggy.jsx      Progress-reactive piggy character
    SavingsSimulator.jsx   What-if contribution simulator
    AchievementsView.jsx   Achievement cards and unlock toast
    PiggyWrappedView.jsx   Recap slide deck and canvas export
    PiggyLetterView.jsx    Saved AI letter mailbox
    AskPiggyView.jsx       Persistent contextual chat
functions/
  index.js                 Firebase callable Piggy Letter and Ask Piggy functions
.env.example               Required Vite variable names
```

## Local setup

```powershell
npm install
npm run dev
npm run build
npm run lint
```

Open the URL printed by Vite, usually `http://localhost:5173`.

## AI configuration

Copy `.env.example` to `.env.local` and provide the Firebase web configuration values:

```text
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_USE_FIREBASE_EMULATOR=false
```

Set the OpenAI key only in the Firebase Functions runtime:

```powershell
firebase functions:secrets:set OPENAI_API_KEY
```

Never put `OPENAI_API_KEY` in `.env.local`, Vite variables, frontend source, or the README.

For emulator development, set `VITE_USE_FIREBASE_EMULATOR=true` and run:

```powershell
cd functions
npm install
cd ..
firebase emulators:start --only functions
```

The Firebase Functions emulator is configured on port `5085`.

Deploying production callable functions requires:

```powershell
firebase deploy --only functions
```

The app shows setup banners and real errors until both Firebase web configuration and the server secret are available. It does not present fallback text as an AI letter or AI chat response.

## Simulated demo disclaimer

PiggyLedger is deliberately a local demonstration:

- All wallets and transactions are simulated.
- Starting data is stored under `piggyledger-demo-v2` in browser `localStorage`.
- Family and Friends members are sample names, not real users.
- Withdrawal approvals are in-app demo behavior.
- No real money is moved and no banking account is connected.
- Refreshing may persist demo data; clearing browser storage removes it.

## Known limitations

- Live AI output requires manual Firebase web configuration and an `OPENAI_API_KEY` Functions secret.
- The app is not connected to authentication or a production database.
- Simulated members do not synchronise across devices or browsers.
- A browser-only canvas PNG export is supported; the app does not provide native share-sheet integration.
- No automated browser or visual viewport suite is included.

## Future scope

- Optional real authentication for portfolios that demonstrate private demo accounts.
- Cloud persistence behind explicit data-ownership rules.
- Real multi-device Family and Friends invitations.
- Share-sheet integration and additional recap export formats.
- Automated interaction and accessibility testing.
