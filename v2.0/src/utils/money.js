export function toCents(value) {
  if (!/^\d+(\.\d{1,2})?$/.test(String(value)))
    throw Error("请输入有效金额，最多两位小数");
  const [whole, decimal = ""] = String(value).split(".");
  const amount = Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 100000000)
    throw Error("金额需大于 0 且不超过 100 万元");
  return amount;
}
export const money = (v) =>
  (v / 100).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export function calculateSettlement(bills, members) {
  const balances = Object.fromEntries(members.map((id) => [id, 0]));
  for (const bill of bills) {
    if (
      !Number.isSafeInteger(bill.amount) ||
      bill.amount <= 0 ||
      !members.includes(bill.payer) ||
      !bill.participants.length ||
      new Set(bill.participants).size !== bill.participants.length ||
      bill.participants.some((id) => !members.includes(id))
    )
      throw Error("无效账单");
    balances[bill.payer] += bill.amount;
    const base = Math.floor(bill.amount / bill.participants.length),
      remainder = bill.amount % bill.participants.length;
    bill.participants.forEach(
      (id, i) => (balances[id] -= base + (i < remainder ? 1 : 0)),
    );
  }
  const creditors = Object.entries(balances)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => ({ id, n }))
    .sort((a, b) => b.n - a.n);
  const debtors = Object.entries(balances)
    .filter(([, n]) => n < 0)
    .map(([id, n]) => ({ id, n: -n }))
    .sort((a, b) => b.n - a.n);
  const transfers = [];
  let i = 0,
    j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].n, creditors[j].n);
    transfers.push({ from: debtors[i].id, to: creditors[j].id, amount });
    debtors[i].n -= amount;
    creditors[j].n -= amount;
    if (!debtors[i].n) i++;
    if (!creditors[j].n) j++;
  }
  return { balances, transfers };
}
