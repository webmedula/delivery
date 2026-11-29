import { describe, expect, it } from "vitest";
import { birthdayOccurrenceYear, daysUntilBirthday, formatBirthday, loyaltyNotices, noticeMessage, parseBirthday, type NoticeCustomer } from "./loyalty-card";
import { describeReward, rewardDiscountCents, rewardFromStore, rewardNote } from "./discounts";
import { planAllowedFor, plansFor } from "./plans";
import { loyaltyClass, loyaltyObject, walletMessage, walletObjectId } from "./wallet-pass";

// 10/06/2026 12:00 em Brasília
const NOW = new Date("2026-06-10T15:00:00Z");

describe("aniversário", () => {
  it("entende dia/mês em vários jeitos", () => {
    expect(parseBirthday("15/03")).toBe("03-15");
    expect(parseBirthday("5/3")).toBe("03-05");
    expect(parseBirthday("1503")).toBe("03-15");
    expect(parseBirthday("29/02")).toBe("02-29");
    expect(parseBirthday("")).toBeNull();
    expect(parseBirthday("31/04")).toBeUndefined();
    expect(parseBirthday("abc")).toBeUndefined();
    expect(formatBirthday("03-15")).toBe("15/03");
  });

  it("conta os dias até o próximo aniversário, virando o ano", () => {
    expect(daysUntilBirthday("06-10", NOW)).toBe(0);
    expect(daysUntilBirthday("06-13", NOW)).toBe(3);
    expect(daysUntilBirthday("06-09", NOW)).toBe(364);
    const dec = new Date("2026-12-29T15:00:00Z");
    expect(daysUntilBirthday("01-02", dec)).toBe(4);
    expect(birthdayOccurrenceYear("01-02", dec)).toBe(2027);
  });
});

const customer = (over: Partial<NoticeCustomer>): NoticeCustomer => ({
  id: "c", name: "Maria Souza", phone: "62988887777", birthday: null, birthdayNoticeYear: null,
  nearRewardNoticeAt: null, lastActivityAt: null, loyalty: null, ...over,
});

describe("avisos do cartão", () => {
  it("lista aniversariantes da semana, uma vez por ano", () => {
    const list = loyaltyNotices([
      customer({ id: "a", birthday: "06-12" }),
      customer({ id: "b", birthday: "06-25" }),
      customer({ id: "c", birthday: "06-10", birthdayNoticeYear: 2026 }),
      customer({ id: "d", birthday: "06-10" }),
    ], NOW);
    expect(list.map((n) => n.customer.id)).toEqual(["d", "a"]);
  });

  it("avisa quem está a 1 selo e quem completou, de novo só depois de mudar o cartão", () => {
    const near = { stamps: 9, ordersRequired: 10, rewardAvailable: false };
    const full = { stamps: 10, ordersRequired: 10, rewardAvailable: true };
    const list = loyaltyNotices([
      customer({ id: "near", loyalty: near, lastActivityAt: new Date("2026-06-09") }),
      customer({ id: "full", loyalty: full }),
      customer({ id: "sent", loyalty: near, nearRewardNoticeAt: new Date("2026-06-09T12:00Z"), lastActivityAt: new Date("2026-06-09T10:00Z") }),
      customer({ id: "again", loyalty: full, nearRewardNoticeAt: new Date("2026-06-01"), lastActivityAt: new Date("2026-06-09") }),
      customer({ id: "far", loyalty: { stamps: 3, ordersRequired: 10, rewardAvailable: false } }),
    ], NOW);
    expect(list.map((n) => `${n.kind}:${n.customer.id}`)).toEqual(["nearReward:near", "rewardReady:full", "rewardReady:again"]);
  });

  it("monta a mensagem com o primeiro nome e o prêmio", () => {
    const [n] = loyaltyNotices([customer({ loyalty: { stamps: 9, ordersRequired: 10, rewardAvailable: false } })], NOW);
    expect(noticeMessage(n, { name: "Doce Grão", reward: "1 café grátis", cardUrl: "https://x/loja/doce" })).toBe(
      "Oi, Maria! Falta só 1 selo no seu cartão fidelidade da Doce Grão para ganhar 1 café grátis. Te esperamos! Seu cartão: https://x/loja/doce",
    );
  });
});

describe("prêmio em produto", () => {
  const gift = rewardFromStore({ loyaltyRewardType: "PERCENT", loyaltyRewardValue: 10, loyaltyRewardGift: " 1 cookie com sorvete " });
  const percent = rewardFromStore({ loyaltyRewardType: "PERCENT", loyaltyRewardValue: 10, loyaltyRewardGift: "" });

  it("descreve e não desconta quando é produto", () => {
    expect(describeReward(gift)).toBe("1 cookie com sorvete");
    expect(rewardDiscountCents(5000, gift)).toBe(0);
    expect(describeReward(percent)).toBe("10% de desconto");
    expect(rewardDiscountCents(5000, percent)).toBe(500);
  });

  it("vai como observação do pedido", () => {
    expect(rewardNote(gift, "sem açúcar")).toBe("🎁 Prêmio da fidelidade: 1 cookie com sorvete\nsem açúcar");
    expect(rewardNote(gift, "")).toBe("🎁 Prêmio da fidelidade: 1 cookie com sorvete");
    expect(rewardNote(percent, "sem açúcar")).toBe("sem açúcar");
  });
});

describe("planos por tipo de loja", () => {
  const plans = [{ code: "basico" }, { code: "fidelidade" }, { code: "completo" }];
  it("cartão fidelidade só vê o plano Fidelidade, e as outras lojas não veem ele", () => {
    expect(plansFor("LOYALTY", plans).map((p) => p.code)).toEqual(["fidelidade"]);
    expect(plansFor("FOOD", plans).map((p) => p.code)).toEqual(["basico", "completo"]);
    expect(planAllowedFor("BOOKING", "fidelidade")).toBe(false);
  });
});

describe("Carteira do Google", () => {
  const store = { id: "s1", name: "Doce Grão Café", logoUrl: "https://app/loja/doce/app/icone/512", color: "#7c2d12", reward: "1 café grátis", ordersRequired: 10 };
  it("monta o modelo e o cartão do cliente com selos e QR", () => {
    expect(loyaltyClass("338", store)).toMatchObject({ id: "338.webtenda_s1", programName: "Doce Grão Café", hexBackgroundColor: "#7c2d12" });
    const obj = loyaltyObject("338", store, { id: "c1", name: "Maria", phone: "(62) 98888-7777" }, { stamps: 3, ordersRequired: 10, rewardAvailable: false }, {
      scanUrl: "https://app/selo/c1", cardUrl: "https://app/loja/doce",
    });
    expect(obj.id).toBe(walletObjectId("338", "c1"));
    expect(obj.loyaltyPoints.balance.string).toBe("3 de 10");
    expect(obj.barcode).toMatchObject({ type: "QR_CODE", value: "https://app/selo/c1" });
  });

  it("avisa no celular só quando falta 1 selo ou o cartão completou", () => {
    expect(walletMessage({ stamps: 3, ordersRequired: 10, rewardAvailable: false }, "x")).toBeNull();
    expect(walletMessage({ stamps: 9, ordersRequired: 10, rewardAvailable: false }, "x")?.messageType).toBe("TEXT_AND_NOTIFY");
    expect(walletMessage({ stamps: 10, ordersRequired: 10, rewardAvailable: true }, "x")?.header).toContain("completo");
  });
});
