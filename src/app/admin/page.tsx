import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { formatBRL } from "@/lib/money";
import { summarizeStores } from "@/lib/admin-stats";
import { situationLabel, storeSituation, type StoreSituation } from "@/lib/subscription";
import { SituationBadge } from "@/components/SituationBadge";
import { AdminActionForm } from "@/components/AdminForms";
import { deleteDemoStores, resetDemoStores } from "./actions";
import { DEFAULT_DEMO_PASSWORD } from "../../../prisma/demo";
import { asaasConfigured, asaasSandbox } from "@/lib/asaas";
import { funnelStage, funnelStageLabel, nudgeMessage, type FunnelStage } from "@/lib/onboarding";
import { trialDaysLeft } from "@/lib/subscription";
import { whatsappLink } from "@/lib/phone";

const STAGES: FunnelStage[] = ["SIGNED_UP", "HAS_PRODUCTS", "HAS_ORDERS", "SUBSCRIBED"];
const DAY = 24 * 60 * 60 * 1000;

/** Como está a cobrança das assinaturas neste servidor (para saber se dá para receber de verdade). */
function billingMode() {
  if (!asaasConfigured()) return { tone: "bg-red-50 text-red-800", text: "Cobrança desligada: falta ASAAS_API_KEY. Ninguém consegue assinar." };
  const webhook = !!process.env.ASAAS_WEBHOOK_TOKEN;
  if (asaasSandbox())
    return { tone: "bg-amber-50 text-amber-900", text: "Cobrança em MODO TESTE (sandbox do Asaas): as faturas não são reais e ninguém paga de verdade. Para cobrar, troque ASAAS_API_KEY pela chave de produção e ASAAS_BASE_URL=https://api.asaas.com/v3." + (webhook ? "" : " Falta também ASAAS_WEBHOOK_TOKEN.") };
  if (!webhook) return { tone: "bg-amber-50 text-amber-900", text: "Cobrança em produção, mas falta ASAAS_WEBHOOK_TOKEN: o pagamento não libera a loja sozinho." };
  return { tone: "bg-green-50 text-green-800", text: "Cobrança em produção (Asaas) com aviso de pagamento ligado." };
}

export const dynamic = "force-dynamic";

const dateFmt = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
const ORDER: StoreSituation[] = ["ACTIVE", "TRIAL", "PAST_DUE", "TRIAL_EXPIRED", "CANCELED", "BLOCKED"];

export default async function AdminHome() {
  await requireAdmin();
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [stores, newStores, weekOrders, recent] = await Promise.all([
    // Lojas demo ficam fora dos números (ver prisma/demo.ts).
    db.store.findMany({ where: { isDemo: false, sampleToken: null }, include: { plan: true } }),
    db.store.count({ where: { createdAt: { gte: weekAgo }, isDemo: false, sampleToken: null } }),
    db.order.aggregate({
      where: { createdAt: { gte: weekAgo }, status: { not: "CANCELED" }, store: { isDemo: false, sampleToken: null } },
      _count: true,
      _sum: { totalCents: true },
    }),
    db.store.findMany({ where: { isDemo: false, sampleToken: null }, orderBy: { createdAt: "desc" }, take: 8, include: { plan: true } }),
  ]);
  const demos = await db.store.findMany({ where: { isDemo: true }, include: { users: { take: 1 } }, orderBy: { name: "asc" } });
  const summary = summarizeStores(stores);

  // Funil do teste grátis: até onde cada loja chegou, e quem está no teste (ou venceu há pouco) para chamar no WhatsApp.
  const funnelStores = await db.store.findMany({
    where: { isDemo: false, sampleToken: null },
    include: { users: { where: { role: "OWNER" }, take: 1 }, _count: { select: { products: true, orders: true } } },
    orderBy: { trialEndsAt: "asc" },
  });
  const now = new Date();
  const funnel = funnelStores.map((s) => {
    const stage = funnelStage({ ...s, products: s._count.products, orders: s._count.orders });
    return { store: s, stage, daysLeft: trialDaysLeft(s, now) };
  });
  const reached = (stage: FunnelStage) => funnel.filter((f) => STAGES.indexOf(f.stage) >= STAGES.indexOf(stage)).length;
  const toNudge = funnel.filter(
    (f) => f.stage !== "SUBSCRIBED" && !f.store.blockedAt && f.store.subscriptionStatus === "TRIALING" && f.store.trialEndsAt && f.store.trialEndsAt.getTime() > now.getTime() - 14 * DAY,
  );
  const billing = billingMode();

  const cards = [
    { label: "Lojas cadastradas", value: String(summary.total) },
    { label: "Receita mensal prevista", value: formatBRL(summary.mrrCents), hint: "soma dos planos das lojas ativas" },
    { label: "Novas lojas (7 dias)", value: String(newStores) },
    { label: "Pedidos (7 dias)", value: String(weekOrders._count), hint: `${formatBRL(weekOrders._sum.totalCents ?? 0)} vendidos pelas lojas` },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Visão geral</h1>
      <p className={`rounded-lg px-3 py-2 text-sm ${billing.tone}`}>{billing.text}</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card">
            <p className="text-sm text-stone-500">{c.label}</p>
            <p className="text-2xl font-bold">{c.value}</p>
            {c.hint && <p className="mt-1 text-xs text-stone-500">{c.hint}</p>}
          </div>
        ))}
      </div>

      <section className="card">
        <h2 className="mb-3 font-semibold">Lojas por situação</h2>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {ORDER.map((s) => (
            <Link key={s} href={`/admin/lojas?situacao=${s}`} className="rounded-lg border border-stone-200 p-3 hover:bg-stone-50">
              <p className="text-2xl font-bold">{summary.bySituation[s]}</p>
              <p className="text-sm text-stone-600">{situationLabel[s]}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="card space-y-4">
        <div>
          <h2 className="font-semibold">Funil do teste grátis</h2>
          <p className="text-sm text-stone-500">Até onde as lojas chegaram desde o cadastro. Quem trava no começo raramente assina sozinho: chame no WhatsApp.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          {STAGES.map((st) => {
            const n = reached(st);
            return (
              <div key={st} className="rounded-lg border border-stone-200 p-3">
                <p className="text-2xl font-bold">{n}</p>
                <p className="text-sm text-stone-600">{st === "SIGNED_UP" ? "Cadastros" : funnelStageLabel[st]}</p>
                {st !== "SIGNED_UP" && funnel.length > 0 && <p className="text-xs text-stone-500">{Math.round((n / funnel.length) * 100)}% dos cadastros</p>}
              </div>
            );
          })}
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold">Em teste ou vencido há pouco ({toNudge.length})</h3>
          {toNudge.length === 0 && <p className="text-sm text-stone-500">Ninguém no teste agora.</p>}
          <ul className="divide-y divide-stone-100 text-sm">
            {toNudge.map(({ store: s, stage, daysLeft }) => {
              const owner = s.users[0];
              const phone = s.whatsapp?.replace(/^55/, "");
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <Link href={`/admin/lojas/${s.id}`} className="min-w-40 flex-1 font-medium text-brand-700 hover:underline">{s.name}</Link>
                  <span className="text-stone-600">{funnelStageLabel[stage]} · {s._count.products} itens · {s._count.orders} pedidos</span>
                  <span className={daysLeft === 0 ? "font-medium text-red-700" : daysLeft <= 5 ? "font-medium text-amber-700" : "text-stone-500"}>
                    {daysLeft === 0 ? "teste vencido" : `${daysLeft} dia(s) de teste`}
                  </span>
                  {phone ? (
                    <a
                      href={whatsappLink(phone, nudgeMessage({ ownerName: owner?.name ?? "", storeName: s.name, stage, daysLeft }))}
                      target="_blank"
                      rel="noopener"
                      className="btn-ghost"
                    >
                      Chamar no WhatsApp
                    </a>
                  ) : (
                    <span className="text-stone-400">{owner?.email ?? "sem WhatsApp"}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">Lojas demo</h2>
          <p className="text-sm text-stone-500">
            Para apresentar o sistema. Não têm cobrança nem pagamento online e não entram nos números acima. São recriadas sozinhas todo dia às {process.env.DEMO_RESET_HOUR ?? 4}h (horário de Brasília), desfazendo o que visitantes mexerem.
            Senha do painel: a da variável DEMO_PASSWORD ({DEFAULT_DEMO_PASSWORD} se não estiver definida).
          </p>
        </div>
        {demos.length > 0 && (
          <ul className="divide-y divide-stone-100 text-sm">
            {demos.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <a href={`/loja/${s.slug}`} target="_blank" className="flex-1 font-medium text-brand-700 hover:underline">{s.name}</a>
                <span className="text-stone-500">{s.users[0]?.email}</span>
                <Link href={`/admin/lojas/${s.id}`} className="text-stone-600 hover:underline">detalhes</Link>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-3">
          <AdminActionForm action={resetDemoStores} hidden={{}} confirmText="Apagar e recriar as lojas demo? Pedidos e alterações feitos nelas serão perdidos.">
            <button className="btn">{demos.length ? "Recriar lojas demo" : "Criar lojas demo"}</button>
          </AdminActionForm>
          {demos.length > 0 && (
            <AdminActionForm action={deleteDemoStores} hidden={{}} confirmText="Apagar todas as lojas demo?">
              <button className="btn-ghost text-red-700">Apagar lojas demo</button>
            </AdminActionForm>
          )}
        </div>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Cadastros mais recentes</h2>
        {recent.length === 0 && <p className="text-sm text-stone-500">Nenhuma loja cadastrada ainda.</p>}
        <ul className="divide-y divide-stone-100 text-sm">
          {recent.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2">
              <span className="w-12 text-stone-500">{dateFmt.format(s.createdAt)}</span>
              <Link href={`/admin/lojas/${s.id}`} className="flex-1 font-medium text-brand-700 hover:underline">{s.name}</Link>
              <span className="text-stone-500">{s.plan.name}</span>
              <SituationBadge situation={storeSituation(s)} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
