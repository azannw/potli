<p align="center"><img src="docs/logo.png" width="96" alt="Potli logo"></p>

<h1 align="center">Potli</h1>

Android app to record your own money and to split shared costs in a group, for example a flat.

## Features

Your money (stored on the phone only):

- Record expenses, income and transfers in accounts (cash, bank, cards, savings).
- Type amounts on a keypad. Use + and − to add up a bill.
- Add a description and a photo (for example a receipt) to an entry. The photo stays on the phone.
- See entries by day, on a calendar or by month. Search by note, description, category, account or amount.
- See spending and income by category for a week, a month, a year or your own dates, and compare with the period before.
- Set a budget for the month or for a category. See how much you can spend each day.
- Repeat an entry every day, week, month or year. Save an entry to add it again with one tap.
- Add an entry from the notification shade.
- Record entries from bank and wallet alerts, bank texts (SMS) and Google Wallet payments. Unclear ones wait in the list with a dot. Nothing leaves the phone.
- Import a Money Manager backup (`.mmbak`). It adds to the entries you have.
- Save where you spend: each entry can keep the place it happened, from the phone's location. It stays on the phone.
- PC Manager: see and type entries in a browser on a computer on the same Wi-Fi, after a 5-letter code. It works with Potli in the background. The phone keeps the only copy.
- Set the day your month starts, for example the day you get your salary.
- Carry over what is left at the end of a month to the next month.
- Lock the app with the phone's fingerprint, face or PIN. Hide amounts. Change the text size.
- Back up to a file, restore from it, and export to Excel.

Groups (synced through Firebase):

- Create a group and share its 9-character code. Other people join with the code.
- Add an expense. Select who paid and who the expense is for. Split it equally or type each amount.
- Split an expense from your own entry. Your share counts as your spending.
- See the balance of each person and the payments that settle the group.
- Record payments between people.
- Send a reminder to a person who owes you money.
- Use the app offline. The data syncs when the phone is online again.

## Stack

React Native (no Expo), Firebase (Firestore, Anonymous Authentication, Cloud Messaging), a Cloudflare Worker, and a native Android module for the local file, notifications and the app lock (`android/app/src/main/java/com/com.azannw.split/`).

## Setup

The repository does not contain Firebase configuration or keys. Use your own Firebase project.

1. Create a Firebase project.
2. In Authentication, enable Anonymous sign-in. Disable automatic clean-up.
3. Create a Firestore database in production mode.
4. In the Firestore Rules tab, publish the contents of `firestore.rules`.
5. Add an Android app with the package name `com.azannw.split`, or your own package name (change `applicationId` in `android/app/build.gradle` to the same name). Put `google-services.json` in `android/app/`.
6. Copy `src/config.example.ts` to `src/config.ts`.

## Build

```
npm install
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The APK is in `android/app/build/outputs/apk/release/`.

To sign with your own key, create `android/keystore.properties` with `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. If this file is missing, the build uses the debug key.

## Reminders (optional)

1. Deploy the Worker in `worker/`. See `worker/README.md`.
2. Set the Worker URL as `REMIND_URL` in `src/config.ts`.

If `REMIND_URL` is empty, the app sends reminders through WhatsApp.

## Data model

Your money is one JSON file, `book.json`, in the app's private storage. It is not sent to Firebase. The app writes it to a temporary file first and then renames it, so a crash does not damage it. Uninstalling the app deletes it: use Back up.

Firestore holds the groups only:

- `groups/{code}`: group name, members and member user IDs. The document ID is the invite code.
- `groups/{code}/entries/{id}`: expenses and payments. Amounts are integers in paisa.
- `devices/{uid}`: the push token of a phone.
- `reminders/{id}`: the reminder log. Only the Worker writes it.

## Tests

```
npx jest
cd worker && node scripts/selfcheck.mjs
```
