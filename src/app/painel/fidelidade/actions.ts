"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStoreUser } from "@/lib/auth";
import { canTakeOrders } from "@/lib/subscription";
import { db } from "@/lib/db";
import { getLoyaltyStatus } from "@/lib/customers";
import { syncWalletCard } from "@/lib/google-wallet";
import { isValidPhone, normalizePhone } from "@/lib/phone";
import { MAX_STAMPS_AT_ONCE, birthdayOccurrenceYear, parseBirthday } from "@/lib/loyalty-card";

// Selos e prêmios dados no balcão, pelo celular ou computador da loja.

const UNDO_WINDOW_MS = 24 * 60 * 60 * 1000;

async function storeCustomer(formData: FormData) {
  const { store, user } = await requireStoreUser();
  const customer = await db.customer.findFirst({ where: { id: String(formData.get("customerId")), storeId: store.id } });
  if (!customer) redirect("/painel/fidelidade");
  return { store, user, customer };
}

/** Assinatura vencida ou loja bloqueada: não lança selos nem prêmios (o painel mostra o aviso). */
function ensureActive(store: Parameters<typeof canTakeOrders>[0], customerId: string) {
  if (!canTakeOrders(store)) back(customerId, "bloqueado");
}

const back = (id: string, done: string): never => {
  revalidatePath("/painel/fidelidade");
  redirect(`/painel/fidelidade/${id}?feito=${done}`);
};

export async function giveStamps(formData: FormData) {
  const { store, user, customer } = await storeCustomer(formData);
  if (!store.loyaltyEnabled) redirect("/painel/fidelidade");
  ensureActive(store, customer.id);
  const count = Math.round(Number(formData.get("count") ?? 1));
  if (!Number.isFinite(count) || count < 1 || count > MAX_STAMPS_AT_ONCE) back(customer.id, "erro");
  // Cartão cheio: primeiro entrega o prêmio (senão os selos novos ficariam "sobrando").
  const status = await getLoyaltyStatus(store, customer.id);
  if (status?.rewardAvailable) back(customer.id, "cheio");
  await db.loyaltyStamp.create({ data: { storeId: store.id, customerId: customer.id, kind: "STAMP", count, byName: user.name } });
  await syncWalletCard(store.id, customer.id);
  back(customer.id, count > 1 ? `selos-${count}` : "selo");
}

export async function redeemReward(formData: FormData) {
  const { store, user, customer } = await storeCustomer(formData);
  ensureActive(store, customer.id);
  const status = await getLoyaltyStatus(store, customer.id);
  if (!status?.rewardAvailable) back(customer.id, "sem-premio");
  await db.loyaltyStamp.create({ data: { storeId: store.id, customerId: customer.id, kind: "REWARD", count: 1, byName: user.name } });
  await syncWalletCard(store.id, customer.id);
  back(customer.id, "premio");
}

/** Desfaz o último selo ou prêmio lançado no balcão (até 24 horas depois). */
export async function undoLast(formData: FormData) {
  const { store, customer } = await storeCustomer(formData);
  const last = await db.loyaltyStamp.findFirst({ where: { storeId: store.id, customerId: customer.id }, orderBy: { createdAt: "desc" } });
  if (!last || Date.now() - last.createdAt.getTime() > UNDO_WINDOW_MS) back(customer.id, "erro");
  await db.loyaltyStamp.delete({ where: { id: last!.id } });
  await syncWalletCard(store.id, customer.id);
  back(customer.id, "desfeito");
}

export type RegisterState = { error?: string } | undefined;

/** Cadastro rápido no balcão: o cliente fala nome e WhatsApp e já sai com o primeiro selo. */
export async function registerAtCounter(_: RegisterState, formData: FormData): Promise<RegisterState> {
  const { store, user } = await requireStoreUser();
  const name = String(formData.get("name") ?? "").replace(/\s+/g, " ").trim();
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  const birthday = parseBirthday(String(formData.get("birthday") ?? ""));
  if (name.length < 2) return { error: "Informe o nome do cliente." };
  if (!isValidPhone(phone)) return { error: "WhatsApp inválido. Use DDD + número." };
  if (birthday === undefined) return { error: "Aniversário inválido. Use dia/mês, ex.: 15/03." };
  const existing = await db.customer.findUnique({ where: { storeId_phone: { storeId: store.id, phone } } });
  const customer =
    existing ??
    (await db.customer.create({
      data: { storeId: store.id, phone, name, birthday, marketingOptIn: formData.get("marketingOptIn") === "on" },
    }));
  if (existing && birthday && !existing.birthday) await db.customer.update({ where: { id: existing.id }, data: { birthday } });
  const first = formData.get("firstStamp") === "on" && store.loyaltyEnabled && canTakeOrders(store);
  if (first && !(await getLoyaltyStatus(store, customer.id))?.rewardAvailable)
    await db.loyaltyStamp.create({ data: { storeId: store.id, customerId: customer.id, kind: "STAMP", count: 1, byName: user.name } });
  if (first) await syncWalletCard(store.id, customer.id);
  revalidatePath("/painel/fidelidade");
  redirect(`/painel/fidelidade/${customer.id}?feito=${existing ? "ja-tinha" : first ? "cadastro-selo" : "cadastro"}`);
}

export async function updateBirthday(formData: FormData) {
  const { customer } = await storeCustomer(formData);
  const birthday = parseBirthday(String(formData.get("birthday") ?? ""));
  if (birthday === undefined) back(customer.id, "erro");
  await db.customer.update({ where: { id: customer.id }, data: { birthday } });
  back(customer.id, "aniversario");
}

/** A loja abriu o WhatsApp com o aviso: some da lista até o cartão mudar de novo (ou até o próximo aniversário). */
export async function markNoticeSent(customerId: string, kind: "birthday" | "nearReward" | "rewardReady") {
  const { store } = await requireStoreUser();
  const customer = await db.customer.findFirst({ where: { id: customerId, storeId: store.id } });
  if (!customer) return;
  if (kind === "birthday") {
    const year = customer.birthday ? birthdayOccurrenceYear(customer.birthday) : null;
    if (year) await db.customer.update({ where: { id: customer.id }, data: { birthdayNoticeYear: year } });
  } else {
    await db.customer.update({ where: { id: customer.id }, data: { nearRewardNoticeAt: new Date() } });
  }
  revalidatePath("/painel/fidelidade");
}
