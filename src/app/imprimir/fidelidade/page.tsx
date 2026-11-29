import type { Metadata } from "next";
import Link from "next/link";
import { requireStoreUser } from "@/lib/auth";
import { storeUrl } from "@/lib/store-url";
import { qrSvg } from "@/lib/qr";
import { describeReward, rewardFromStore } from "@/lib/discounts";
import { PrintButton } from "@/components/PrintButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cartaz do cartão fidelidade", robots: { index: false, follow: false } };

/** Cartaz para o balcão: dois por folha A4 (corta ao meio para ficar A5). Fica fora do layout do painel. */
export default async function PrintLoyaltyPage() {
  const { store } = await requireStoreUser();
  const url = await storeUrl(store.slug);
  const qr = await qrSvg(url, { margin: 0 });
  const color = store.themeColor ?? "#ea580c";
  const reward = describeReward(rewardFromStore(store));

  const poster = (key: number) => (
    <section key={key} className="flex h-[136mm] break-inside-avoid flex-col items-center justify-between rounded-[5mm] border-[0.6mm] border-dashed border-stone-300 p-[8mm] text-center">
      <div className="flex items-center gap-[3mm]">
        {store.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={store.logoUrl} alt="" className="h-[12mm] w-[12mm] rounded-[2mm] object-cover" />
        )}
        <p className="text-[6mm] font-bold leading-tight text-stone-900">{store.name}</p>
      </div>
      <div className="flex w-full items-center gap-[8mm]">
        <div className="h-[62mm] w-[62mm] flex-none [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
        <div className="text-left">
          <p className="rounded-full px-[4mm] py-[1.2mm] text-[5mm] font-extrabold text-white" style={{ backgroundColor: color }}>Cartão fidelidade</p>
          <p className="mt-[4mm] text-[7mm] font-extrabold leading-tight text-stone-900">
            Junte {store.loyaltyOrdersRequired} selos e ganhe {reward}
          </p>
          <p className="mt-[3mm] text-[3.8mm] leading-snug text-stone-600">
            Aponte a câmera do celular para o código, coloque seu nome e WhatsApp e pronto. A cada compra, mostre o cartão no caixa.
          </p>
        </div>
      </div>
      <p className="text-[2.8mm] text-stone-400">Sem app e sem papel · cartão fidelidade WebTenda</p>
    </section>
  );

  return (
    <main className="mx-auto max-w-[210mm] bg-white p-6 print:p-0">
      <style>{`@page { size: A4; margin: 10mm; } @media print { body { background: white; } }`}</style>
      <div className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <Link href="/painel/fidelidade" className="btn-ghost">‹ Voltar</Link>
        <p className="flex-1 text-sm text-stone-600">Dois cartazes por folha A4. Corte ao meio e coloque no balcão, no caixa ou na vitrine.</p>
        <PrintButton />
      </div>
      <div className="grid gap-[6mm]">{[0, 1].map(poster)}</div>
    </main>
  );
}
