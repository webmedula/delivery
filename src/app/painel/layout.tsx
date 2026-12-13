import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { isAdminEmail, requireStoreUser } from "@/lib/auth";
import { leaveSupport } from "@/app/admin/actions";
import { canTakeOrders, trialDaysLeft } from "@/lib/subscription";
import { logout } from "@/app/(auth)/actions";
import { modulesFor, termsFor } from "@/lib/niche";
import { TRIAL_URGENT_DAYS } from "@/lib/onboarding";

type NavItem = { href: string; label: string };

/** Menu do painel conforme os módulos ligados para a loja (src/lib/niche.ts). */
function navFor(store: Parameters<typeof modulesFor>[0] & { loyaltyEnabled: boolean }): NavItem[] {
  const modules = modulesFor(store);
  const terms = termsFor(store.businessType);
  // Só o cartão fidelidade: sem cardápio, pedidos nem pagamentos online.
  if (modules.loyaltyOnly)
    return [
      { href: "/painel/fidelidade", label: "Dar selo" },
      { href: "/painel/clientes", label: "Clientes" },
      { href: "/painel/promocoes", label: "Cartão e prêmio" },
      { href: "/painel/campanhas", label: "Promoções" },
      { href: "/painel/loja", label: "Minha loja" },
      { href: "/painel/assinatura", label: "Assinatura" },
    ];
  const rest = store.loyaltyEnabled
    ? [...baseRest.slice(0, 1), { href: "/painel/fidelidade", label: "Selos" }, ...baseRest.slice(1)]
    : baseRest;
  if (modules.booking)
    return [
      { href: "/painel/agenda", label: "Agenda" },
      { href: "/painel/profissionais", label: "Profissionais" },
      { href: "/painel/cardapio", label: terms.catalog },
      { href: "/painel/historico", label: "Histórico" },
      ...rest,
    ];
  return [
    { href: "/painel", label: "Pedidos" },
    ...(modules.preorder ? [{ href: "/painel/encomendas", label: "Agenda" }] : []),
    { href: "/painel/historico", label: "Histórico" },
    ...(modules.couriers ? [{ href: "/painel/entregadores", label: "Entregadores" }] : []),
    ...(modules.tables ? [{ href: "/painel/mesas", label: "Mesas" }] : []),
    { href: "/painel/cardapio", label: terms.catalog },
    ...(modules.stock ? [{ href: "/painel/estoque", label: "Estoque" }] : []),
    ...(modules.shipping ? [{ href: "/painel/envios", label: "Envios" }] : []),
    ...rest,
  ];
}

const baseRest: NavItem[] = [
  { href: "/painel/clientes", label: "Clientes" },
  { href: "/painel/promocoes", label: "Cupons" },
  { href: "/painel/campanhas", label: "Promoções" },
  { href: "/painel/loja", label: "Minha loja" },
  { href: "/painel/pagamentos", label: "Pagamentos" },
  { href: "/painel/assinatura", label: "Assinatura" },
];

export default async function PainelLayout({ children }: { children: React.ReactNode }) {
  const { store, user, support } = await requireStoreUser();
  const active = canTakeOrders(store);
  const days = trialDaysLeft(store);
  const nav = navFor(store);
  const terms = termsFor(store.businessType);

  return (
    <div className="min-h-screen">
      {support && (
        <form action={leaveSupport} className="bg-stone-900 px-4 py-2 text-center text-sm text-white">
          Modo suporte: você está vendo o painel de <strong>{store.name}</strong> como administrador.{" "}
          <button className="underline">Sair do modo suporte</button>
        </form>
      )}
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
          <span className="flex items-center gap-2 font-bold text-brand-700">{store.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={store.logoUrl} alt="" className="h-7 w-7 rounded-md object-cover" />
            ) : (
              <LogoMark className="h-7 w-7" />
            )}
            {store.name}</span>
          <nav className="flex flex-wrap gap-1 text-sm">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-md px-2.5 py-1.5 text-stone-700 hover:bg-stone-100">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {!support && isAdminEmail(user.email) && <Link href="/admin" className="btn-ghost">Administração</Link>}
            <a href={`/loja/${store.slug}`} target="_blank" className="btn-ghost">{store.businessType === "BOOKING" ? "Ver agenda online" : store.businessType === "LOYALTY" ? "Ver cartão do cliente" : `Ver ${terms.catalogLower}`}</a>
            <form action={logout}><button className="btn-ghost">Sair</button></form>
          </div>
        </div>
      </header>
      {store.isDemo && (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
          Loja de demonstração: os dados são fictícios e voltam ao original quando a administração recria as lojas demo.
        </div>
      )}
      {store.blockedAt ? (
        <div className="bg-red-600 px-4 py-2 text-center text-sm text-white">
          Sua loja foi bloqueada pela administração da WebTenda{store.blockedReason ? `: ${store.blockedReason}` : "."} Fale com o suporte.
        </div>
      ) : !active ? (
        <div className="bg-red-600 px-4 py-2 text-center text-sm text-white">
          {store.subscriptionStatus === "TRIALING" ? "Seu teste grátis acabou e o cardápio parou de receber pedidos." : "Sua loja está bloqueada para novos pedidos."}{" "}
          <Link href="/painel/assinatura" className="font-semibold underline">
            {store.subscriptionStatus === "TRIALING" ? "Escolha um plano para voltar a vender" : "Regularize a assinatura"}
          </Link>.
        </div>
      ) : store.whatsappCheckout && !store.whatsapp ? (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
          Cadastre o WhatsApp da loja em <Link href="/painel/loja" className="font-medium underline">Minha loja</Link> para seus clientes fecharem os pedidos por lá.
        </div>
      ) : days > 0 && !store.billingSubscriptionId ? (
        <div className={`px-4 py-2 text-center text-sm ${days <= TRIAL_URGENT_DAYS ? "bg-amber-100 text-amber-900" : "bg-brand-50 text-brand-700"}`}>
          {days === 1 ? "Último dia do seu teste grátis." : `Faltam ${days} dias do seu teste grátis.`}{" "}
          {days <= TRIAL_URGENT_DAYS ? "Para não parar de receber pedidos, " : ""}
          <Link href="/painel/assinatura" className="font-medium underline">
            {days <= TRIAL_URGENT_DAYS ? "escolha seu plano agora" : "Ver planos"}
          </Link>
          {days <= TRIAL_URGENT_DAYS ? ". Você só paga quando o teste acabar." : ""}
        </div>
      ) : null}
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
