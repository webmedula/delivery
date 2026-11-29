"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSessionCustomer, setCustomerSession } from "@/lib/customers";
import { isValidPhone, normalizePhone } from "@/lib/phone";
import { parseBirthday } from "@/lib/loyalty-card";

export type JoinState = { error?: string; existing?: boolean } | undefined;

/**
 * Cadastro rápido no cartão fidelidade (QR do balcão): nome, WhatsApp e aniversário, sem senha.
 * O cartão fica neste aparelho. WhatsApp que já tem cartão precisa do PIN ou do código da loja,
 * para ninguém abrir o cartão de outra pessoa digitando o número dela.
 */
export async function joinLoyalty(_: JoinState, formData: FormData): Promise<JoinState> {
  const slug = String(formData.get("slug") ?? "");
  const store = await db.store.findUnique({ where: { slug } });
  if (!store || !store.loyaltyEnabled) return { error: "Esta loja não tem cartão fidelidade." };
  const name = String(formData.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  const birthday = parseBirthday(String(formData.get("birthday") ?? ""));
  if (name.length < 2) return { error: "Informe seu nome." };
  if (!isValidPhone(phone)) return { error: "WhatsApp inválido. Use DDD + número, ex.: (62) 98888-7777." };
  if (birthday === undefined) return { error: "Aniversário inválido. Use dia/mês, ex.: 15/03." };

  const session = await getSessionCustomer(store.id);
  const existing = await db.customer.findUnique({ where: { storeId_phone: { storeId: store.id, phone } } });
  if (existing && existing.id !== session?.id)
    return { existing: true, error: "Este WhatsApp já tem cartão aqui. Entre abaixo com o seu PIN ou com o código que a loja manda no WhatsApp." };

  const marketingOptIn = formData.get("marketingOptIn") === "on";
  const customer = existing
    ? await db.customer.update({ where: { id: existing.id }, data: { name, ...(birthday ? { birthday } : {}), ...(marketingOptIn ? { marketingOptIn } : {}) } })
    : await db.customer.create({ data: { storeId: store.id, phone, name, birthday, marketingOptIn } });
  await setCustomerSession(store.id, customer.id);
  revalidatePath(`/loja/${slug}`, "layout");
  return undefined;
}
