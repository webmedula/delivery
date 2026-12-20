import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { siteUrl } from "@/lib/store-url";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { sampleMessage } from "@/lib/sample";
import { AdminActionForm } from "@/components/AdminForms";
import { CopyLink } from "@/components/CopyLink";
import { createSample, deleteSample, enterAsSupport } from "../actions";

export const dynamic = "force-dynamic";

const dateFmt = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });

const EXAMPLE = `Lanches
X-Burger - pão brioche, carne 150g e queijo - R$ 25,90
X-Bacon ........ 29,90
Bebidas
Coca lata | 6,00`;

export default async function SamplesPage() {
  const admin = await requireAdmin();
  const base = await siteUrl();
  const samples = await db.store.findMany({
    where: { OR: [{ sampleToken: { not: null } }, { sampleClaimedAt: { not: null } }] },
    include: { plan: true, users: { where: { role: "OWNER" }, take: 1 }, _count: { select: { products: true, orders: true } } },
    orderBy: { createdAt: "desc" },
  });
  const open = samples.filter((s) => s.sampleToken);
  const claimed = samples.filter((s) => !s.sampleToken);
  const paying = claimed.filter((s) => s.subscriptionStatus === "ACTIVE").length;
  const sender = admin.name.split(" ")[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Amostras prontas</h1>
        <p className="text-sm text-stone-500">
          Monte o cardápio de um lojista que ainda não é cliente e mande pelo WhatsApp. Ele vê a loja dele funcionando, faz um pedido de teste
          e ativa pelo link: a loja fica dele, com o teste grátis começando na ativação. Amostra não aparece no Google nem nos números da visão geral.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card"><p className="text-sm text-stone-500">Amostras enviadas</p><p className="text-2xl font-bold">{open.length}</p></div>
        <div className="card"><p className="text-sm text-stone-500">Ativadas pelo lojista</p><p className="text-2xl font-bold">{claimed.length}</p></div>
        <div className="card"><p className="text-sm text-stone-500">Viraram assinatura</p><p className="text-2xl font-bold">{paying}</p></div>
      </div>

      <section className="card space-y-3">
        <h2 className="font-semibold">Nova amostra</h2>
        <p className="text-sm text-stone-500">
          Copie o cardápio do Instagram, do iFood ou de uma foto (pode pedir ao Claude para transcrever a foto). Uma linha por produto com o preço no fim;
          linha sem preço vira categoria. Depois dá para pôr fotos e logo pelo botão “Ajustar no painel”.
        </p>
        <AdminActionForm action={createSample} hidden={{}}>
          <div className="grid w-full gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="s-name">Nome da loja</label><input id="s-name" name="name" required className="input" placeholder="Brasa Burger" /></div>
            <div><label className="label" htmlFor="s-wa">WhatsApp da loja</label><input id="s-wa" name="whatsapp" required className="input" placeholder="(62) 98888-7777" inputMode="tel" /></div>
            <div>
              <label className="label" htmlFor="s-type">Tipo</label>
              <select id="s-type" name="businessType" className="input" defaultValue="FOOD">
                <option value="FOOD">Delivery / lanchonete / restaurante</option>
                <option value="PREORDER">Encomendas (bolos, doces, marmitas)</option>
                <option value="RETAIL">Loja (roupas, acessórios)</option>
              </select>
            </div>
            <div><label className="label" htmlFor="s-color">Cor da loja (opcional)</label><input id="s-color" name="themeColor" type="color" defaultValue="#ea580c" className="input h-10 p-1" /></div>
            <div><label className="label" htmlFor="s-desc">Frase da loja (opcional)</label><input id="s-desc" name="description" className="input" placeholder="Hambúrguer artesanal no Setor Bueno" /></div>
            <div><label className="label" htmlFor="s-addr">Endereço ou bairro (opcional)</label><input id="s-addr" name="address" className="input" /></div>
            <div><label className="label" htmlFor="s-logo">Link do logo (opcional)</label><input id="s-logo" name="logoUrl" type="url" className="input" placeholder="https://..." /></div>
            <div><label className="label" htmlFor="s-contact">Anotação para você (opcional)</label><input id="s-contact" name="contact" className="input" placeholder="Instagram @brasaburger, falar com a Ana" /></div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="s-menu">Cardápio</label>
              <textarea id="s-menu" name="menu" required rows={10} className="input font-mono text-sm" placeholder={EXAMPLE} />
            </div>
          </div>
          <button className="btn">Montar amostra</button>
        </AdminActionForm>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Amostras aguardando o lojista</h2>
        {open.length === 0 && <p className="card text-sm text-stone-500">Nenhuma amostra ainda. Monte a primeira acima.</p>}
        {open.map((s) => {
          const storeLink = `${base}/loja/${s.slug}`;
          const claimLink = `${base}/ativar/${s.sampleToken}`;
          const phone = s.whatsapp ? normalizePhone(s.whatsapp) : "";
          const message = sampleMessage({ storeName: s.name, storeLink, claimLink, sender });
          return (
            <div key={s.id} className="card space-y-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="font-semibold">{s.name}</p>
                <p className="text-sm text-stone-500">
                  montada em {dateFmt.format(s.createdAt)} · {s._count.products} produtos · {phone ? formatPhone(phone) : "sem WhatsApp"}
                </p>
                {s._count.orders > 0 && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                    {s._count.orders} pedido(s) de teste: o lojista testou, chame agora
                  </span>
                )}
              </div>
              {s.sampleContact && <p className="text-sm text-stone-600">{s.sampleContact}</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                <CopyLink url={storeLink} label="Cardápio de amostra" />
                <CopyLink url={claimLink} label="Link para o lojista ativar" />
              </div>
              <div className="flex flex-wrap items-start gap-2">
                {phone && (
                  <a href={`https://wa.me/55${phone}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className="btn">
                    Mandar no WhatsApp com mensagem pronta
                  </a>
                )}
                <a href={storeLink} target="_blank" rel="noreferrer" className="btn-ghost">Ver cardápio</a>
                <form action={enterAsSupport}>
                  <input type="hidden" name="storeId" value={s.id} />
                  <button className="btn-ghost">Ajustar no painel (fotos, logo, preços)</button>
                </form>
                <AdminActionForm action={deleteSample} hidden={{ storeId: s.id }} confirmText={`Apagar a amostra ${s.name}?`}>
                  <button className="btn-ghost text-red-700">Apagar</button>
                </AdminActionForm>
              </div>
            </div>
          );
        })}
      </section>

      {claimed.length > 0 && (
        <section className="card overflow-x-auto p-0">
          <h2 className="px-4 pt-4 font-semibold">Ativadas pelo lojista</h2>
          <table className="mt-2 w-full min-w-[560px] text-left text-sm">
            <tbody className="divide-y divide-stone-100">
              {claimed.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3"><Link href={`/admin/lojas/${s.id}`} className="font-medium text-brand-700 hover:underline">{s.name}</Link></td>
                  <td className="px-4 py-3 text-stone-600">{s.users[0]?.email ?? "—"}</td>
                  <td className="px-4 py-3 text-stone-600">ativada em {s.sampleClaimedAt ? dateFmt.format(s.sampleClaimedAt) : "—"}</td>
                  <td className="px-4 py-3">{s.subscriptionStatus === "ACTIVE" ? "Pagando" : "Em teste"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
