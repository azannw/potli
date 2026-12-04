#!/usr/bin/env node
// potli-mcp: lets Claude read and change your Potli money through PC Manager on
// your phone. Nothing is stored here: every answer is read from the phone, and
// every change is made by the app on the phone.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { Phone } from './phone.js';
import { entryBody, find, isDay, monthOf, names, overview, show, today } from './potli.js';

const phone = new Phone(process.env.POTLI_ADDRESS);

const server = new McpServer(
  { name: 'potli', version: '0.1.0' },
  {
    instructions:
      'Potli is a money app on the user\'s Android phone. Its data stays on the phone; this server reads it through PC Manager over the same Wi-Fi. ' +
      'Before anything else, call connect with the address and the 5-letter code PC Manager shows (Potli > More > PC Manager). ' +
      'Amounts are in rupees. Ask before you delete entries or change many at once.',
  },
);

const ok = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 1) }] });
const fail = (e) => ({ content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }], isError: true });
const run = (fn) => async (args) => {
  try {
    return ok(await fn(args ?? {}));
  } catch (e) {
    return fail(e);
  }
};
const book = () => phone.call('GET', '/api/book');
const day = z.string().describe('A day, like 2026-12-05');

server.registerTool(
  'connect',
  {
    title: 'Connect to Potli',
    description:
      'Signs in to PC Manager on the phone. The phone shows both the address and the code: Potli > More > PC Manager > turn it on. ' +
      'The phone and this computer must be on the same Wi-Fi. A new sign-in signs out any browser using PC Manager.',
    inputSchema: {
      address: z.string().optional().describe('Like 192.168.1.5:8890. Not needed when POTLI_ADDRESS is set.'),
      code: z.string().describe('The 5 letters on the phone. Capital and small letters count.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: false },
  },
  run(async ({ address, code }) => {
    await phone.connect(address, code);
    const b = await book();
    return {
      connected: phone.address,
      entries: b.txns.length,
      accounts: b.accounts.filter((a) => !a.hidden).map((a) => a.name),
      expense_categories: b.cats.filter((c) => c.kind === 'expense' && !c.hidden).map((c) => c.name),
      income_categories: b.cats.filter((c) => c.kind === 'income' && !c.hidden).map((c) => c.name),
      month_starts_on_day: b.settings?.monthStart ?? 1,
    };
  }),
);

server.registerTool(
  'overview',
  {
    title: 'Money overview',
    description:
      'Income, spending and what is left for a range, spending by category, budgets, and every account\'s balance now. ' +
      'With no dates: the current money month (it starts on the day set in Potli, often the 1st).',
    inputSchema: { from: day.optional(), to: day.optional() },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  run(async ({ from, to }) => {
    if ((from && !isDay(from)) || (to && !isDay(to))) throw new Error('Dates must look like 2026-12-05');
    const b = await book();
    const m = monthOf(today(), b.settings?.monthStart ?? 1);
    return overview(b, from ?? (to ? undefined : m.from), to ?? (from ? undefined : m.to));
  }),
);

server.registerTool(
  'find_entries',
  {
    title: 'Find entries',
    description: 'Entries that match every filter given, newest first. Use it to answer "what did I spend on X" or to get ids for edit_entry.',
    inputSchema: {
      from: day.optional(),
      to: day.optional(),
      text: z.string().optional().describe('Words in the note, category, account or group'),
      category: z.string().optional(),
      account: z.string().optional(),
      kind: z.enum(['expense', 'income', 'transfer']).optional(),
      min_amount: z.number().optional().describe('Rupees'),
      max_amount: z.number().optional().describe('Rupees'),
      limit: z.number().int().min(1).max(500).optional().describe('At most this many (50 when not given)'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  run(async (f) => {
    const r = find(await book(), f);
    if (r.error) throw new Error(r.error);
    return r;
  }),
);

server.registerTool(
  'add_entry',
  {
    title: 'Add an entry',
    description: 'Adds an expense, income or transfer on the phone. Names of accounts and categories are as Potli shows them; any case works.',
    inputSchema: {
      kind: z.enum(['expense', 'income', 'transfer']),
      amount: z.number().positive().describe('Rupees'),
      account: z.string().optional().describe('The account the money left (expense, transfer) or came into (income)'),
      to_account: z.string().optional().describe('Transfer only: the account the money went to'),
      category: z.string().optional().describe('Not for transfers. Other when not given.'),
      note: z.string().optional(),
      date: day.optional().describe('Today when not given'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  run(async (a) => {
    const b = await book();
    const r = entryBody(b, a);
    if (r.error) throw new Error(r.error);
    await phone.call('POST', '/api/txn', { kind: a.kind, ...r.body });
    // The phone gives the new entry its id: read it back to show what was saved.
    const after = await book();
    const known = new Set(b.txns.map((t) => t.id));
    const made = after.txns.find((t) => !known.has(t.id));
    return { added: made ? show(after, made) : true };
  }),
);

server.registerTool(
  'edit_entry',
  {
    title: 'Change an entry',
    description: 'Changes only the fields given. Entries shared with a group (splits, group payments) can only be changed on the phone.',
    inputSchema: {
      id: z.string().describe('From find_entries'),
      kind: z.enum(['expense', 'income', 'transfer']).optional(),
      amount: z.number().positive().optional().describe('Rupees'),
      account: z.string().optional(),
      to_account: z.string().optional(),
      category: z.string().optional(),
      note: z.string().optional(),
      date: day.optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  run(async ({ id, ...a }) => {
    const b = await book();
    const cur = b.txns.find((t) => t.id === id);
    if (!cur) throw new Error('No entry with that id. Use find_entries to get it.');
    const r = entryBody(b, a, cur);
    if (r.error) throw new Error(r.error);
    await phone.call('PUT', `/api/txn/${encodeURIComponent(id)}`, r.body);
    const after = await book();
    const now = after.txns.find((t) => t.id === id);
    return { changed: now ? show(after, now) : true };
  }),
);

server.registerTool(
  'delete_entry',
  {
    title: 'Delete an entry',
    description: 'Deletes one entry on the phone, for good. Ask the user first. Entries shared with a group can only be deleted on the phone.',
    inputSchema: { id: z.string().describe('From find_entries') },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
  run(async ({ id }) => {
    const b = await book();
    const cur = b.txns.find((t) => t.id === id);
    if (!cur) throw new Error('No entry with that id. Use find_entries to get it.');
    await phone.call('DELETE', `/api/txn/${encodeURIComponent(id)}`);
    return { deleted: show(b, cur, names(b)) };
  }),
);

await server.connect(new StdioServerTransport());
