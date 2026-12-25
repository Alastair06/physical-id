const CACHE_NAME = "physical-id-vault-20261225103022";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./data/vault.enc.json",
  "./js/api.js",
  "./js/drawer.js",
  "./js/formatters.js",
  "./js/main.js",
  "./js/modals.js",
  "./js/panorama.js",
  "./js/vault.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // 入口页、脚本、样式与密文网络优先，断网降级缓存（绝不落盘明文）
  event.respondWith(
    fetch(event.request)
      .then((resp) => {
        const copy = resp.clone();
        caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
        return resp;
      })
      .catch(() =>
        caches.match(event.request, { ignoreSearch: true }).then((hit) => {
          if (hit) return hit;
          if (event.request.mode === "navigate") {
            return caches.match("./index.html", { ignoreSearch: true });
          }
          return undefined;
        })
      )
  );
});
