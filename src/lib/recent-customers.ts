/** Recently opened customers for the ⌘K box (this device, per staff member). */
export type RecentCustomer = { id: string; name: string; subtitle?: string };

const KEY = "sg-recent-customers";
const MAX = 6;

export function readRecentCustomers(): RecentCustomer[] {
  try {
    const rows = JSON.parse(localStorage.getItem(KEY) ?? "[]") as RecentCustomer[];
    return Array.isArray(rows) ? rows.filter((row) => row?.id && row?.name).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function recordRecentCustomer(row: RecentCustomer) {
  try {
    const next = [row, ...readRecentCustomers().filter((item) => item.id !== row.id)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked */
  }
}
