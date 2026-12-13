import { describe, expect, it } from "vitest";
import { funnelStage, nudgeMessage, onboardingSteps } from "./onboarding";

const fresh = {
  businessType: "FOOD" as const, whatsapp: null, logoUrl: null, acceptsDelivery: true,
  deliveryFeeCents: 0, deliveryMinutesMin: null as number | null, products: 0, activeZones: 0, orders: 0,
};

describe("onboardingSteps", () => {
  it("loja recém-criada tem todos os passos por fazer", () => {
    expect(onboardingSteps(fresh).filter((s) => s.done)).toHaveLength(0);
  });
  it("entrega conta como feita com taxa, bairro, tempo ou sem entrega", () => {
    const done = (o: Partial<typeof fresh>) => onboardingSteps({ ...fresh, ...o }).find((s) => s.key === "delivery")!.done;
    expect(done({ deliveryFeeCents: 500 })).toBe(true);
    expect(done({ activeZones: 2 })).toBe(true);
    expect(done({ deliveryMinutesMin: 30 })).toBe(true);
    expect(done({ acceptsDelivery: false })).toBe(true);
    expect(done({})).toBe(false);
  });
  it("loja completa tem tudo feito", () => {
    const all = onboardingSteps({ ...fresh, whatsapp: "5562999999999", logoUrl: "/img/x", deliveryFeeCents: 500, products: 3, orders: 1 });
    expect(all.every((s) => s.done)).toBe(true);
  });
});

describe("funnelStage", () => {
  const base = { products: 0, orders: 0, subscriptionStatus: "TRIALING", billingSubscriptionId: null };
  it("segue a ordem cadastro, cardápio, pedido, assinatura", () => {
    expect(funnelStage(base)).toBe("SIGNED_UP");
    expect(funnelStage({ ...base, products: 4 })).toBe("HAS_PRODUCTS");
    expect(funnelStage({ ...base, products: 4, orders: 1 })).toBe("HAS_ORDERS");
    expect(funnelStage({ ...base, billingSubscriptionId: "sub_1" })).toBe("SUBSCRIBED");
    expect(funnelStage({ ...base, subscriptionStatus: "ACTIVE" })).toBe("SUBSCRIBED");
  });
});

describe("nudgeMessage", () => {
  it("usa o primeiro nome e oferece montar o cardápio para quem só se cadastrou", () => {
    const m = nudgeMessage({ ownerName: "José da Silva", storeName: "Lanche do Zé", stage: "SIGNED_UP", daysLeft: 10 });
    expect(m).toContain("Oi, José!");
    expect(m).toContain("Faltam 10 dia(s)");
    expect(m).toContain("monte ele para você");
  });
  it("teste vencido com pedidos fala em voltar a receber pedidos", () => {
    expect(nudgeMessage({ ownerName: "Ana", storeName: "X", stage: "HAS_ORDERS", daysLeft: 0 })).toContain("parou de receber pedidos");
  });
});
