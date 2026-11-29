import "server-only";
import type { Store } from "@prisma/client";
import { db } from "./db";
import { getLoyaltyStamps } from "./customers";
import { loyaltyNotices, type NoticeCustomer } from "./loyalty-card";

/** Avisos do cartão fidelidade para a loja mandar hoje (aniversários, falta 1 selo, prêmio pronto). */
export async function noticesFor(store: Store, now = new Date()) {
  if (!store.loyaltyEnabled) return [];
  const customers = await db.customer.findMany({
    where: { storeId: store.id },
    select: { id: true, name: true, phone: true, birthday: true, birthdayNoticeYear: true, nearRewardNoticeAt: true, marketingOptIn: true },
    orderBy: { updatedAt: "desc" },
    take: 3000,
  });
  // Avisos só para quem aceitou receber mensagens da loja.
  const allowed = customers.filter((c) => c.marketingOptIn);
  const ids = allowed.map((c) => c.id);
  if (!ids.length) return [];
  const [loyalty, stamps, orders] = await Promise.all([
    getLoyaltyStamps(store, ids),
    db.loyaltyStamp.groupBy({ by: ["customerId"], where: { storeId: store.id, customerId: { in: ids } }, _max: { createdAt: true } }),
    db.order.groupBy({ by: ["customerId"], where: { storeId: store.id, customerId: { in: ids }, status: "COMPLETED" }, _max: { completedAt: true, createdAt: true } }),
  ]);
  const last = new Map<string, Date>();
  const bump = (id: string | null, d: Date | null | undefined) => {
    if (!id || !d) return;
    const cur = last.get(id);
    if (!cur || d > cur) last.set(id, d);
  };
  for (const s of stamps) bump(s.customerId, s._max.createdAt);
  for (const o of orders) bump(o.customerId, o._max.completedAt ?? o._max.createdAt);
  const rows: NoticeCustomer[] = allowed.map((c) => ({
    id: c.id, name: c.name, phone: c.phone, birthday: c.birthday, birthdayNoticeYear: c.birthdayNoticeYear,
    nearRewardNoticeAt: c.nearRewardNoticeAt, lastActivityAt: last.get(c.id) ?? null, loyalty: loyalty.get(c.id) ?? null,
  }));
  return loyaltyNotices(rows, now);
}
