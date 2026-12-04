// Every tool, end to end: Claude's side (the MCP client) talks to the server,
// the server talks to a fake PC Manager that answers like the phone does.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import { monthOf, today } from '../potli.js';

const CODE = 'AbDeF';
const now = today();
const m = monthOf(now, 1);
const book = {
  accounts: [
    { id: 'cash', name: 'Cash', group: 'cash', start: 100000 },
    { id: 'meezan', name: 'Meezan', group: 'bank', start: 5000000 },
    { id: 'nayapay', name: 'NayaPay', group: 'cash', start: 0 },
  ],
  cats: [
    { id: 'food', name: 'Food', kind: 'expense' },
    { id: 'transport', name: 'Transport', kind: 'expense' },
    { id: 'other', name: 'Other', kind: 'expense' },
    { id: 'salary', name: 'Salary', kind: 'income' },
  ],
  txns: [
    { id: 't1', kind: 'income', amount: 2000000, date: m.from, account: 'meezan', cat: 'salary', note: 'Salary', created: 1 },
    { id: 't2', kind: 'expense', amount: 6000, date: now, account: 'cash', cat: 'food', note: 'Chai at the dhaba', created: 2 },
    { id: 't3', kind: 'expense', amount: 45000, date: now, account: 'nayapay', cat: 'transport', note: 'Careem to uni', created: 3 },
    { id: 't4', kind: 'transfer', amount: 500000, date: m.from, account: 'meezan', to: 'nayapay', note: '', created: 4 },
    // A dinner split with a group: 2,000 from NayaPay, your share 1,000.
    { id: 't5', kind: 'expense', amount: 200000, date: now, account: 'nayapay', cat: 'food', note: 'Dinner', created: 5, split: { gid: 'G', eid: 'E', group: 'Flat Roommates', share: 100000 } },
  ],
  budget: { cats: { food: 500000 } },
  settings: { monthStart: 1 },
};

let srv;
let port;
let token = null;
let nextId = 10;
function answer(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((ok) => {
    let s = '';
    req.on('data', (c) => (s += c));
    req.on('end', () => ok(s ? JSON.parse(s) : null));
  });
}

before(async () => {
  srv = http.createServer(async (req, res) => {
    // As PcServer.kt: the exact address only, the code, then the cookie.
    if (req.headers.host !== `127.0.0.1:${port}`) return answer(res, 403, { error: 'wrong host' });
    const body = await readBody(req);
    if (req.method === 'POST' && req.url === '/api/login') {
      if (body?.code !== CODE) return answer(res, 401, { error: 'That code is not the one on the phone. Capital and small letters count.' });
      token = 'ab12cd34';
      return answer(res, 200, { ok: true }, { 'set-cookie': `potli=${token}; Path=/; HttpOnly; SameSite=Strict` });
    }
    if (!token || req.headers.cookie !== `potli=${token}`) return answer(res, 401, { error: 'Type the code first' });
    if (req.method === 'GET' && req.url === '/api/book') return answer(res, 200, book);
    if (req.method === 'POST' && req.url === '/api/txn') {
      if (!(body.amount > 0) || !body.account) return answer(res, 400, { error: 'Check the amount, the date and the account' });
      book.txns.push({ ...body, id: `n${nextId++}`, created: Date.now() });
      return answer(res, 200, { ok: true });
    }
    const id = /^\/api\/txn\/(.+)$/.exec(req.url)?.[1];
    const t = book.txns.find((x) => x.id === id);
    if (!t) return answer(res, 404, { error: 'This entry is not on the phone any more' });
    if (t.split || t.pay) return answer(res, 409, { error: 'This entry is shared with a group. Change it on the phone.' });
    if (req.method === 'DELETE') {
      book.txns.splice(book.txns.indexOf(t), 1);
      return answer(res, 200, { ok: true });
    }
    Object.assign(t, body);
    return answer(res, 200, { ok: true });
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  port = srv.address().port;
});
after(() => srv.close());

async function claude() {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../index.js', import.meta.url))],
      env: { ...process.env, POTLI_ADDRESS: `127.0.0.1:${port}` },
    }),
  );
  return client;
}
const call = async (c, name, args) => {
  const r = await c.callTool({ name, arguments: args });
  const text = r.content[0].text;
  return { error: r.isError ? text : null, data: r.isError ? null : JSON.parse(text) };
};

test('the six tools are offered', async () => {
  const c = await claude();
  const { tools } = await c.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ['add_entry', 'connect', 'delete_entry', 'edit_entry', 'find_entries', 'overview']);
  assert.equal(tools.find((t) => t.name === 'delete_entry').annotations.destructiveHint, true);
  await c.close();
});

test('nothing works before connect, and a wrong code is said plainly', async () => {
  const c = await claude();
  assert.match((await call(c, 'overview', {})).error, /Not connected yet/);
  assert.match((await call(c, 'connect', { code: 'zzzzz' })).error, /not the one on the phone/);
  assert.match((await call(c, 'connect', { code: '12345' })).error, /5 letters/);
  await c.close();
});

test('connect, then the month in numbers, as the app counts it', async () => {
  const c = await claude();
  const con = await call(c, 'connect', { code: CODE });
  assert.equal(con.data.entries, 5);
  assert.deepEqual(con.data.accounts, ['Cash', 'Meezan', 'NayaPay']);
  const o = (await call(c, 'overview', {})).data;
  assert.equal(o.income, 20000);
  // Chai 60 + Careem 450 + your share of dinner 1,000. The transfer is not spending.
  assert.equal(o.spent, 1510);
  assert.equal(o.left, 18490);
  assert.deepEqual(o.spending_by_category[0], { category: 'Food', amount: 1060, share: '70%' });
  assert.deepEqual(o.budgets[0], { category: 'Food', budget: 5000, spent: 1060, left: 3940 });
  assert.deepEqual(o.accounts_now.find((a) => a.account === 'NayaPay'), { account: 'NayaPay', balance: 2550 });
  await c.close();
});

test('find by words, category and amount', async () => {
  const c = await claude();
  await call(c, 'connect', { code: CODE });
  assert.equal((await call(c, 'find_entries', { text: 'careem' })).data.entries[0].id, 't3');
  const food = (await call(c, 'find_entries', { category: 'food' })).data;
  assert.equal(food.found, 2);
  assert.equal(food.entries.find((e) => e.id === 't5').your_share, 1000);
  assert.equal((await call(c, 'find_entries', { min_amount: 400, kind: 'expense' })).data.found, 2);
  assert.match((await call(c, 'find_entries', { category: 'Fuel' })).error, /Categories: Food, Transport, Other/);
  await c.close();
});

test('add, change and delete an entry', async () => {
  const c = await claude();
  await call(c, 'connect', { code: CODE });
  const add = await call(c, 'add_entry', { kind: 'expense', amount: 1280, account: 'easy', category: 'food', note: 'Foodpanda' });
  assert.match(add.error, /No account called "easy"/);
  const ok = (await call(c, 'add_entry', { kind: 'expense', amount: 1280, account: 'naya', category: 'food', note: 'Foodpanda' })).data.added;
  assert.deepEqual([ok.amount, ok.account, ok.category, ok.date], [1280, 'NayaPay', 'Food', now]);
  const moved = (await call(c, 'edit_entry', { id: ok.id, category: 'Transport', amount: 1300 })).data.changed;
  assert.deepEqual([moved.amount, moved.category, moved.note], [1300, 'Transport', 'Foodpanda']);
  const xfer = (await call(c, 'add_entry', { kind: 'transfer', amount: 1000, account: 'Meezan', to_account: 'Cash' })).data.added;
  assert.deepEqual([xfer.from_account, xfer.to_account], ['Meezan', 'Cash']);
  assert.match((await call(c, 'add_entry', { kind: 'transfer', amount: 10, account: 'Cash', to_account: 'cash' })).error, /two different accounts/);
  assert.equal((await call(c, 'delete_entry', { id: ok.id })).data.deleted.id, ok.id);
  assert.match((await call(c, 'delete_entry', { id: 't5' })).error, /shared with a group/);
  await c.close();
});

test('signed out on the phone: Claude is told to ask for the code again', async () => {
  const c = await claude();
  await call(c, 'connect', { code: CODE });
  token = 'someone-else';
  assert.match((await call(c, 'overview', {})).error, /signed this computer out/);
  await c.close();
});
