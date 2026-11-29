import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getSessionCustomer } from "@/lib/customers";
import { walletSaveUrl } from "@/lib/google-wallet";

// "Adicionar à Carteira do Google": anota que o cliente salvou (para atualizar os selos lá depois)
// e manda para a tela do Google com o cartão pronto.
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const back = new URL(`/loja/${slug}`, req.url);
  const store = await db.store.findUnique({ where: { slug } });
  if (!store) return NextResponse.redirect(back);
  const customer = await getSessionCustomer(store.id);
  if (!customer) return NextResponse.redirect(back);
  const url = await walletSaveUrl(store, customer).catch((e) => {
    console.error("Carteira do Google: link não gerado:", e instanceof Error ? e.message : e);
    return null;
  });
  if (!url) return NextResponse.redirect(back);
  await db.customer.update({ where: { id: customer.id }, data: { googleWalletAt: new Date() } });
  return NextResponse.redirect(url);
}
