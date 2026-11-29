import Link from "next/link";
import { requireStoreUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLoyaltyStamps } from "@/lib/customers";
import { describeReward, rewardFromStore } from "@/lib/discounts";
import { formatPhone, normalizePhone, whatsappLink } from "@/lib/phone";
import { noticeMessage, stampsText } from "@/lib/loyalty-card";
import { noticesFor } from "@/lib/loyalty-data";
import { storeUrl } from "@/lib/store-url";
import { qrSvg } from "@/lib/qr";
import { NoticeLink, RegisterAtCounterForm } from "@/components/LoyaltyCounter";

export const dynamic = "force-dynamic";

const NOTICE_TITLE = { birthday: "Aniversário", nearReward: "Falta 1 selo", rewardReady: "Prêmio esperando" } as const;

export default async function LoyaltyCounterPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { store } = await requireStoreUser();
  const q = (await searchParams).q?.trim() ?? "";

  if (!store.loyaltyEnabled)
    return (
      <div className="mx-auto max-w-xl card space-y-2">
        <h1 className="text-lg font-semibold">Selos no balcão</h1>
        <p className="text-sm text-stone-600">
          Ligue o programa de fidelidade em <Link href="/painel/promocoes" className="font-medium text-brand-700 underline">Cupons</Link> para dar selos também nas compras feitas na loja.
        </p>
      </div>
    );

  const digits = normalizePhone(q);
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [found, totals, notices, cardUrl] = await Promise.all([
    q
      ? db.customer.findMany({
          where: {
            storeId: store.id,
            OR: [{ name: { contains: q, mode: "insensitive" } }, ...(digits.length >= 4 ? [{ phone: { contains: digits } }] : [])],
          },
          orderBy: { updatedAt: "desc" },
          take: 20,
        })
      : Promise.resolve([]),
    Promise.all([
      db.customer.count({ where: { storeId: store.id } }),
      db.loyaltyStamp.aggregate({ where: { storeId: store.id, kind: "STAMP", createdAt: { gte: since } }, _sum: { count: true } }),
      db.loyaltyStamp.count({ where: { storeId: store.id, kind: "REWARD", createdAt: { gte: since } } }),
    ]),
    noticesFor(store),
    storeUrl(store.slug),
  ]);
  const stamps = await getLoyaltyStamps(store, found.map((c) => c.id));
  const reward = describeReward(rewardFromStore(store));
  const qr = await qrSvg(cardUrl, { margin: 0 });
  const [customers, stamps30, rewards30] = totals;
  const loyaltyOnly = store.businessType === "LOYALTY";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{loyaltyOnly ? "Dar selo" : "Selos no balcão"}</h1>
          <p className="text-sm text-stone-600">A cada {store.loyaltyOrdersRequired} selos, o cliente ganha {reward}.</p>
        </div>
        <div className="flex gap-4 text-sm text-stone-600">
          <span><strong className="text-lg text-stone-900">{customers}</strong> clientes</span>
          <span><strong className="text-lg text-stone-900">{stamps30._sum.count ?? 0}</strong> selos em 30 dias</span>
          <span><strong className="text-lg text-stone-900">{rewards30}</strong> prêmios em 30 dias</span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="card space-y-3">
            <h2 className="font-semibold">Dar selo</h2>
            <p className="rounded-lg bg-brand-50 p-3 text-sm text-brand-800">
              <strong>Jeito mais rápido:</strong> peça para o cliente abrir o cartão no celular e leia o QR dele com a câmera do celular da loja (entrado no painel). O cartão do cliente abre aqui, com o botão de dar selo.
            </p>
            <form className="flex gap-2">
              <input name="q" defaultValue={q} placeholder="Ou busque pelo telefone ou nome" className="input" inputMode="search" autoFocus={!q} />
              <button className="btn">Buscar</button>
            </form>
            {q && found.length === 0 && (
              <p className="text-sm text-stone-600">Nenhum cliente encontrado. {digits.length >= 10 ? "Cadastre abaixo." : ""}</p>
            )}
            {found.length > 0 && (
              <ul className="divide-y divide-stone-100">
                {found.map((c) => {
                  const l = stamps.get(c.id);
                  return (
                    <li key={c.id}>
                      <Link href={`/painel/fidelidade/${c.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-stone-50">
                        <span>
                          <strong className="block">{c.name}</strong>
                          <span className="text-sm text-stone-500">{formatPhone(c.phone)}</span>
                        </span>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${l?.rewardAvailable ? "bg-green-100 text-green-800" : "bg-stone-100 text-stone-700"}`}>
                          {l ? stampsText(l) : `0 de ${store.loyaltyOrdersRequired}`}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <RegisterAtCounterForm key={q} initialPhone={digits.length >= 10 && found.length === 0 ? q : ""} />
        </div>

        <div className="space-y-6">
          <section className="card space-y-3">
            <h2 className="font-semibold">Avisos para mandar</h2>
            {notices.length === 0 ? (
              <p className="text-sm text-stone-500">Nada por enquanto. Aqui aparecem os aniversariantes da semana, quem está a 1 selo do prêmio e quem já completou o cartão (só clientes que aceitaram receber mensagens).</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {notices.map((n) => (
                  <li key={`${n.kind}-${n.customer.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0">
                      <Link href={`/painel/fidelidade/${n.customer.id}`} className="font-medium hover:underline">{n.customer.name}</Link>
                      <span className="block text-xs text-stone-500">
                        {NOTICE_TITLE[n.kind]}
                        {n.kind === "birthday" ? (n.inDays === 0 ? " · hoje 🎂" : n.inDays === 1 ? " · amanhã" : ` · em ${n.inDays} dias`) : ""}
                      </span>
                    </span>
                    <NoticeLink
                      href={whatsappLink(n.customer.phone, noticeMessage(n, { name: store.name, reward, cardUrl }))}
                      customerId={n.customer.id}
                      kind={n.kind}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card space-y-3 text-center">
            <h2 className="text-left font-semibold">QR do balcão</h2>
            <p className="text-left text-sm text-stone-600">O cliente aponta a câmera, coloca nome e WhatsApp e já tem o cartão no celular.</p>
            <div className="mx-auto h-40 w-40 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
            <p className="break-all text-xs text-stone-500">{cardUrl}</p>
            <div className="flex justify-center gap-2">
              <Link href="/imprimir/fidelidade" target="_blank" className="btn">Imprimir cartaz</Link>
              <a href={cardUrl} target="_blank" className="btn-ghost">Ver como o cliente vê</a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
