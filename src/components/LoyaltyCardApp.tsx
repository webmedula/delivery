"use client";

import { useEffect, useState } from "react";
import { IosInstallSteps, isIOS, isInAppBrowser, isStandalone } from "./InstallApp";

// Como o cliente guarda o cartão fidelidade no celular:
// - Android e computador: botão "Adicionar à Carteira do Google" (quando a loja tem a carteira ligada);
//   sem a carteira, o Android instala o cartão como app.
// - iPhone: a Carteira do Google não existe lá e a Apple Wallet exige conta paga de desenvolvedor,
//   então o cartão vira um app na tela de início (passo a passo do Safari), já logado no cliente.

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const CARD_CACHE = "webtenda-cartao";

export function CardSaveButtons({
  slug,
  name,
  logoUrl,
  wallet,
  walletSaved,
  openToken,
}: {
  slug: string;
  name: string;
  logoUrl: string | null;
  wallet: boolean;
  walletSaved: boolean;
  openToken: string;
}) {
  const [device, setDevice] = useState<"loading" | "app" | "ios" | "ios-inapp" | "other">("loading");
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);
  const [steps, setSteps] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (isStandalone()) return setDevice("app");
    if (isIOS()) return setDevice(isInAppBrowser() ? "ios-inapp" : "ios");
    setDevice("other");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as InstallEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // No iPhone, o app da tela de início não enxerga o login do Safari. Antes de o cliente
  // adicionar, o endereço do app passa a levar o link que abre o cartão já logado.
  function openSteps() {
    const open = `/loja/${slug}?abrir=${openToken}`;
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (manifest) manifest.href = `/loja/${slug}/app/manifest?t=${openToken}`;
    history.replaceState(history.state, "", open);
    setSteps(true);
  }

  function closeSteps() {
    setSteps(false);
  }

  async function installAndroid() {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === "accepted") setInstalled(true);
  }

  if (device === "loading") return <div className="h-12" aria-hidden />;
  if (device === "app") return <p className="text-xs text-stone-500">Seu cartão está salvo neste celular e abre mesmo com internet fraca.</p>;

  if (device === "ios" || device === "ios-inapp") {
    return (
      <div className="space-y-1.5">
        {device === "ios" ? (
          <button onClick={openSteps} className="flex w-full items-center justify-center gap-2.5 rounded-full bg-[#1f1f1f] px-5 py-3 text-[15px] font-medium text-white hover:bg-black">
            <IconHome />
            Salvar o cartão na tela de início
          </button>
        ) : (
          <p className="rounded-xl bg-stone-100 px-3 py-2.5 text-sm text-stone-700">
            Para salvar o cartão no iPhone, abra esta página no <strong>Safari</strong> (toque em ••• e em &quot;Abrir no navegador&quot;).
          </p>
        )}
        <p className="text-xs text-stone-500">Fica junto com os seus apps e abre direto no cartão, sem senha.</p>
        {steps && <IosInstallSteps name={name} logoUrl={logoUrl} onClose={closeSteps} what="o cartão da" />}
      </div>
    );
  }

  if (installed) return <p className="text-sm text-emerald-700">Pronto! O cartão está na tela inicial do seu celular.</p>;

  return (
    <div className="space-y-2">
      {wallet && (
        <>
          <GoogleWalletButton slug={slug} />
          {walletSaved && <p className="text-xs text-stone-500">Já salvou? O cartão na carteira atualiza sozinho a cada selo.</p>}
        </>
      )}
      {deferred && (wallet ? (
        <button onClick={installAndroid} className="text-sm font-medium text-stone-600 underline">Ou instale o cartão como app</button>
      ) : (
        <button onClick={installAndroid} className="flex w-full items-center justify-center gap-2.5 rounded-full bg-[#1f1f1f] px-5 py-3 text-[15px] font-medium text-white hover:bg-black">
          <IconHome />
          Instalar o cartão no celular
        </button>
      ))}
    </div>
  );
}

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

function IconHome() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8.5v7M8.5 12h7" />
    </svg>
  );
}

/**
 * Guarda uma cópia do cartão no celular para abrir mesmo com internet ruim (o service worker usa).
 * Com `save` falso (cliente saiu do cartão), apaga a cópia.
 */
export function CardOfflineCopy({ slug, save }: { slug: string; save: boolean }) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (!("caches" in window)) return;
    const page = `/loja/${slug}`;
    (async () => {
      try {
        const cache = await caches.open(CARD_CACHE);
        if (!save) return void (await cache.delete(page));
        const res = await fetch(page, { credentials: "same-origin", cache: "no-store" });
        if (res.ok) await cache.put(page, res);
        // Arquivos de visual, fontes e o logo da loja.
        const files = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
          .filter((e) => e.name.startsWith(location.origin) && (/\/_next\/static\/|\/app\/icone\//.test(e.name) || e.initiatorType === "img"))
          .map((e) => e.name);
        await Promise.all(files.map(async (u) => { if (!(await cache.match(u))) await cache.add(u).catch(() => {}); }));
      } catch {
        // sem espaço ou modo privado: o cartão só não abre sem internet
      }
    })();
  }, [slug, save]);

  useEffect(() => {
    if (!save) return;
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [save]);

  if (!offline) return null;
  return (
    <p className="rounded-xl bg-amber-100 px-4 py-2.5 text-center text-sm text-amber-900" role="status">
      Sem internet agora. O cartão abre normalmente no caixa; os selos novos aparecem quando a conexão voltar.
    </p>
  );
}
