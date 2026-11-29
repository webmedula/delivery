// Cartão fidelidade na Carteira do Google (Google Wallet): monta a "classe" (o modelo
// do cartão da loja) e o "objeto" (o cartão de cada cliente). Sem rede nem banco, para poder testar.
// Documentação: https://developers.google.com/wallet/retail/loyalty-cards

import type { LoyaltyStatus } from "./discounts";
import { stampsText } from "./loyalty-card";

/** Ids aceitos pelo Google: letras, números, ".", "_" e "-", prefixados pelo id do emissor. */
const safe = (s: string) => s.replace(/[^\w.-]/g, "_");
export const walletClassId = (issuerId: string, storeId: string) => `${issuerId}.webtenda_${safe(storeId)}`;
export const walletObjectId = (issuerId: string, customerId: string) => `${issuerId}.cliente_${safe(customerId)}`;

export type WalletStore = {
  id: string;
  name: string;
  /** Endereço público do ícone da loja em PNG (o Google não aceita SVG). */
  logoUrl: string;
  color: string; // #rrggbb
  reward: string; // "1 cookie com sorvete"
  ordersRequired: number;
};

export type WalletCustomer = { id: string; name: string; phone: string };

export function loyaltyClass(issuerId: string, s: WalletStore) {
  return {
    id: walletClassId(issuerId, s.id),
    issuerName: s.name.slice(0, 20) || "Cartão fidelidade",
    programName: s.name.slice(0, 40) || "Cartão fidelidade",
    localizedProgramName: { defaultValue: { language: "pt-BR", value: s.name } },
    programLogo: { sourceUri: { uri: s.logoUrl }, contentDescription: { defaultValue: { language: "pt-BR", value: s.name } } },
    hexBackgroundColor: s.color,
    countryCode: "BR",
    reviewStatus: "UNDER_REVIEW",
    multipleDevicesAndHoldersAllowedStatus: "ONE_USER_ALL_DEVICES",
  };
}

/** Partes do cartão que mudam a cada selo (vão no PATCH quando o cartão já está na carteira). */
export function loyaltyObjectState(s: Pick<WalletStore, "reward" | "ordersRequired">, status: LoyaltyStatus) {
  return {
    loyaltyPoints: { label: "Selos", balance: { string: stampsText(status) } },
    textModulesData: [
      {
        id: "premio",
        header: status.rewardAvailable ? "Você ganhou" : `A cada ${s.ordersRequired} selos`,
        body: status.rewardAvailable ? `${s.reward}. Mostre este cartão no caixa.` : s.reward,
      },
    ],
  };
}

export function loyaltyObject(
  issuerId: string,
  s: WalletStore,
  c: WalletCustomer,
  status: LoyaltyStatus,
  links: { scanUrl: string; cardUrl: string },
) {
  return {
    id: walletObjectId(issuerId, c.id),
    classId: walletClassId(issuerId, s.id),
    state: "ACTIVE",
    accountId: c.phone,
    accountName: c.name,
    // O QR leva ao painel da loja: o lojista lê com a câmera do celular e dá o selo.
    barcode: { type: "QR_CODE", value: links.scanUrl, alternateText: "Mostre no caixa para ganhar o selo" },
    linksModuleData: { uris: [{ id: "cartao", uri: links.cardUrl, description: "Abrir meu cartão" }] },
    ...loyaltyObjectState(s, status),
  };
}

/** Aviso que aparece no cartão (e no celular, quando notify) depois de uma mudança importante. */
export function walletMessage(status: LoyaltyStatus, reward: string) {
  if (status.rewardAvailable)
    return { id: `premio_${Date.now()}`, header: "Cartão completo! 🎉", body: `Você ganhou ${reward}. Mostre o cartão no caixa.`, messageType: "TEXT_AND_NOTIFY" };
  if (status.ordersRequired > 1 && status.stamps === status.ordersRequired - 1)
    return { id: `falta1_${Date.now()}`, header: "Falta só 1 selo", body: `Na próxima compra você ganha ${reward}.`, messageType: "TEXT_AND_NOTIFY" };
  return null;
}
