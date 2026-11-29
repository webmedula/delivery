// Cartão fidelidade: regras sem dependência de banco (aniversário, avisos e mensagens), para poder testar.

import type { LoyaltyStatus } from "./discounts";

/** "15/03", "15/3" ou "1503" → "03-15" (como fica no banco). Vazio → null. Inválido → undefined. */
export function parseBirthday(input: string | null | undefined): string | null | undefined {
  const raw = (input ?? "").trim();
  if (!raw) return null;
  const m = raw.match(/^(\d{1,2})\s*[/.-]?\s*(\d{1,2})$/) ?? raw.match(/^(\d{2})(\d{2})$/);
  if (!m) return undefined;
  const day = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12 || day < 1) return undefined;
  const daysIn = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > daysIn) return undefined;
  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** "03-15" → "15/03". */
export function formatBirthday(b: string | null | undefined): string {
  const m = b?.match(/^(\d{2})-(\d{2})$/);
  return m ? `${m[2]}/${m[1]}` : "";
}

/** Data de hoje no fuso de Brasília: { year, mmdd, date } (date = meia-noite UTC do dia). */
export function brToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const [y, mo, d] = parts.split("-").map(Number);
  return { year: y, mmdd: `${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`, date: Date.UTC(y, mo - 1, d) };
}

/** Em quantos dias é o próximo aniversário (0 = hoje). 29/02 cai em 28/02 nos anos que não são bissextos. */
export function daysUntilBirthday(birthday: string, now = new Date()): number | null {
  const m = birthday.match(/^(\d{2})-(\d{2})$/);
  if (!m) return null;
  const today = brToday(now);
  const at = (year: number) => {
    let [month, day] = [Number(m[1]), Number(m[2])];
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    if (month === 2 && day === 29 && !leap) day = 28;
    return Date.UTC(year, month - 1, day);
  };
  let next = at(today.year);
  if (next < today.date) next = at(today.year + 1);
  return Math.round((next - today.date) / 86_400_000);
}

/** Ano em que cai o próximo aniversário (o aviso de 28/12 para quem faz em 02/01 conta para o ano seguinte). */
export function birthdayOccurrenceYear(birthday: string, now = new Date()): number | null {
  const inDays = daysUntilBirthday(birthday, now);
  if (inDays === null) return null;
  return new Date(brToday(now).date + inDays * 86_400_000).getUTCFullYear();
}

export type NoticeCustomer = {
  id: string;
  name: string;
  phone: string;
  birthday: string | null;
  birthdayNoticeYear: number | null;
  nearRewardNoticeAt: Date | null;
  /** Último selo ou prêmio (balcão ou pedido): o aviso vale de novo depois de cada mudança no cartão. */
  lastActivityAt: Date | null;
  loyalty: LoyaltyStatus | null;
};

export type Notice =
  | { kind: "birthday"; customer: NoticeCustomer; inDays: number }
  | { kind: "nearReward"; customer: NoticeCustomer }
  | { kind: "rewardReady"; customer: NoticeCustomer };

/**
 * Avisos para a loja mandar pelo WhatsApp: aniversariantes dos próximos `birthdayDays` dias
 * (uma vez por ano), quem está a 1 selo do prêmio e quem já completou o cartão
 * (uma vez a cada mudança no cartão).
 */
export function loyaltyNotices(customers: NoticeCustomer[], now = new Date(), birthdayDays = 7): Notice[] {
  const birthdays: Notice[] = [];
  const cards: Notice[] = [];
  for (const c of customers) {
    if (c.birthday) {
      const inDays = daysUntilBirthday(c.birthday, now);
      if (inDays !== null && inDays <= birthdayDays && c.birthdayNoticeYear !== birthdayOccurrenceYear(c.birthday, now))
        birthdays.push({ kind: "birthday", customer: c, inDays });
    }
    const l = c.loyalty;
    if (!l) continue;
    const pending = !c.nearRewardNoticeAt || (c.lastActivityAt !== null && c.nearRewardNoticeAt < c.lastActivityAt);
    if (!pending) continue;
    if (l.rewardAvailable) cards.push({ kind: "rewardReady", customer: c });
    else if (l.ordersRequired > 1 && l.stamps === l.ordersRequired - 1) cards.push({ kind: "nearReward", customer: c });
  }
  birthdays.sort((a, b) => (a.kind === "birthday" && b.kind === "birthday" ? a.inDays - b.inDays : 0));
  return [...birthdays, ...cards];
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** Texto pronto para a loja mandar no WhatsApp (o lojista ainda pode editar antes de enviar). */
export function noticeMessage(n: Notice, store: { name: string; reward: string; cardUrl: string }): string {
  const nome = firstName(n.customer.name);
  if (n.kind === "birthday")
    return n.inDays === 0
      ? `Feliz aniversário, ${nome}! 🎂 Toda a equipe da ${store.name} deseja um dia incrível. Passa aqui para comemorar com a gente!`
      : `Oi, ${nome}! Seu aniversário está chegando 🎂 A equipe da ${store.name} quer comemorar com você. Passa aqui essa semana!`;
  if (n.kind === "nearReward")
    return `Oi, ${nome}! Falta só 1 selo no seu cartão fidelidade da ${store.name} para ganhar ${store.reward}. Te esperamos! Seu cartão: ${store.cardUrl}`;
  return `Oi, ${nome}! Seu cartão fidelidade da ${store.name} está completo 🎉 Você ganhou ${store.reward}. É só mostrar o cartão na próxima visita: ${store.cardUrl}`;
}

/** Selos em texto curto, ex.: "3 de 10" ou "Prêmio liberado!". */
export function stampsText(l: LoyaltyStatus): string {
  return l.rewardAvailable ? "Prêmio liberado!" : `${l.stamps} de ${l.ordersRequired}`;
}

/** Quantos selos de uma vez o balcão aceita (evita erro de digitação tipo 50). */
export const MAX_STAMPS_AT_ONCE = 5;
