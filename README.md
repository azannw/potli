<p align="center"><img src="docs/logo.png" width="96" alt="Potli logo"></p>

<h1 align="center">Potli</h1>

<p align="center">Track your money and split costs with friends.</p>

<p align="center">
  <img src="docs/poster.png" width="540" alt="Potli tracks your money automatically: a month of entries, a group, and a new entry">
</p>

## Get Potli

Download the APK from the [latest release](https://github.com/azannw/potli/releases/latest) and open it on your Android phone. When a new version is out, Potli tells you.

### If Google Play Protect blocks it

Play Protect warns about apps that are not from the Play Store, more so when they read SMS and notifications. Potli is safe and open source: all of its code is in this repo.

1. On the warning, tap **More details**, then **Install anyway**.
2. If there is no **Install anyway**, open the Play Store. Tap your profile picture, then **Play Protect**, then the settings icon at the top. Turn off **Scan apps with Play Protect**.
3. Open the APK again and install Potli.
4. Turn **Scan apps with Play Protect** on again.

## Main features

- **Adds your payments by itself.** When your bank or wallet sends an alert, as an app notification or an SMS, Potli reads it and adds the payment for you. If the same payment comes twice, Potli adds it only once.
- **Write it or scan it.** Write "450 for biryani from cash" and Potli adds the entry. Or take a photo of the receipt: Potli finds the total, the date and the shop.
- **Saves where you paid.** Turn on "Save where I spend" and Potli uses your phone's location to save the place of each payment, for example "Main Market, Lahore".
- **Splits costs with friends.** Make a group with friends or flatmates, add shared costs, and see who owes whom.

## More you can do

- Add your expenses, income and transfers between your accounts.
- See your money by day, on a calendar or by month.
- See where your money goes, by category, for a week, a month or a year.
- Set a monthly budget.
- Add a note, a description and a photo of the receipt.
- Pick a note you used before while you type it.
- Bring your entries from a Money Manager backup.
- Use Potli on your computer over Wi-Fi.
- Lock the app and hide your amounts.

## Ask Claude

Connect Potli to Claude Desktop or Claude Code with the MCP server in [`mcp/`](mcp/README.md). Then ask, for example, "How much did I spend on food this month?" or "Add 450, Careem, from NayaPay." Claude reads and changes your entries through PC Manager, over your Wi-Fi.

## Your data

Your own money and places stay on your phone. Receipt photos are read on your phone too, with Google's ML Kit. ML Kit sends Google numbers about its own use, for example the phone model and the reading time. It does not send the photo or its text. If you use Ask Claude, what Claude reads is sent to Claude. 


