// Benign service worker - no external imports, does not intercept any API requests.
// All fetch requests pass through to the network directly.
self.addEventListener('fetch', (event) => {
  // Let all requests go straight to the network; no interception, no caching of API calls.
  return;
});
