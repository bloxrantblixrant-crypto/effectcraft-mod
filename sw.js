// This service worker intentionally does nothing. An old worker from an earlier visit kept
// serving the old app after publishes; every client that still has one updates to this file on
// its next navigation, and this worker then clears every cache and unregisters itself, so the
// app always loads fresh from the site.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) { return Promise.all(keys.map(function (k) { return caches.delete(k); })); })
      .then(function () { return self.registration.unregister(); })
  );
});
