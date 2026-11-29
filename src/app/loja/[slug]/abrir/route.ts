import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getSessionCustomer, setCustomerSession, verifyCardOpenToken } from "@/lib/customers";

// Endereço de abertura do app do cartão instalado no iPhone (/loja/<slug>/abrir?t=...).
// O app da tela de início tem login separado do Safari: aqui ele entra sozinho no cartão do cliente.
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const home = new URL(`/loja/${slug}?origem=app`, req.url);
  const token = req.nextUrl.searchParams.get("t");
  const store = await db.store.findUnique({ where: { slug }, select: { id: true } });
  if (!store || !token) return NextResponse.redirect(home);
  if (!(await getSessionCustomer(store.id))) {
    const customerId = await verifyCardOpenToken(store.id, token);
    const customer = customerId ? await db.customer.findFirst({ where: { id: customerId, storeId: store.id }, select: { id: true } }) : null;
    if (customer) await setCustomerSession(store.id, customer.id);
  }
  return NextResponse.redirect(home);
}
