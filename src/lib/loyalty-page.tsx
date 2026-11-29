import "server-only";
import type { Customer, Store } from "@prisma/client";
import { getLoyaltyStatus, getSessionCustomer } from "@/lib/customers";
import { describeReward, rewardFromStore, type LoyaltyStatus } from "@/lib/discounts";
import { formatPhone } from "@/lib/phone";
import { qrSvg } from "@/lib/qr";
import { cardScanUrl, walletEnabled } from "@/lib/google-wallet";
import { storeColor } from "@/lib/app-icon";
import { customerLogout } from "@/app/loja/[slug]/actions";
import { AutoRefresh } from "@/components/AutoRefresh";
import { InstallInvite } from "@/components/InstallApp";
import { LoyaltyJoin } from "@/components/LoyaltyJoin";
import { CustomerPinForm } from "@/components/CustomerAccount";

/** Botão oficial "Adicionar à Carteira do Google" (texto em português, cores do Google). */
function GoogleWalletButton({ slug }: { slug: string }) {
  return (
    <a
      href={`/loja/${slug}/carteira`}
      className="flex w-full items-center justify-center gap-2.5 rounded-full bg-[#1f1f1f] px-5 py-3 text-[15px] font-medium text-white hover:bg-black"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
        <path fill="#4285F4" d="M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5V9H3z" />
        <path fill="#34A853" d="M3 9h18v3H3z" />
        <path fill="#FBBC04" d="M3 12h18v3H3z" />
        <path fill="#EA4335" d="M3 15h18v1.5A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z" />
      </svg>
      Adicionar à Carteira do Google
    </a>
  );
}

/**
 * Cartão do cliente: selos, prêmio, QR para a loja ler no caixa e o botão da Carteira do Google.
 * Usado na página do cartão (loja só de fidelidade) e em "Minha conta" das outras lojas.
 */
export async function LoyaltyCardPanel({ store, customer, status }: { store: Store; customer: Customer; status: LoyaltyStatus }) {
  const reward = describeReward(rewardFromStore(store));
  const qr = await qrSvg(cardScanUrl(customer.id), { margin: 0 });
  const color = storeColor(store.themeColor);
  const missing = status.ordersRequired - status.stamps;
  return (
    <section className="overflow-hidden rounded-3xl bg-white shadow-lg shadow-stone-900/10 ring-1 ring-stone-200">
      <div className="space-y-4 px-5 py-5 text-white" style={{ backgroundColor: color }}>
        <div className="flex items-center gap-3">
          {store.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={store.logoUrl} alt="" className="h-11 w-11 rounded-xl bg-white object-cover" />
          )}
          <div className="min-w-0">
            <p className="truncate text-lg font-bold leading-tight">{store.name}</p>
            <p className="text-sm text-white/85">Cartão fidelidade · {customer.name.split(" ")[0]}</p>
          </div>
        </div>
        <div className="grid grid-cols-5 gap-2" aria-label={`${status.stamps} de ${status.ordersRequired} selos`}>
          {Array.from({ length: status.ordersRequired }, (_, i) => (
            <span
              key={i}
              className={`flex aspect-square items-center justify-center rounded-full text-xl ${i < status.stamps ? "bg-white shadow-sm" : "border-2 border-dashed border-white/50 text-white/50"}`}
              style={i < status.stamps ? { color } : undefined}
            >
              {i === status.ordersRequired - 1 && i >= status.stamps ? "🎁" : "★"}
            </span>
          ))}
        </div>
        <p className="text-center text-[15px] font-medium">
          {status.rewardAvailable ? <>Você ganhou <strong>{reward}</strong>! Mostre este cartão no caixa. 🎉</>
            : missing === 1 ? <>Falta só <strong>1 selo</strong> para ganhar {reward}!</>
            : <>{status.stamps} de {status.ordersRequired} selos · faltam {missing} para ganhar {reward}</>}
        </p>
      </div>
      <div className="space-y-3 px-5 py-5 text-center">
        <p className="text-sm font-medium text-stone-700">Mostre no caixa a cada compra</p>
        <div className="mx-auto h-44 w-44 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="text-xs text-stone-500">{formatPhone(customer.phone)} · a loja também acha seu cartão pelo telefone</p>
        {walletEnabled() && (
          <div className="pt-1">
            <GoogleWalletButton slug={store.slug} />
            {customer.googleWalletAt && <p className="mt-1.5 text-xs text-stone-500">Já salvou? O cartão na carteira atualiza sozinho a cada selo.</p>}
          </div>
        )}
      </div>
    </section>
  );
}

/** Página pública da loja que só tem cartão fidelidade: cadastro rápido ou o cartão do cliente. */
export async function renderLoyaltyCard(store: Store) {
  const customer = await getSessionCustomer(store.id);
  const status = customer ? await getLoyaltyStatus(store, customer.id) : null;
  const reward = describeReward(rewardFromStore(store));
  const color = storeColor(store.themeColor);

  return (
    <main className="min-h-screen bg-stone-100 pb-10">
      {store.isDemo && (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">Loja de demonstração da WebTenda: crie um cartão com qualquer nome para testar.</div>
      )}
      <div className="mx-auto max-w-md space-y-4 px-4 pt-6">
        {customer && status ? (
          <>
            <AutoRefresh seconds={15} />
            <LoyaltyCardPanel store={store} customer={customer} status={status} />
            <InstallInvite slug={store.slug} name={store.name} logoUrl={store.logoUrl} compact />
            <details className="card text-sm">
              <summary className="cursor-pointer font-medium">Abrir o cartão em outro celular</summary>
              <div className="mt-3"><CustomerPinForm slug={store.slug} hasPin={!!customer.pinHash} /></div>
            </details>
            <form action={customerLogout} className="text-center">
              <input type="hidden" name="slug" value={store.slug} />
              <button className="text-sm text-stone-500 underline">Sair deste cartão</button>
            </form>
          </>
        ) : (
          <>
            <header className="space-y-3 rounded-3xl px-5 py-6 text-center text-white shadow-lg" style={{ backgroundColor: color }}>
              {store.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={store.logoUrl} alt="" className="mx-auto h-16 w-16 rounded-2xl bg-white object-cover" />
              )}
              <h1 className="text-2xl font-bold">{store.name}</h1>
              <p className="text-lg">Junte <strong>{store.loyaltyOrdersRequired} selos</strong> e ganhe <strong>{reward}</strong></p>
              <p className="text-sm text-white/85">Um selo a cada compra. É só mostrar o cartão no caixa.</p>
            </header>
            {store.loyaltyEnabled ? <LoyaltyJoin slug={store.slug} storeWhatsapp={store.whatsapp} /> : (
              <p className="card text-center text-sm text-stone-600">O cartão fidelidade desta loja está pausado.</p>
            )}
            {store.address && <p className="text-center text-xs text-stone-500">{store.address}</p>}
          </>
        )}
        <p className="pt-2 text-center text-xs text-stone-400">
          Cartão fidelidade por <a href="https://webtenda.com.br" className="underline">WebTenda</a>
        </p>
      </div>
    </main>
  );
}
