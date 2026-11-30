import type { Group } from './data';
import { balances, Entry, monthName, plain, rs, settleUp, signed, isoDay } from './money';

/** Plain-text summary for WhatsApp: what was spent this month, balances, and who pays whom. */
export function summaryText(group: Group, entries: Entry[]): string {
  const month = isoDay(new Date()).slice(0, 7);
  const spent = entries
    .filter((e) => e.type === 'expense' && e.date.startsWith(month))
    .reduce((s, e) => s + e.amount, 0);
  const bal = balances(group.members, entries);
  const ids = group.members.map((m) => m.id);
  const name = (id: string) => group.members.find((m) => m.id === id)?.name ?? '?';
  const transfers = settleUp(bal, ids);

  const lines: string[] = [];
  lines.push(`${group.name} · ${monthName(month + '-01')} ${month.slice(0, 4)}`);
  lines.push(`Spent this month: ${rs(spent)}`);
  lines.push('');
  lines.push('Balances');
  group.members.forEach((m) => lines.push(`${m.name}: ${signed(bal[m.id] ?? 0)}`));
  lines.push('');
  if (transfers.length) {
    lines.push('To settle');
    transfers.forEach((t) => lines.push(`${name(t.from)} → ${name(t.to)}: Rs ${plain(t.amount)}`));
  } else {
    lines.push('Everyone is settled up.');
  }
  return lines.join('\n');
}
