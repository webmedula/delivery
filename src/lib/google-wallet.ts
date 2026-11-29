import "server-only";
import { SignJWT, importPKCS8 } from "jose";
import type { Customer, Store } from "@prisma/client";
import { db } from "./db";
import { appUrl } from "./payments";
import { storeColor } from "./app-icon";
import { getLoyaltyStatus } from "./customers";
import { rewardFromStore, describeReward } from "./discounts";
import { formatPhone } from "./phone";
import { loyaltyClass, loyaltyObject, loyaltyObjectState, walletClassId, walletMessage, walletObjectId, type WalletStore } from "./wallet-pass";

// Carteira do Google (Google Wallet). Liga com duas variáveis:
//   GOOGLE_WALLET_ISSUER_ID: número do emissor (Google Pay & Wallet Console)
//   GOOGLE_WALLET_KEY: chave JSON da conta de serviço (o arquivo inteiro, ou em base64)
// Sem elas, o botão "Adicionar à Carteira do Google" some e o resto continua igual.

type ServiceAccount = { client_email: string; private_key: string };

function serviceAccount(): ServiceAccount | null {
  const raw = process.env.GOOGLE_WALLET_KEY?.trim();
  if (!raw) return null;
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const sa = JSON.parse(json);
    return sa.client_email && sa.private_key ? { client_email: sa.client_email, private_key: sa.private_key } : null;
  } catch {
    return null;
  }
}

const issuerId = () => process.env.GOOGLE_WALLET_ISSUER_ID?.trim() || "";

export function walletEnabled() {
  return Boolean(issuerId() && serviceAccount());
}

type CardStore = Pick<
  Store,
  "id" | "slug" | "name" | "themeColor" | "loyaltyEnabled" | "loyaltyOrdersRequired" | "loyaltyMinOrderCents" | "loyaltyRewardType" | "loyaltyRewardValue" | "loyaltyRewardGift"
>;

function walletStore(store: CardStore): WalletStore {
  return {
    id: store.id,
    name: store.name,
    // Ícone do app da loja (PNG gerado a partir do logo): o Google não aceita SVG.
    logoUrl: `${appUrl()}/loja/${store.slug}/app/icone/512`,
    color: storeColor(store.themeColor),
    reward: describeReward(rewardFromStore(store)),
    ordersRequired: store.loyaltyOrdersRequired,
  };
}

export const cardScanUrl = (customerId: string) => `${appUrl()}/selo/${customerId}`;
export const cardPageUrl = (slug: string) => `${appUrl()}/loja/${slug}`;

/** Link "Adicionar à Carteira do Google" do cartão do cliente (JWT assinado pela conta de serviço). */
export async function walletSaveUrl(store: CardStore, customer: Pick<Customer, "id" | "name" | "phone">): Promise<string | null> {
  const sa = serviceAccount();
  const issuer = issuerId();
  if (!sa || !issuer) return null;
  const status = await getLoyaltyStatus(store, customer.id);
  if (!status) return null;
  const ws = walletStore(store);
  const payload = {
    // A classe vai junto: o Google cria na primeira vez (se já existir, mantém a que está lá).
    loyaltyClasses: [loyaltyClass(issuer, ws)],
    loyaltyObjects: [
      loyaltyObject(issuer, ws, { id: customer.id, name: customer.name, phone: formatPhone(customer.phone) }, status, {
        scanUrl: cardScanUrl(customer.id),
        cardUrl: cardPageUrl(store.slug),
      }),
    ],
  };
  const key = await importPKCS8(sa.private_key, "RS256");
  const jwt = await new SignJWT({ origins: [appUrl()], typ: "savetowallet", payload })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setAudience("google")
    .setIssuedAt()
    .sign(key);
  return `https://pay.google.com/gp/v/save/${jwt}`;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function accessToken(sa: ServiceAccount): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.token;
  const key = await importPKCS8(sa.private_key, "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/wallet_object.issuer" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Google recusou a conta de serviço (${res.status})`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return data.access_token;
}

async function walletPatch(path: string, body: unknown) {
  const sa = serviceAccount();
  if (!sa) return;
  const res = await fetch(`https://walletobjects.googleapis.com/walletobjects/v1/${path}`, {
    method: "PATCH",
    headers: { authorization: `Bearer ${await accessToken(sa)}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
  // 404: o cliente clicou mas não chegou a salvar o cartão. Nada a atualizar.
  if (!res.ok && res.status !== 404) throw new Error(`Carteira do Google respondeu ${res.status}`);
}

/**
 * Atualiza os selos do cartão na Carteira do Google (só para quem salvou o cartão).
 * Nunca derruba quem chamou: se o Google estiver fora, o cartão atualiza no próximo selo.
 */
export async function syncWalletCard(storeId: string, customerId: string | null | undefined) {
  if (!customerId || !walletEnabled()) return;
  try {
    const customer = await db.customer.findFirst({ where: { id: customerId, storeId }, include: { store: true } });
    if (!customer?.googleWalletAt) return;
    const status = await getLoyaltyStatus(customer.store, customer.id);
    if (!status) return;
    const ws = walletStore(customer.store);
    const message = walletMessage(status, ws.reward);
    await walletPatch(`loyaltyObject/${walletObjectId(issuerId(), customer.id)}`, {
      ...loyaltyObjectState(ws, status),
      ...(message ? { messages: [message] } : {}),
    });
  } catch (e) {
    console.error("Carteira do Google: cartão não atualizado:", e instanceof Error ? e.message : e);
  }
}

/** Atualiza nome, cor e logo do modelo do cartão da loja (depois de mudar em Minha loja). */
export async function syncWalletClass(store: CardStore) {
  if (!walletEnabled()) return;
  if (!(await db.customer.count({ where: { storeId: store.id, googleWalletAt: { not: null } } }))) return;
  try {
    const { id: _id, reviewStatus: _r, ...fields } = loyaltyClass(issuerId(), walletStore(store));
    await walletPatch(`loyaltyClass/${walletClassId(issuerId(), store.id)}`, fields);
  } catch (e) {
    console.error("Carteira do Google: modelo do cartão não atualizado:", e instanceof Error ? e.message : e);
  }
}
