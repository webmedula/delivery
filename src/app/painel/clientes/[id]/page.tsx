import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStoreUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatBRL } from "@/lib/money";
import { formatPhone, whatsappLink } from "@/lib/phone";
import { orderStatusLabelsFor } from "@/lib/order-status";
import { getLoyaltyStatus } from "@/lib/customers";
import { optOutCustomer } from "../../campanhas/actions";
import { LoginCodeButton } from "@/components/LoginCodeButton";
import { storeUrl } from "@/lib/store-url";

export const dynamic = "force-dynamic";
const dateFmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { store, storeId } = await requireStoreUser();
  const customer = await db.customer.findFirst({
    where: { id: (await params).id, storeId },
    include: { addresses: { orderBy: { lastUsedAt: "desc" } }, orders: { include: { items: true }, orderBy: { createdAt: "desc" }, take: 50 } },
  });
  if (!customer) notFound();
  const loyalty = await getLoyaltyStatus(store, customer.id);
  const valid = customer.orders.filter((o) => o.status !== "CANCELED");
  const total = valid.reduce((s, o) => s + o.totalCents, 0);
  const booking = store.businessType === "BOOKING";
  const noShows = customer.orders.filter((o) => o.noShowAt).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/painel/clientes" className="text-sm text-brand-700">← Clientes</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{customer.name}</h1>
          <p className="text-sm text-stone-500">
            {formatPhone(customer.phone)} · cliente desde {customer.createdAt.toLocaleDateString("pt-BR")}
            {customer.marketingOptIn ? " · aceita promoções" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {customer.marketingOptIn && (
            <form action={optOutCustomer}>
              <input type="hidden" name="customerId" value={customer.id} />
              <button className="text-sm text-red-600 hover:underline">Parar de enviar promoções</button>
            </form>
          )}
          <LoginCodeButton
            customerId={customer.id}
            phone={customer.phone}
            firstName={customer.name.split(" ")[0]}
            storeName={store.name}
            accountUrl={`${await storeUrl(store.slug)}/conta`}
          />
          {store.loyaltyEnabled && <Link href={`/painel/fidelidade/${customer.id}`} className="btn-ghost">Dar selo</Link>}
          <a href={whatsappLink(customer.phone, `Olá, ${customer.name.split(" ")[0]}! Aqui é da ${store.name}.`)} target="_blank" className="btn">Chamar no WhatsApp</a>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card">
          <p className="text-sm text-stone-500">{booking ? "Atendimentos" : "Pedidos"}</p>
          <p className="text-2xl font-bold">{valid.length}{booking && noShows > 0 && <span className="ml-2 text-sm font-semibold text-red-600">· faltou {noShows}x</span>}</p>
        </div>
        <div className="card"><p className="text-sm text-stone-500">Total gasto</p><p className="text-2xl font-bold">{formatBRL(total)}</p></div>
        <div className="card">
          <p className="text-sm text-stone-500">{loyalty ? "Fidelidade" : "Ticket médio"}</p>
          <p className="text-2xl font-bold">
            {loyalty ? (loyalty.rewardAvailable ? "★ Ganhou" : `${loyalty.stamps}/${loyalty.ordersRequired}`) : formatBRL(valid.length ? Math.round(total / valid.length) : 0)}
          </p>
        </div>
      </div>
      {customer.addresses.length > 0 && (
        <div className="card space-y-1 text-sm">
          <h2 className="mb-2 font-semibold">Endereços</h2>
          {customer.addresses.map((a) => <p key={a.id}>{a.address}</p>)}
        </div>
      )}
      <div className="card p-0">
        <h2 className="px-5 pt-4 font-semibold">{booking ? "Horários" : "Pedidos"}</h2>
        <ul className="divide-y divide-stone-100">
          {customer.orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 text-sm">
              <div>
                <p className="font-medium">#{o.number} · {dateFmt.format(o.scheduledFor ?? o.createdAt)} · {o.noShowAt ? "Não veio" : orderStatusLabelsFor(store.businessType)[o.status]}</p>
                <p className="text-stone-500">
                  {o.fulfillment === "APPOINTMENT" ? o.items.map((i) => i.name).join(" + ") + (o.professionalName ? ` · ${o.professionalName}` : "") : o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                </p>
                {o.discountCents > 0 && <p className="text-green-700">−{formatBRL(o.discountCents)} {o.loyaltyReward ? "(fidelidade)" : `(cupom ${o.couponCode})`}</p>}
              </div>
              <span className="font-semibold">{formatBRL(o.totalCents)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
