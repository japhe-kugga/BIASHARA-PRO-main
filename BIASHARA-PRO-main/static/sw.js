const CACHE_NAME = 'biashara-pos-v2.6'; // Bump version
const STATIC_CACHE = 'biashara-static-v2.6';
const DYNAMIC_CACHE = 'biashara-dynamic-v2.6';

// 1. Assets to cache immediately (The Shell)
const STATIC_ASSETS = [
    '/',
    '/login',
    '/static/js/app.js',
    '/static/js/db.js',
    '/static/js/translations.js',
    '/static/js/sync.js', // Cache sync logic
    '/static/css/styles.css', // Assuming main css
    '/static/images/icon-192.png',
    '/static/images/icon-512.png',
    '/static/manifest.json'
];

// 2. External resources (CDNs) - Stale While Revalidate
const EXTERNAL_ASSETS = [
    'https://cdn.tailwindcss.com',
    'https://cdn.jsdelivr.net/npm/chart.js',
    'https://fonts.googleapis.com',
    'https://fonts.gstatic.com',
    'https://cdnjs.cloudflare.com'
];

// Install Event
self.addEventListener('install', (event) => {
    console.log('[SW] Installing New Version v2.2');
    self.skipWaiting(); // Force activation
    event.waitUntil(
        caches.open(STATIC_CACHE).then(cache => {
            console.log('[SW] Pre-caching App Shell');
            return cache.addAll(STATIC_ASSETS);
        })
    );
});

// Activate Event - Clean Up
self.addEventListener('activate', (event) => {
    console.log('[SW] Activating v2.6 & Cleaning Old Caches');
    event.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(
                keys.map(key => {
                    if (key !== STATIC_CACHE && key !== DYNAMIC_CACHE) {
                        console.log('[SW] Removing old cache:', key);
                        return caches.delete(key);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

// Fetch Event - The Brains
self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);

    // 1. API Requests: Network First, then Cache (for offline data)
    // Exception: /api/sales POST should not be cached here, handled by sync.js
    if (url.pathname.startsWith('/api/')) {
        if (request.method === 'GET') {
            event.respondWith(
                fetch(request).then(response => {
                    const clonedResponse = response.clone();
                    caches.open(DYNAMIC_CACHE).then(cache => cache.put(request, clonedResponse));
                    return response;
                }).catch(() => {
                    return caches.match(request); // Fallback to offline data
                })
            );
        }
        return;
    }

    // 2. Static Assets (Images, JS, CSS): Cache First, Revalidate in Background (Stale-While-Revalidate)
    // This makes it feel instant
    if (url.pathname.startsWith('/static/') || EXTERNAL_ASSETS.some(domain => url.href.includes(domain))) {
        event.respondWith(
            caches.match(request).then(cachedResponse => {
                const networkFetch = fetch(request).then(response => {
                    caches.open(STATIC_CACHE).then(cache => cache.put(request, response.clone()));
                    return response;
                });
                return cachedResponse || networkFetch;
            })
        );
        return;
    }

    // 3. Navigation (HTML Pages): Network First, Fallback to Cache
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request).catch(() => {
                return caches.match(request).then(response => {
                    if (response) return response;
                    // If page not found in cache, return root (SPA-like behavior or Dashboard)
                    return caches.match('/') || caches.match('/login');
                });
            })
        );
        return;
    }
});
