import Link from "next/link";
import { db } from "@/lib/db";
import { AuthForm } from "@/components/AuthForm";
import { TRIAL_DAYS } from "@/lib/subscription";
import { claimSample } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ativar minha loja · WebTenda", robots: { index: false, follow: false } };

/** Lojista assume a amostra pronta que a WebTenda montou para ele. */
export default async function ClaimSamplePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = await db.store.findUnique({
    where: { sampleToken: token },
    select: { name: true, slug: true, _count: { select: { products: true } } },
  });
  if (!store) {
    return (
      <>
        <h1 className="mb-2 text-lg font-semibold">Esta loja já foi ativada</h1>
        <p className="text-sm text-stone-600">Se foi você, é só entrar com o e-mail e a senha que você criou.</p>
        <Link href="/entrar" className="btn mt-4 w-full">Entrar no painel</Link>
      </>
    );
  }
  return (
    <>
      <p className="text-sm font-medium text-brand-700">Sua loja já está montada</p>
      <h1 className="mb-2 text-lg font-semibold">Ativar {store.name}</h1>
      <p className="mb-4 text-sm text-stone-600">
        Montamos o cardápio com {store._count.products} produtos. Crie seu acesso e a loja fica sua: {TRIAL_DAYS} dias grátis, sem cartão e sem comissão por pedido.{" "}
        <Link href={`/loja/${store.slug}`} className="underline" target="_blank">Ver o cardápio</Link>
      </p>
      <AuthForm
        action={claimSample}
        submitLabel="Ativar minha loja grátis"
        fields={[
          { name: "name", label: "Seu nome", autoComplete: "name" },
          { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
          { name: "password", label: "Crie uma senha (mínimo 8 caracteres)", type: "password", autoComplete: "new-password" },
        ]}
      >
        <input type="hidden" name="token" value={token} />
      </AuthForm>
      <p className="mt-3 text-center text-xs text-stone-500">
        Ao ativar você concorda com os <a href="https://webtenda.com.br/termos/" className="underline">termos de uso</a>. Depois dá para mudar preço, foto e tudo pelo painel.
      </p>
    </>
  );
}
