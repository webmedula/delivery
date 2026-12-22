// Amostra pronta: o administrador monta a loja de um lojista que ainda não é cliente (prospecção),
// manda o link pelo WhatsApp e o lojista assume a loja pelo link de ativação.
//
// O cardápio é colado como texto, do jeito que vem do Instagram, do iFood ou de uma foto do cardápio:
//
//   Lanches
//   X-Burger - pão, carne 150g e queijo - R$ 25,90
//   X-Bacon ........ 29,90
//   Bebidas:
//   Coca lata | 6,00
//
// Linha com preço no fim vira produto; linha sem preço vira categoria.

import { parseBRLToCents } from "./money";

/** Dias que a amostra aceita pedidos de teste antes de ser ativada. */
export const SAMPLE_DAYS = 30;

export type SampleItem = { name: string; description: string | null; priceCents: number };
export type SampleCategory = { name: string; items: SampleItem[] };

// Preço no fim da linha: precisa de "R$", de centavos (",90") ou de um separador antes ("-", "|", "...", tab),
// para "Combo 2" ou "Pizza 8 fatias" não virarem preço.
const PRICE_AT_END =
  /^(.*?)(?:\s*(?:R\$\s*)(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)|\s+(\d{1,3}(?:\.\d{3})*,\d{2}|\d+[.,]\d{2})|\s*(?:[-–—|:]|\.{2,}|\t)\s*(\d+(?:[.,]\d{1,2})?))\s*$/;

function clean(text: string) {
  return text.replace(/\s+/g, " ").replace(/^[\s\-–—•*·#|:.]+|[\s\-–—•*·|:.]+$/g, "").trim();
}

/** Uma linha do cardápio: produto (com preço) ou null (é categoria ou texto solto). */
export function parseItemLine(line: string): SampleItem | null {
  const m = line.trim().match(PRICE_AT_END);
  if (!m) return null;
  const price = m[2] ?? m[3] ?? m[4];
  const priceCents = parseBRLToCents(price);
  if (priceCents === null || priceCents <= 0) return null;
  const [name, ...rest] = m[1].split(/\s+[-–—|]\s+/).map(clean).filter(Boolean);
  if (!name) return null;
  return { name: name.slice(0, 120), description: rest.length ? rest.join(" · ").slice(0, 500) : null, priceCents };
}

/** Lê o cardápio colado. Produtos antes da primeira categoria ficam em "Cardápio". */
export function parseMenu(text: string): SampleCategory[] {
  const categories: SampleCategory[] = [];
  let current: SampleCategory | null = null;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const item = parseItemLine(raw);
    if (item) {
      if (!current) categories.push((current = { name: "Cardápio", items: [] }));
      current.items.push(item);
      continue;
    }
    const name = clean(raw);
    if (!name) continue;
    // Linha sem preço logo depois de um produto, começando com minúscula ou "(": é a descrição dele.
    const last = current?.items.at(-1);
    if (last && /^[a-zà-ú(]/.test(name)) {
      last.description = [last.description, name].filter(Boolean).join(" · ").slice(0, 500);
      continue;
    }
    categories.push((current = { name: name.slice(0, 60), items: [] }));
  }
  return categories.filter((c) => c.items.length > 0);
}

/** Mensagem pronta para mandar ao lojista pelo WhatsApp junto com a amostra. */
export function sampleMessage(input: { storeName: string; storeLink: string; claimLink: string; sender?: string }) {
  const who = input.sender ? `Aqui é ${input.sender}, da WebTenda.` : "Aqui é da WebTenda.";
  return [
    `Oi, tudo bem? ${who}`,
    `Montei de presente uma amostra do cardápio digital da ${input.storeName}, já com os produtos de vocês: ${input.storeLink}`,
    "O cliente escolhe, monta a sacola e o pedido chega pronto no WhatsApp da loja, sem comissão por pedido. Pode fazer um pedido de teste para ver como fica.",
    `Se gostar, é só ativar por este link que a loja fica sua, com 14 dias grátis e sem cartão: ${input.claimLink}`,
    "Se quiser, eu mesmo ajusto preço, foto ou o que precisar.",
  ].join("\n\n");
}
