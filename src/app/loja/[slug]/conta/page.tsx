import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { formatBRL } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { orderStatusLabelsFor } from "@/lib/order-status";
import { formatAppointment } from "@/lib/booking";
import { getLoyaltyStatus, getSessionCustomer } from "@/lib/customers";
import { LoyaltyCardPanel } from "@/lib/loyalty-page";
import { customerLogout, deleteCustomerAddress } from "../actions";
import { CustomerLoginForm, CustomerPinForm, CustomerProfileForm, ReorderButton } from "@/components/CustomerAccount";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Minha conta" };

const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });

export default async function AccountPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const store = await db.store.findUnique({ where: { slug } });
  if (!store) notFound();
  // Loja só de cartão fidelidade: o cartão (e o login nele) fica na própria página da loja.
  if (store.businessType === "LOYALTY") redirect(`/loja/${slug}`);
  const customer = await getSessionCustomer(store.id);

  const booking = store.businessType === "BOOKING";
  const back = <Link href={`/loja/${slug}`} className="text-sm text-brand-700">← {booking ? "Voltar para a agenda" : "Voltar ao cardápio"}</Link>;

  if (!customer) {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-4 py-8">
        {back}
        <h1 className="text-2xl font-bold">Minha conta · {store.name}</h1>
        <div className="card space-y-2 text-sm text-stone-700">
          {booking ? (
            <>
              <p><strong>Primeira vez aqui?</strong> Não precisa de cadastro nem senha: agende informando seu WhatsApp e a conta é criada na hora, já entrando neste aparelho.</p>
              <p>Com a conta você vê seus horários, cancela se precisar{store.loyaltyEnabled ? " e junta selos de fidelidade" : ""}.</p>
            </>
          ) : (
            <>
              <p><strong>Primeira vez aqui?</strong> Não precisa de cadastro nem senha: faça seu pedido informando seu WhatsApp e a conta é criada na hora, já entrando neste aparelho.</p>
              <p>Com a conta você guarda seus endereços, vê seus pedidos, pede de novo com um toque{store.loyaltyEnabled ? " e junta selos de fidelidade" : ""}.</p>
            </>
          )}
        </div>
        <CustomerLoginForm slug={slug} storeWhatsapp={store.whatsapp} />
      </main>
    );
  }

  const [orders, addresses, loyalty, availableIds] = await Promise.all([
    db.order.findMany({
      where: { customerId: customer.id },
      include: { items: true },
      orderBy: store.businessType === "BOOKING" ? { scheduledFor: "desc" } : { createdAt: "desc" },
      take: 20,
    }),
    db.customerAddress.findMany({ where: { customerId: customer.id }, orderBy: { lastUsedAt: "desc" } }),
    getLoyaltyStatus(store, customer.id),
    db.product.findMany({ where: { storeId: store.id, available: true }, select: { id: true } }).then((r) => new Set(r.map((p) => p.id))),
  ]);

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 py-8">
      {back}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Olá, {customer.name.split(" ")[0]}!</h1>
          <p className="text-sm text-stone-500">{store.name} · {formatPhone(customer.phone)}</p>
        </div>
        <form action={customerLogout}>
          <input type="hidden" name="slug" value={slug} />
          <button className="btn-ghost px-3 py-1.5">Sair</button>
        </form>
      </div>

      {loyalty && (
        <div className="space-y-2">
          <LoyaltyCardPanel store={store} customer={customer} status={loyalty} />
          <p className="px-1 text-sm text-stone-600">
            {loyalty.rewardAvailable
              ? <>{booking ? "Pode usar o prêmio no próximo agendamento" : "Pode usar o prêmio na sacola do próximo pedido"} ou mostrar o cartão no caixa.</>
              : <>Cada {booking ? "atendimento" : "pedido concluído"}{store.loyaltyMinOrderCents > 0 ? ` a partir de ${formatBRL(store.loyaltyMinOrderCents)}` : ""} vale um selo. Comprando na loja, mostre o QR no caixa.</>}
          </p>
        </div>
      )}

      {booking ? (
        <section className="card space-y-3">
          <h2 className="font-semibold">Meus horários</h2>
          {orders.length === 0 && <p className="text-sm text-stone-500">Você ainda não agendou.</p>}
          <ul className="divide-y divide-stone-100">
            {orders.map((o) => (
              <li key={o.id} className="py-3">
                <Link href={`/loja/${slug}/agendamento/${o.id}`} className="block">
                  <p className="text-sm font-medium first-letter:uppercase">{o.scheduledFor ? formatAppointment(o.scheduledFor) : dateFmt.format(o.createdAt)} · {formatBRL(o.totalCents)}</p>
                  <p className="truncate text-sm text-stone-500">{o.items.map((i) => i.name).join(" + ")}{o.professionalName ? ` com ${o.professionalName.split(" ")[0]}` : ""}</p>
                  <p className="text-xs text-stone-500">{o.noShowAt ? "Não compareceu" : orderStatusLabelsFor(store.businessType)[o.status]}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <>
      <section className="card space-y-3">
        <h2 className="font-semibold">Meus pedidos</h2>
        {orders.length === 0 && <p className="text-sm text-stone-500">Você ainda não fez pedidos.</p>}
        <ul className="divide-y divide-stone-100">
          {orders.map((o) => (
            <li key={o.id} className="flex items-center gap-3 py-3">
              <Link href={`/loja/${slug}/pedido/${o.id}`} className="min-w-0 flex-1">
                <p className="text-sm font-medium">#{o.number} · {dateFmt.format(o.createdAt)} · {formatBRL(o.totalCents)}</p>
                <p className="truncate text-sm text-stone-500">{o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</p>
                <p className="text-xs text-stone-500">{orderStatusLabelsFor(store.businessType)[o.status]}</p>
              </Link>
              <ReorderButton
                slug={slug}
                items={o.items.filter((i) => i.productId && availableIds.has(i.productId)).map((i) => ({ productId: i.productId!, quantity: i.quantity }))}
              />
            </li>
          ))}
        </ul>
        </section>

        <section className="card space-y-3">
        <h2 className="font-semibold">Endereços salvos</h2>
        {addresses.length === 0 && <p className="text-sm text-stone-500">Os endereços das suas entregas aparecem aqui.</p>}
        <ul className="space-y-2">
          {addresses.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-3 text-sm">
              <span>{a.address}</span>
              <form action={deleteCustomerAddress}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="id" value={a.id} />
                <button className="text-red-600 hover:underline">Remover</button>
              </form>
            </li>
          ))}
        </ul>
        </section>

        </>
      )}

      <section className="card space-y-3">
        <h2 className="font-semibold">Meus dados</h2>
        <CustomerProfileForm slug={slug} name={customer.name} marketingOptIn={customer.marketingOptIn} />
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Acesso em outro aparelho</h2>
        <CustomerPinForm slug={slug} hasPin={!!customer.pinHash} />
      </section>
    </main>
  );
}
