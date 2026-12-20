import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionCustomer } from "@/lib/customers";
import { absoluteImageUrl } from "@/lib/image-url";
import { siteUrl } from "@/lib/store-url";
import { getStore, renderStore } from "@/lib/storefront-page";
import { termsFor } from "@/lib/niche";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const store = await getStore((await params).slug);
  if (!store) return { title: "Loja não encontrada" };
  const title = `${store.name} · ${termsFor(store.businessType).catalog}`;
  const base = await siteUrl();
  const image = absoluteImageUrl(store.products.find((p) => p.imageUrl)?.imageUrl, base);
  return {
    title,
    description: store.description ?? undefined,
    openGraph: { title, description: store.description ?? undefined, images: image ? [image] : undefined },
    alternates: { canonical: `${base}/loja/${store.slug}` },
    // Lojas demo e amostras prontas (ainda sem dono) ficam fora do Google.
    robots: store.isDemo || store.sampleToken ? { index: false, follow: false } : undefined,
  };
}

export default async function StorePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ abrir?: string }> }) {
  const [{ slug }, { abrir }] = await Promise.all([params, searchParams]);
  // App do cartão salvo na tela de início do iPhone: entra sozinho no cartão do cliente (ver /abrir).
  if (abrir) {
    const store = await getStore(slug);
    if (store && !(await getSessionCustomer(store.id))) redirect(`/loja/${slug}/abrir?t=${encodeURIComponent(abrir)}`);
  }
  return renderStore(slug);
}
