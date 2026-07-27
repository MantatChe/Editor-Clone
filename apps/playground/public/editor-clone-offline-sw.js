// SPDX-License-Identifier: MIT

const CACHE_NAME = 'editor-clone-offline-shell-v1';
const SHELL_URLS = ['/', '/index.html', '/slices/P0-S12/index.html'];

self.addEventListener('install', event => {
	event.waitUntil(
		caches
			.open(CACHE_NAME)
			.then(cache => cache.addAll(SHELL_URLS))
			.then(() => self.skipWaiting()),
	);
});

self.addEventListener('activate', event => {
	event.waitUntil(
		caches
			.keys()
			.then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
			.then(() => self.clients.claim()),
	);
});

self.addEventListener('fetch', event => {
	const request = event.request;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;

	event.respondWith(
		fetch(request)
			.then(response => {
				const copy = response.clone();
				caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
				return response;
			})
			.catch(async () => {
				const cached = await caches.match(request);
				if (cached) return cached;
				return caches.match('/slices/P0-S12/index.html');
			}),
	);
});
