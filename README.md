# Potli

Android app to record your own money and to split shared costs in a group, for example a flat.

## Features

Your money (stored on the phone only):

- Record expenses, income and transfers in accounts (cash, bank, cards, savings).
- Type amounts on a keypad. Use + and − to add up a bill.
- See entries by day or on a calendar. Search by note, category, account or amount.
- See spending by category for a month or a year, and compare with the previous month.
- Set a budget for the month or for a category. See how much you can spend each day.
- Repeat an entry every day, week, month or year. Save an entry to add it again with one tap.
- Add an entry from the notification shade.
- Record entries from bank and wallet alerts and bank texts (SMS). Unclear ones wait in a short list to check. Nothing leaves the phone.
- Save where you spend: each entry can keep the place it happened, from the phone's location. It stays on the phone.
- PC Manager: see and type entries in a browser on a computer on the same Wi-Fi, after a 4-digit code. The phone keeps the only copy.
- Set the day your month starts, for example the day you get your salary.
- Mark an expense as paid from savings. It does not count against the month or the budget.
- Carry over what is left at the end of a month to the next month.
- Lock the app with the phone's fingerprint, face or PIN. Hide amounts.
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
5. Add an Android app with the package name `com.azannw.split`. Put `google-services.json` in `android/app/`.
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
