# Potli MCP

Ask Claude about the money in Potli:

- "How much did I spend on food this month?"
- "Add 450, Careem, from NayaPay."
- "Put all Foodpanda entries in Food."

Claude talks to PC Manager on your phone, over your Wi-Fi. Your entries stay on the phone. What Claude reads is sent to Claude.

## What you need

- Potli on an Android phone
- A computer on the same Wi-Fi, with [Node.js](https://nodejs.org) 20 or later
- Claude Desktop or Claude Code on that computer

## Set up

1. Get the files:

   ```
   git clone https://github.com/azannw/potli
   cd potli/mcp
   npm install
   ```

2. Add Potli to Claude.

   **Claude Desktop:** open Settings > Developer > Edit Config, and add this (use your own path):

   ```json
   {
     "mcpServers": {
       "potli": { "command": "node", "args": ["C:/Users/you/potli/mcp/index.js"] }
     }
   }
   ```

   Then restart Claude Desktop.

   **Claude Code:**

   ```
   claude mcp add potli -- node /path/to/potli/mcp/index.js
   ```

3. On the phone, open Potli > More > PC Manager and tap **Turn on**. The phone shows an address and a 5-letter code.

4. Tell Claude: "Connect to Potli at 192.168.1.5:8890, code AbDeF." Use the address and code from your phone.

## What Claude can do

| Tool | What it does |
| --- | --- |
| `connect` | Signs in with the address and the code. |
| `overview` | Income, spending and what is left for a month, spending by category, budgets, and each account now. |
| `find_entries` | Finds entries by date, words, category, account, kind or amount. |
| `add_entry` | Adds an expense, income or transfer. |
| `edit_entry` | Changes an entry. |
| `delete_entry` | Deletes an entry. Claude asks you first. |

Claude counts the money the same way Potli does. Transfers and Paid back are not spending. A split bill counts only your share.

## Good to know

- Entries shared with a group can only be changed on the phone.
- The code changes each time PC Manager turns on. Give Claude the new code.
- One computer at a time. When Claude connects, a browser that uses PC Manager is signed out.
- To give only the code each time, set the address once:

  ```json
  "potli": { "command": "node", "args": ["C:/Users/you/potli/mcp/index.js"], "env": { "POTLI_ADDRESS": "192.168.1.5:8890" } }
  ```

  The phone can get a new address from the Wi-Fi router. Then change it here too.

## Test

```
npm test
```

The tests use a fake phone. They do not touch your entries.
