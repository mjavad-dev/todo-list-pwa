const STATIC_CACHE_NAME = 'todo-shell-v1';
const RUNTIME_CACHE_NAME = 'todo-runtime-v1';
const CORE_ASSETS = [
    './',
    './index.html',
    './style.css',
    './todo.js',
    './manifest.json',
    './offline.html',
    './icons/icon-192.png',
    './icons/icon-512.png'
];

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(STATIC_CACHE_NAME);
        await cache.addAll(CORE_ASSETS);
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const expectedCaches = new Set([STATIC_CACHE_NAME, RUNTIME_CACHE_NAME]);
        const cacheNames = await caches.keys();

        await Promise.all(
            cacheNames
                .filter(cacheName => !expectedCaches.has(cacheName))
                .map(cacheName => caches.delete(cacheName))
        );

        await self.clients.claim();
    })());
});

self.addEventListener('fetch', event => {
    const { request } = event;

    if (request.method !== 'GET') {
        return;
    }

    const requestUrl = new URL(request.url);
    if (requestUrl.origin !== self.location.origin) {
        return;
    }

    if (request.mode === 'navigate') {
        event.respondWith(handleNavigationRequest(request));
        return;
    }

    if (['style', 'script', 'image', 'font', 'manifest'].includes(request.destination)) {
        event.respondWith(handleAssetRequest(request));
    }
});

async function handleNavigationRequest(request) {
    try {
        return await fetch(request);
    } catch (error) {
        return (
            await caches.match(request, { ignoreSearch: true }) ||
            await caches.match('./index.html') ||
            await caches.match('./offline.html')
        );
    }
}

async function handleAssetRequest(request) {
    const cachedResponse = await caches.match(request, { ignoreSearch: true });
    if (cachedResponse) {
        return cachedResponse;
    }

    try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(RUNTIME_CACHE_NAME);
            cache.put(request, networkResponse.clone());
        }
        return networkResponse;
    } catch (error) {
        if (request.destination === 'image') {
            return caches.match('./icons/icon-192.png');
        }

        throw error;
    }
}