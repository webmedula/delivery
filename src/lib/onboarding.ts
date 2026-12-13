// Primeiros passos do lojista no teste grátis e a etapa do funil em que cada loja está.
// Funções puras, para testar e para usar tanto no painel quanto na administração.

import type { BusinessType } from "@prisma/client";

export type OnboardingInput = {
  businessType: BusinessType;
  whatsapp: string | null;
  logoUrl: string | null;
  acceptsDelivery: boolean;
  deliveryFeeCents: number;
  deliveryMinutesMin: number | null;
  products: number;
  activeZones: number;
  orders: number;
};

export type OnboardingStep = { key: string; title: string; hint: string; href: string; done: boolean };

/**
 * Passos para a loja ficar pronta para vender, na ordem em que fazem sentido.
 * Vale para quem recebe pedidos pelo cardápio (barbearia e cartão fidelidade têm telas próprias).
 */
export function onboardingSteps(s: OnboardingInput): OnboardingStep[] {
  const isRetail = s.businessType === "RETAIL";
  const item = isRetail ? "produto" : "item";
  return [
    {
      key: "products",
      title: `Cadastre o primeiro ${item}`,
      hint: "Nome, preço e uma foto. Pode começar com os mais vendidos e completar depois.",
      href: "/painel/cardapio",
      done: s.products > 0,
    },
    {
      key: "whatsapp",
      title: "Informe o WhatsApp da loja",
      hint: "Os pedidos e as dúvidas dos clientes chegam nele.",
      href: "/painel/loja",
      done: !!s.whatsapp,
    },
    {
      key: "delivery",
      title: s.acceptsDelivery ? "Defina a taxa de entrega e o tempo" : "Confira retirada e tempo de preparo",
      hint: s.acceptsDelivery ? "Taxa única ou por bairro, e quanto tempo o pedido leva para chegar." : "O cliente vê quanto tempo leva para ficar pronto.",
      href: "/painel/loja",
      done: !s.acceptsDelivery || s.deliveryFeeCents > 0 || s.activeZones > 0 || s.deliveryMinutesMin != null,
    },
    {
      key: "logo",
      title: "Coloque o logo da loja",
      hint: "O cardápio fica com a cara do seu negócio e passa confiança.",
      href: "/painel/loja",
      done: !!s.logoUrl,
    },
    {
      key: "order",
      title: "Faça um pedido de teste",
      hint: "Abra o cardápio no celular e peça como se fosse cliente. Assim você vê o pedido chegar aqui.",
      href: "",
      done: s.orders > 0,
    },
  ];
}

/** Etapa do funil: até onde a loja chegou desde o cadastro. */
export type FunnelStage = "SIGNED_UP" | "HAS_PRODUCTS" | "HAS_ORDERS" | "SUBSCRIBED";

export const funnelStageLabel: Record<FunnelStage, string> = {
  SIGNED_UP: "Só se cadastrou",
  HAS_PRODUCTS: "Montou o cardápio",
  HAS_ORDERS: "Recebeu pedido",
  SUBSCRIBED: "Assinou",
};

export function funnelStage(s: {
  products: number;
  orders: number;
  subscriptionStatus: string;
  billingSubscriptionId: string | null;
}): FunnelStage {
  if (s.billingSubscriptionId || s.subscriptionStatus === "ACTIVE") return "SUBSCRIBED";
  if (s.orders > 0) return "HAS_ORDERS";
  if (s.products > 0) return "HAS_PRODUCTS";
  return "SIGNED_UP";
}

/**
 * Mensagem pronta para o administrador chamar o lojista no WhatsApp, conforme a etapa.
 * O objetivo é sempre o próximo passo, não "vender".
 */
export function nudgeMessage(input: { ownerName: string; storeName: string; stage: FunnelStage; daysLeft: number }): string {
  const first = input.ownerName.trim().split(/\s+/)[0] || "tudo bem";
  const hi = `Oi, ${first}! Aqui é da WebTenda.`;
  const days = input.daysLeft > 0 ? ` Faltam ${input.daysLeft} dia(s) do seu teste grátis.` : "";
  switch (input.stage) {
    case "SIGNED_UP":
      return `${hi} Vi que você criou a ${input.storeName}, mas o cardápio ainda está vazio.${days} Quer que eu monte ele para você? É só me mandar uma foto do seu cardápio atual.`;
    case "HAS_PRODUCTS":
      return `${hi} O cardápio da ${input.storeName} já está no ar!${days} Já mandou o link para algum cliente? Posso te ajudar a divulgar no WhatsApp e no Instagram.`;
    case "HAS_ORDERS":
      return input.daysLeft > 0
        ? `${hi} Que bom ver os pedidos chegando na ${input.storeName}!${days} Para não parar quando o teste acabar, é só escolher o plano em Assinatura no painel. Ficou alguma dúvida?`
        : `${hi} O teste grátis da ${input.storeName} acabou e o cardápio parou de receber pedidos. Para voltar, é só escolher o plano em Assinatura no painel. Posso ajudar?`;
    case "SUBSCRIBED":
      return `${hi} Obrigado por assinar a WebTenda! Precisando de algo na ${input.storeName}, é só chamar.`;
  }
}

/** O lojista deve ver o aviso de teste com mais destaque quando faltam poucos dias. */
export const TRIAL_URGENT_DAYS = 5;
