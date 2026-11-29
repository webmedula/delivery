import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStoreUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLoyaltyStatus } from "@/lib/customers";
import { describeReward, rewardFromStore } from "@/lib/discounts";
import { formatPhone, whatsappLink } from "@/lib/phone";
import { MAX_STAMPS_AT_ONCE, formatBirthday } from "@/lib/loyalty-card";
import { storeUrl } from "@/lib/store-url";
import { LoginCodeButton } from "@/components/LoginCodeButton";
import { giveStamps, redeemReward, undoLast, updateBirthday } from "../actions";

export const dynamic = "force-dynamic";

const dateTime = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

const DONE: Record<string, { text: string; tone: "ok" | "warn" }> = {
  selo: { text: "Selo dado ✓", tone: "ok" },
  premio: { text: "Prêmio entregue ✓ O cartão começou de novo.", tone: "ok" },
  desfeito: { text: "Último lançamento desfeito.", tone: "ok" },
  cadastro: { text: "Cliente cadastrado ✓", tone: "ok" },
  "cadastro-selo": { text: "Cliente cadastrado e primeiro selo dado ✓", tone: "ok" },
  "ja-tinha": { text: "Este WhatsApp já tinha cartão. Abrimos o cartão dele (nenhum selo foi dado).", tone: "warn" },
  cheio: { text: "O cartão está completo. Entregue o prêmio antes de dar selos novos.", tone: "warn" },
  "sem-premio": { text: "Este cliente ainda não tem prêmio para retirar.", tone: "warn" },
  aniversario: { text: "Aniversário salvo ✓", tone: "ok" },
  erro: { text: "Não deu certo. Confira e tente de novo.", tone: "warn" },
  bloqueado: { text: "Sua assinatura está vencida: regularize em Assinatura para voltar a dar selos.", tone: "warn" },
};

function doneMessage(key?: string) {
  if (!key) return null;
  const m = key.match(/^selos-(\d)$/);
  if (m) return { text: `${m[1]} selos dados ✓`, tone: "ok" as const };
  return DONE[key] ?? null;
}

export default async function CustomerCardPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ feito?: string }> }) {
  const { store } = await requireStoreUser();
  const [{ id }, { feito }] = await Promise.all([params, searchParams]);
  const customer = await db.customer.findFirst({ where: { id, storeId: store.id } });
  if (!customer) notFound();
  const [status, history, onlineOrders] = await Promise.all([
    getLoyaltyStatus(store, customer.id),
    db.loyaltyStamp.findMany({ where: { customerId: customer.id }, orderBy: { createdAt: "desc" }, take: 15 }),
    db.order.count({ where: { customerId: customer.id, status: "COMPLETED" } }),
  ]);
  const reward = describeReward(rewardFromStore(store));
  const done = doneMessage(feito);
  const last = history[0];
  const recentMinutes = last ? Math.floor((Date.now() - last.createdAt.getTime()) / 60_000) : null;
  const canUndo = !!last && Date.now() - last.createdAt.getTime() < 24 * 60 * 60 * 1000;
  const hidden = <input type="hidden" name="customerId" value={customer.id} />;

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link href="/painel/fidelidade" className="text-sm text-brand-700 hover:underline">‹ Dar selo para outro cliente</Link>
      {done && (
        <p className={`rounded-xl px-4 py-3 text-center font-semibold ${done.tone === "ok" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900"}`} role="status">
          {done.text}
        </p>
      )}

      <section className="card space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{customer.name}</h1>
            <a href={whatsappLink(customer.phone)} target="_blank" className="text-sm text-stone-600 hover:underline">{formatPhone(customer.phone)}</a>
          </div>
          <Link href={`/painel/clientes/${customer.id}`} className="text-sm text-brand-700 hover:underline">Ficha completa</Link>
        </div>

        {!status ? (
          <p className="text-sm text-stone-600">O programa de fidelidade está desligado. Ligue em <Link href="/painel/promocoes" className="underline">Cupons</Link>.</p>
        ) : (
          <>
            <div className="flex flex-wrap justify-center gap-2" aria-label={`${status.stamps} de ${status.ordersRequired} selos`}>
              {Array.from({ length: status.ordersRequired }, (_, i) => (
                <span
                  key={i}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border-2 text-xl ${i < status.stamps ? "border-brand-600 bg-brand-600 text-white" : "border-dashed border-stone-300 text-stone-300"}`}
                >
                  ★
                </span>
              ))}
            </div>
            <p className="text-center text-sm text-stone-600">
              {status.rewardAvailable ? <strong className="text-green-700">Cartão completo! Ganhou {reward}.</strong> : <>{status.stamps} de {status.ordersRequired} selos · prêmio: {reward}</>}
            </p>

            {status.rewardAvailable ? (
              <form action={redeemReward}>
                {hidden}
                <button className="btn w-full py-4 text-lg" style={{ backgroundColor: "#16a34a" }}>🎁 Entregar o prêmio</button>
              </form>
            ) : (
              <>
                {recentMinutes !== null && recentMinutes < 10 && last?.kind === "STAMP" && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    Atenção: este cliente já ganhou selo {recentMinutes === 0 ? "agora há pouco" : `há ${recentMinutes} min`}.
                  </p>
                )}
                <form action={giveStamps}>
                  {hidden}
                  <input type="hidden" name="count" value="1" />
                  <button className="btn w-full py-4 text-lg">★ Dar 1 selo</button>
                </form>
                <form action={giveStamps} className="flex items-center justify-center gap-2 text-sm">
                  {hidden}
                  <span className="text-stone-600">Comprou mais de uma vez?</span>
                  <select name="count" className="input w-auto py-1" defaultValue="2">
                    {Array.from({ length: MAX_STAMPS_AT_ONCE - 1 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n} selos</option>)}
                  </select>
                  <button className="btn-ghost">Dar</button>
                </form>
              </>
            )}
          </>
        )}
      </section>

      <section className="card space-y-2 text-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Últimos lançamentos no balcão</h2>
          {canUndo && (
            <form action={undoLast}>{hidden}<button className="text-red-600 hover:underline">Desfazer o último</button></form>
          )}
        </div>
        {history.length === 0 && <p className="text-stone-500">Nenhum selo no balcão ainda.</p>}
        <ul className="divide-y divide-stone-100">
          {history.map((h) => (
            <li key={h.id} className="flex justify-between py-1.5">
              <span>{h.kind === "REWARD" ? "🎁 Prêmio entregue" : h.count > 1 ? `★ ${h.count} selos` : "★ 1 selo"}{h.byName ? <span className="text-stone-500"> · {h.byName}</span> : null}</span>
              <span className="text-stone-500">{dateTime.format(h.createdAt)}</span>
            </li>
          ))}
        </ul>
        {onlineOrders > 0 && <p className="text-stone-500">Mais {onlineOrders} pedido(s) online concluído(s), que também contam selo.</p>}
        {customer.googleWalletAt && <p className="text-stone-500">Cartão salvo na Carteira do Google: atualiza sozinho a cada selo.</p>}
      </section>

      <section className="card space-y-2 text-sm">
        <h2 className="font-semibold">Cliente trocou de celular?</h2>
        <p className="text-stone-600">Gere um código e mande no WhatsApp dele. Com o código, ele abre o mesmo cartão no celular novo.</p>
        <LoginCodeButton customerId={customer.id} phone={customer.phone} firstName={customer.name.split(" ")[0]} storeName={store.name} accountUrl={await storeUrl(store.slug)} />
      </section>

      <form action={updateBirthday} className="card flex flex-wrap items-end gap-2 text-sm">
        {hidden}
        <div>
          <label className="label" htmlFor="birthday">Aniversário</label>
          <input id="birthday" name="birthday" defaultValue={formatBirthday(customer.birthday)} placeholder="dia/mês" className="input w-32" inputMode="numeric" />
        </div>
        <button className="btn-ghost">Salvar</button>
        {!customer.marketingOptIn && <p className="w-full text-xs text-stone-500">Este cliente não aceitou receber mensagens, então não aparece nos avisos.</p>}
      </form>
    </div>
  );
}
