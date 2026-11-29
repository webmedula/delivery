import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";

// Endereço do QR do cartão fidelidade do cliente. A loja lê com a câmera do celular e cai no
// cartão dele no painel, com o botão de dar selo. Se o celular ainda não entrou no painel,
// passa pelo login e volta direto para o cartão.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const target = `/painel/fidelidade/${encodeURIComponent(id)}`;
  const user = await getSessionUser();
  const url = new URL(user ? target : `/entrar?voltar=${encodeURIComponent(target)}`, req.url);
  return NextResponse.redirect(url);
}
