import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import type { Store } from "@prisma/client";
import { db } from "./db";
import { loyaltyStatus, type LoyaltyStatus } from "./discounts";

// Sessão do cliente final. É separada da sessão do lojista e vale por loja:
// um cookie por loja, assinado, guardando o id do cliente daquela loja.

const MAX_AGE = 60 * 60 * 24 * 365; // 1 ano

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET ausente ou curto (mínimo 32 caracteres).");
  return new TextEncoder().encode(s);
}

const cookieName = (storeId: string) => `cliente_${storeId}`;

export async function setCustomerSession(storeId: string, customerId: string) {
  const token = await new SignJWT({ sub: customerId, store: storeId, kind: "customer" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(cookieName(storeId), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearCustomerSession(storeId: string) {
  (await cookies()).delete(cookieName(storeId));
}

/**
 * Link que abre o cartão já logado. Vai no endereço do app instalado no iPhone,
 * porque lá o app da tela de início não enxerga o login feito no Safari.
 */
export async function cardOpenToken(storeId: string, customerId: string) {
  return new SignJWT({ sub: customerId, store: storeId, kind: "card-open" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .sign(secret());
}

/** Id do cliente do link do cartão, ou null se o link não for desta loja. */
export async function verifyCardOpenToken(storeId: string, token: string) {
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.kind === "card-open" && payload.store === storeId && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

/** Cliente logado neste aparelho para esta loja, ou null. */
export async function getSessionCustomer(storeId: string) {
  const token = (await cookies()).get(cookieName(storeId))?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.kind !== "customer" || payload.store !== storeId || !payload.sub) return null;
    return db.customer.findFirst({ where: { id: payload.sub, storeId } });
  } catch {
    return null;
  }
}

type LoyaltyStore = Pick<Store, "loyaltyEnabled" | "loyaltyOrdersRequired" | "loyaltyMinOrderCents">;

/**
 * Cartão de fidelidade do cliente: pedidos concluídos que atingem o mínimo valem selo,
 * somados aos selos dados no balcão. Prêmios usam pedidos com recompensa + prêmios entregues no balcão.
 */
export async function getLoyaltyStatus(store: LoyaltyStore, customerId: string): Promise<LoyaltyStatus | null> {
  if (!store.loyaltyEnabled) return null;
  const [qualifying, rewardsUsed, counter] = await Promise.all([
    db.order.count({ where: { customerId, status: "COMPLETED", subtotalCents: { gte: store.loyaltyMinOrderCents } } }),
    db.order.count({ where: { customerId, loyaltyReward: true, status: { not: "CANCELED" } } }),
    db.loyaltyStamp.groupBy({ by: ["kind"], where: { customerId }, _sum: { count: true } }),
  ]);
  const counterStamps = counter.find((c) => c.kind === "STAMP")?._sum.count ?? 0;
  const counterRewards = counter.find((c) => c.kind === "REWARD")?._sum.count ?? 0;
  return loyaltyStatus(store.loyaltyOrdersRequired, qualifying + counterStamps, rewardsUsed + counterRewards);
}

/** Mesma contagem para vários clientes de uma vez (lista do painel). */
export async function getLoyaltyStamps(store: LoyaltyStore & { id: string }, customerIds: string[]) {
  const result = new Map<string, LoyaltyStatus>();
  if (!store.loyaltyEnabled || customerIds.length === 0) return result;
  const [qualifying, rewards, counter] = await Promise.all([
    db.order.groupBy({
      by: ["customerId"],
      where: { storeId: store.id, customerId: { in: customerIds }, status: "COMPLETED", subtotalCents: { gte: store.loyaltyMinOrderCents } },
      _count: true,
    }),
    db.order.groupBy({
      by: ["customerId"],
      where: { storeId: store.id, customerId: { in: customerIds }, loyaltyReward: true, status: { not: "CANCELED" } },
      _count: true,
    }),
    db.loyaltyStamp.groupBy({ by: ["customerId", "kind"], where: { storeId: store.id, customerId: { in: customerIds } }, _sum: { count: true } }),
  ]);
  const stamps = new Map<string, number>();
  const used = new Map<string, number>();
  const add = (m: Map<string, number>, id: string | null, n: number) => { if (id) m.set(id, (m.get(id) ?? 0) + n); };
  for (const q of qualifying) add(stamps, q.customerId, q._count);
  for (const r of rewards) add(used, r.customerId, r._count);
  for (const c of counter) add(c.kind === "STAMP" ? stamps : used, c.customerId, c._sum.count ?? 0);
  for (const [id, n] of stamps) result.set(id, loyaltyStatus(store.loyaltyOrdersRequired, n, used.get(id) ?? 0));
  return result;
}
