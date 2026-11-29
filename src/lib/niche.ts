// Tipo de negócio da loja (nicho). Um sistema só: o tipo decide os textos e quais
// módulos aparecem no painel e no catálogo. Sem dependência de banco, para poder testar.

import type { BusinessType, OrderStatus } from "@prisma/client";

export type NicheInfo = {
  value: BusinessType;
  /** Valor do ?tipo= no link do cadastro (vem das páginas de venda). */
  param: string;
  title: string;
  examples: string;
};

export const NICHES: NicheInfo[] = [
  { value: "FOOD", param: "delivery", title: "Restaurante e delivery", examples: "Lanchonete, pizzaria, açaí, marmitas" },
  { value: "RETAIL", param: "loja", title: "Loja de roupas e acessórios", examples: "Moda, calçados, bolsas, bijuterias" },
  { value: "PREORDER", param: "encomendas", title: "Encomendas", examples: "Bolos, doces, salgados para festa, marmitas da semana" },
  { value: "BOOKING", param: "barbearia", title: "Barbearia e salão", examples: "Agendamento de horários com cada profissional" },
  { value: "LOYALTY", param: "fidelidade", title: "Só o cartão fidelidade", examples: "Café, confeitaria, sorveteria, padaria: selo a cada compra no balcão" },
];

/** Próximos nichos, mostrados como "em breve" no cadastro. */
export const UPCOMING_NICHES: { title: string; examples: string }[] = [];

export function nicheFromParam(param: string | null | undefined): BusinessType | null {
  // "salao" e "agendamento" também levam ao tipo de agendamento.
  if (param === "salao" || param === "agendamento") return "BOOKING";
  return NICHES.find((n) => n.param === param || n.value === param)?.value ?? null;
}

export function isBusinessType(v: string): v is BusinessType {
  return NICHES.some((n) => n.value === v);
}

type StoreForModules = { businessType: BusinessType; acceptsDelivery: boolean; acceptsShipping?: boolean };

/** Módulos ligados para a loja. O painel e o catálogo perguntam aqui, em vez de testar o tipo. */
export function modulesFor(store: StoreForModules) {
  const retail = store.businessType === "RETAIL";
  const preorder = store.businessType === "PREORDER";
  const booking = store.businessType === "BOOKING";
  const loyaltyOnly = store.businessType === "LOYALTY";
  return {
    /** Só o cartão fidelidade: sem cardápio, sem pedidos online. O painel abre no "Dar selo". */
    loyaltyOnly,
    /** Agenda de horários com profissionais (barbearia, salão). Substitui o quadro de pedidos. */
    booking,
    /** Encomendas com dia e horário marcados, antecedência mínima e sinal. */
    preorder,
    /** Entregadores e bairros: só para quem entrega. */
    couriers: store.acceptsDelivery && !booking && !loyaltyOnly,
    deliveryZones: store.acceptsDelivery && !booking && !loyaltyOnly,
    /** Tempo estimado de preparo/entrega mostrado ao cliente. */
    eta: !retail && !preorder && !booking && !loyaltyOnly,
    /** Cor e tamanho com estoque por variação. */
    variants: retail,
    /** Tela de estoque no painel. */
    stock: retail,
    /** Catálogo em grade com fotos grandes (vitrine), em vez da lista do cardápio. */
    gridCatalog: retail,
    /** Envio pelos Correios/transportadora com tabela de frete. */
    shipping: !booking && !loyaltyOnly && (retail || !!store.acceptsShipping),
    /** Pedido na mesa por QR code: bares, lanchonetes, pizzarias e restaurantes. */
    tables: !retail && !booking && !loyaltyOnly,
  };
}

export type Terms = {
  catalog: string; // "Cardápio" | "Catálogo"
  catalogLower: string;
  preparing: string; // etapa do pedido
  acceptAction: string;
  startAction: string;
  preparingMessage: string; // "foi aceito e já está em preparo"
  emptyCatalog: string;
  categoryPlaceholder: string;
  productExample: string;
  poweredBy: string;
};

const TERMS: Record<BusinessType, Terms> = {
  FOOD: {
    catalog: "Cardápio",
    catalogLower: "cardápio",
    preparing: "Em preparo",
    acceptAction: "Aceitar e preparar",
    startAction: "Começar preparo",
    preparingMessage: "foi aceito e já está em preparo",
    emptyCatalog: "O cardápio ainda está sendo montado.",
    categoryPlaceholder: "Ex.: Lanches",
    productExample: "Preço, ex.: 24,90",
    poweredBy: "Cardápio digital por",
  },
  RETAIL: {
    catalog: "Catálogo",
    catalogLower: "catálogo",
    preparing: "Separando",
    acceptAction: "Aceitar e separar",
    startAction: "Começar a separar",
    preparingMessage: "foi confirmado e já estamos separando as peças",
    emptyCatalog: "O catálogo ainda está sendo montado.",
    categoryPlaceholder: "Ex.: Vestidos",
    productExample: "Preço, ex.: 129,90",
    poweredBy: "Catálogo online por",
  },
  PREORDER: {
    catalog: "Cardápio",
    catalogLower: "cardápio",
    preparing: "Em produção",
    acceptAction: "Confirmar encomenda",
    startAction: "Começar produção",
    preparingMessage: "está confirmada",
    emptyCatalog: "O cardápio de encomendas ainda está sendo montado.",
    categoryPlaceholder: "Ex.: Bolos",
    productExample: "Preço, ex.: 120,00",
    poweredBy: "Encomendas online por",
  },
  BOOKING: {
    catalog: "Serviços",
    catalogLower: "agenda",
    preparing: "Em atendimento",
    acceptAction: "Confirmar horário",
    startAction: "Começar atendimento",
    preparingMessage: "está confirmado",
    emptyCatalog: "Os serviços ainda estão sendo cadastrados.",
    categoryPlaceholder: "Ex.: Cabelo",
    productExample: "Preço, ex.: 45,00",
    poweredBy: "Agendamento online por",
  },
  LOYALTY: {
    catalog: "Cartão fidelidade",
    catalogLower: "cartão fidelidade",
    preparing: "Em preparo",
    acceptAction: "Aceitar",
    startAction: "Começar",
    preparingMessage: "foi aceito",
    emptyCatalog: "",
    categoryPlaceholder: "",
    productExample: "",
    poweredBy: "Cartão fidelidade por",
  },
};

export function termsFor(type: BusinessType = "FOOD"): Terms {
  return TERMS[type] ?? TERMS.FOOD;
}

const BASE_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "Recebido",
  CONFIRMED: "Confirmado",
  PREPARING: "Em preparo",
  OUT_FOR_DELIVERY: "Saiu para entrega",
  READY_FOR_PICKUP: "Pronto para retirar",
  COMPLETED: "Concluído",
  CANCELED: "Cancelado",
};

export function orderStatusLabelsFor(type: BusinessType = "FOOD"): Record<OrderStatus, string> {
  // Encomenda é palavra feminina.
  if (type === "PREORDER")
    return {
      PENDING: "Recebida", CONFIRMED: "Confirmada", PREPARING: "Em produção", OUT_FOR_DELIVERY: "Saiu para entrega",
      READY_FOR_PICKUP: "Pronta para retirar", COMPLETED: "Concluída", CANCELED: "Cancelada",
    };
  if (type === "BOOKING")
    return {
      PENDING: "Agendado", CONFIRMED: "Confirmado", PREPARING: "Em atendimento", OUT_FOR_DELIVERY: "Em atendimento",
      READY_FOR_PICKUP: "Em atendimento", COMPLETED: "Atendido", CANCELED: "Cancelado",
    };
  return { ...BASE_STATUS_LABEL, PREPARING: termsFor(type).preparing };
}

/** Nome da etapa considerando como o pedido chega ("Enviado" no lugar de "Saiu para entrega" no envio). */
export function orderStatusText(status: OrderStatus, fulfillment: string, type: BusinessType = "FOOD") {
  if (fulfillment === "APPOINTMENT") return orderStatusLabelsFor("BOOKING")[status];
  if (fulfillment === "SHIPPING" && status === "OUT_FOR_DELIVERY") return "Enviado";
  if (fulfillment === "SHIPPING" && status === "COMPLETED") return "Entregue";
  if (fulfillment === "TABLE" && status === "READY_FOR_PICKUP") return "Pronto, indo para a mesa";
  if (fulfillment === "TABLE" && status === "COMPLETED") return "Servido";
  return orderStatusLabelsFor(type)[status];
}

/** Como a loja nasce no cadastro, conforme o tipo. */
export function signupDefaultsFor(type: BusinessType) {
  if (type === "RETAIL")
    return {
      store: { businessType: type, acceptsDelivery: false, acceptsPickup: true, whatsappCheckout: true },
      categories: ["Novidades", "Vestidos", "Blusas", "Calças e saias", "Acessórios"],
    };
  if (type === "PREORDER")
    return {
      store: { businessType: type, acceptsDelivery: false, acceptsPickup: true, preorderMinHours: 48, depositPercent: 50 },
      categories: ["Bolos", "Doces", "Salgados", "Kits festa"],
    };
  if (type === "BOOKING")
    return {
      store: { businessType: type, acceptsDelivery: false, acceptsPickup: true },
      categories: ["Cabelo", "Barba", "Combos"],
    };
  if (type === "LOYALTY")
    return {
      // Sem cardápio: só o cartão. Já nasce ligado, com 10 selos e um prêmio para a loja ajustar.
      store: {
        businessType: type, acceptsDelivery: false, acceptsPickup: false,
        loyaltyEnabled: true, loyaltyOrdersRequired: 10, loyaltyRewardGift: "1 produto grátis da casa",
      },
      categories: [] as string[],
    };
  return { store: { businessType: type }, categories: [] as string[] };
}

/** Serviços que a barbearia já ganha no cadastro (o dono ajusta preço e tempo depois). */
export const BOOKING_STARTER_SERVICES: { category: string; name: string; description: string; priceCents: number; durationMinutes: number }[] = [
  { category: "Cabelo", name: "Corte de cabelo", description: "Máquina e tesoura, com acabamento.", priceCents: 4000, durationMinutes: 30 },
  { category: "Barba", name: "Barba", description: "Barba desenhada com toalha quente.", priceCents: 3000, durationMinutes: 30 },
  { category: "Combos", name: "Corte + barba", description: "O combo completo.", priceCents: 6500, durationMinutes: 60 },
];

/** Grade de tamanhos mais comuns, para sugerir no cadastro do produto. */
export const SIZE_PRESETS = [
  { label: "PP ao GG", sizes: ["PP", "P", "M", "G", "GG"] },
  { label: "34 ao 46", sizes: ["34", "36", "38", "40", "42", "44", "46"] },
  { label: "Calçados 34 ao 40", sizes: ["34", "35", "36", "37", "38", "39", "40"] },
  { label: "Tamanho único", sizes: ["U"] },
];
