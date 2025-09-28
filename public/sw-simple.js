// public/sw-simple.js
// 간단한 서비스 워커 - 기본 PWA 기능만 제공

const CACHE_NAME = 'weather-dashboard-simple-v1';

// 기본적인 정적 파일만 캐시
const ESSENTIAL_FILES = [
  '/',
  '/manifest.json'
];

// 설치 이벤트
self.addEventListener('install', (event) => {
  console.log('Simple Service Worker: Installing...');
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Simple Service Worker: Caching essential files');
        return cache.addAll(ESSENTIAL_FILES);
      })
      .catch((error) => {
        console.error('Simple Service Worker: Install failed', error);
      })
  );
  
  self.skipWaiting();
});

// 활성화 이벤트
self.addEventListener('activate', (event) => {
  console.log('Simple Service Worker: Activating...');
  
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('Simple Service Worker: Deleting old cache', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  
  self.clients.claim();
});

// Fetch 이벤트 - 최소한의 처리만
self.addEventListener('fetch', (event) => {
  // 네트워크 우선, 에러 시에만 캐시 사용
  if (event.request.method === 'GET') {
    event.respondWith(
      fetch(event.request)
        .catch(() => {
          // 네트워크 실패 시에만 캐시 확인
          return caches.match(event.request);
        })
    );
  }
});