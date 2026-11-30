# Hisaab

An Android app for shared costs in a group, such as a flat. Add what you paid and who it was for; Hisaab keeps everyone's balance and works out who pays whom.

- Start a group, then share its 9-character code. Others join with the code and pick their name. Nobody makes an account.
- Add an expense: amount, name, who paid, and who it was for (tap people's circles). Split it equally or type each person's amount. Optional note.
- The group screen shows everyone's plus or minus, and Settle up lists the fewest payments that clear it.
- Record a payment when someone pays someone back.
- Remind: a person who owes you gets a phone notification (optional, see below), or a WhatsApp message if they have not joined yet.
- Works offline. Changes sync when the phone is back online.

Built with React Native (no Expo) and Firebase: Firestore, anonymous sign-in and Cloud Messaging. Reminders go through a small Cloudflare Worker.

## Run it with your own Firebase

This repo has no Firebase config, no keys and no server address. Use your own project; the free Spark plan is enough for a few groups.

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com). Google Analytics is not needed.
2. **Authentication** > Sign-in method > turn on **Anonymous**. Leave automatic clean-up off, or people lose their groups after 30 days.
3. **Firestore Database** > Create database > Standard edition, production mode.
4. In the Firestore **Rules** tab, paste [`firestore.rules`](firestore.rules) and publish.
5. Project settings > Add app > Android, package name `com.azannw.split`. Download `google-services.json` into `android/app/`.
6. Copy `src/config.example.ts` to `src/config.ts`. Leave `REMIND_URL` empty unless you set up reminders.
7. Build:

   ```
   npm install
   cd android
   ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
   ```

   The APK is at `android/app/build/outputs/apk/release/app-release.apk`. To sign it with your own key, create `android/keystore.properties` with `storeFile`, `storePassword`, `keyAlias` and `keyPassword` (`storeFile` is relative to `android/app`); without it the build uses the debug key, which is fine for your own phone. Keep your key and its passwords backed up: an update signed with a different key cannot install over the old app.

### Reminders (optional)

Without this the Remind button sends a WhatsApp message. To send phone notifications, deploy the Worker in [`worker/`](worker/README.md) on a free Cloudflare account and put its address in `src/config.ts`.

## Security

Anyone can pull the Firebase settings out of an APK, so the app's safety does not depend on hiding them. It depends on the rules in [`firestore.rules`](firestore.rules), which the server applies to every read and write:

- There is no way to list groups. You can open a group only with its exact code. Codes come from the phone's secure random generator: 32 possible characters in 9 places, about 35 trillion codes, so guessing one is not practical.
- Only members can read or change a group's expenses and payments.
- Joining claims exactly one name. A joiner cannot rename anyone, remove anyone, or take a second name. Members can add people but cannot change or remove existing ones.
- Every expense and payment is checked: whole-paisa amounts within a limit, real dates, people who are in the group, short text, no extra fields, and the right author.
- Push tokens can be written only by their owner and read only by the Worker. The Worker checks the caller's Firebase sign-in, that both people are in the same group, and sends at most one reminder per pair every 12 hours.
- The app checks everything it reads before using it, so a malformed record is skipped instead of crashing a screen.

What these rules do not stop:

- Someone who has a group's code can see the group name and member names, because joining needs them. Share codes only with the people in the group.
- Anyone can create anonymous accounts and empty groups. On the free plan the worst case is reaching the daily limit, after which writes pause until the next day. There is never a bill on the Spark plan.
- The amount in a reminder is the amount the sender's app shows; members of a group trust each other with the group's numbers.

## How the data is kept

- `groups/{code}`: name, members (`m0`, `m1`, ...), which signed-in user claimed each name, and the list of member user ids. The document id is the invite code.
- `groups/{code}/entries/*`: expenses and payments. Amounts are whole paisa, so totals always add up.
- `devices/{uid}`: a phone's push token, for reminders.
- `reminders/*`: written by the Worker to limit reminders.

## Tests

```
npx jest
```

The money maths (splits, balances, settle up) is in `src/money.ts` and covered by `__tests__/money.test.ts`. The Worker has its own offline check: `cd worker && node scripts/selfcheck.mjs`.
