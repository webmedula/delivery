// Service worker do app do cardápio (WebTenda).
// O cardápio, os preços e os pedidos vêm sempre da internet; sem conexão, mostra um aviso amigável.
// Exceção: o cartão fidelidade. A própria página guarda uma cópia do cartão do cliente (cache
// "webtenda-cartao"); com internet ruim ou sem internet, o cartão abre com essa cópia e o QR funciona no caixa.
const CARD_CACHE = "webtenda-cartao";
const SLOW_MS = 3500;
const OFFLINE_HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sem internet</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#f5f5f4;color:#1c1917;text-align:center;padding:24px;box-sizing:border-box}
button{margin-top:16px;border:0;border-radius:999px;background:#1c1917;color:#fff;font:600 15px system-ui;padding:12px 22px}</style></head>
<body><div><div style="font-size:44px">📶</div><h1 style="font-size:20px;margin:12px 0 6px">Você está sem internet</h1>
<p style="margin:0;color:#57534e">Confira a conexão do celular e tente de novo.</p>
<button onclick="location.reload()">Tentar de novo</button></div></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

/** Cópia guardada do cartão para este endereço (/loja/<slug> ou o /abrir do app do iPhone). */
async function cardCopy(url) {
  const m = new URL(url).pathname.match(/^\/loja\/([^/]+)(\/abrir)?\/?$/);
  if (!m) return undefined;
  const cache = await caches.open(CARD_CACHE);
  return cache.match(`/loja/${m[1]}`);
}

const offlinePage = () => new Response(OFFLINE_HTML, { headers: { "content-type": "text/html; charset=utf-8" } });

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  if (req.mode !== "navigate") {
    // Visual, fontes e ícone guardados junto com o cartão (os nomes mudam a cada versão).
    const path = new URL(req.url).pathname;
    if (/^\/_next\/static\/|\/app\/icone\//.test(path)) {
      event.respondWith(caches.open(CARD_CACHE).then((c) => c.match(req)).then((hit) => hit || fetch(req)));
    } else if (req.destination === "image" && new URL(req.url).origin === self.location.origin) {
      // Logo da loja: da internet; sem conexão, a cópia guardada com o cartão.
      event.respondWith(fetch(req).catch(() => caches.open(CARD_CACHE).then((c) => c.match(req)).then((hit) => hit || Response.error())));
    }
    return;
  }

  event.respondWith((async () => {
    const network = (async () => (await event.preloadResponse) || (await fetch(req)))();
    const copy = await cardCopy(req.url).catch(() => undefined);
    if (!copy) {
      try {
        return await network;
      } catch {
        return offlinePage();
      }
    }
    // Tem cartão guardado: espera a internet um pouco; se demorar ou falhar, abre a cópia.
    network.catch(() => {});
    const slow = new Promise((resolve) => setTimeout(() => resolve(null), SLOW_MS));
    try {
      const res = await Promise.race([network, slow]);
      return res || copy;
    } catch {
      return copy;
    }
  })());
});
