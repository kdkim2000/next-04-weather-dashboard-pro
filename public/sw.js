// public/sw.js
// PWA를 위한 서비스 워커 - 오프라인 기능과 캐싱을 제공

const CACHE_NAME = 'weather-dashboard-v1';
const STATIC_CACHE_NAME = 'weather-static-v1';

// 캐시할 정적 파일들
const STATIC_FILES = [
  '/',
  '/manifest.json',
  '/icon-192x192.png',
  '/icon-512x512.png',
  'https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&display=swap'
];

// API 캐시 전략을 위한 패턴
const API_CACHE_PATTERNS = [
  /^https:\/\/api\.weatherapi\.com\//
];

// 설치 이벤트 - 정적 파일들을 캐시
self.addEventListener('install', (event) => {
  console.log('Service Worker: Installing...');
  
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME)
      .then((cache) => {
        console.log('Service Worker: Caching static files');
        return cache.addAll(STATIC_FILES);
      })
      .catch((error) => {
        console.error('Service Worker: Error caching static files', error);
      })
  );
  
  // 즉시 활성화
  self.skipWaiting();
});

// 활성화 이벤트 - 오래된 캐시 정리
self.addEventListener('activate', (event) => {
  console.log('Service Worker: Activating...');
  
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          // 현재 버전이 아닌 캐시들 삭제
          if (cacheName !== CACHE_NAME && cacheName !== STATIC_CACHE_NAME) {
            console.log('Service Worker: Deleting old cache', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  
  // 모든 클라이언트에서 즉시 서비스 워커 제어
  self.clients.claim();
});

// 네트워크 요청 가로채기
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  
  // GET 요청만 처리
  if (request.method !== 'GET') {
    return;
  }
  
  // API 요청인지 확인
  const isAPIRequest = API_CACHE_PATTERNS.some(pattern => pattern.test(request.url));
  
  if (isAPIRequest) {
    // API 요청: Network First 전략 (네트워크 우선, 실패 시 캐시)
    event.respondWith(
      networkFirstStrategy(request)
    );
  } else {
    // 정적 파일: Cache First 전략 (캐시 우선, 없으면 네트워크)
    event.respondWith(
      cacheFirstStrategy(request)
    );
  }
});

// Network First 전략 - API 요청용
async function networkFirstStrategy(request) {
  try {
    // 네트워크에서 최신 데이터 가져오기 시도
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      // 성공하면 캐시에 저장하고 반환
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, networkResponse.clone());
      return networkResponse;
    }
    
    throw new Error('Network response was not ok');
  } catch (error) {
    console.log('Service Worker: Network failed, trying cache', error);
    
    // 네트워크 실패 시 캐시에서 가져오기
    const cachedResponse = await caches.match(request);
    
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // 캐시에도 없으면 오프라인 페이지 반환 (선택사항)
    return new Response(
      JSON.stringify({
        error: '오프라인 상태이며 캐시된 데이터가 없습니다.',
        offline: true
      }),
      {
        status: 503,
        statusText: 'Service Unavailable',
        headers: new Headers({
          'Content-Type': 'application/json'
        })
      }
    );
  }
}

// Cache First 전략 - 정적 파일용
async function cacheFirstStrategy(request) {
  // 먼저 캐시에서 찾기
  const cachedResponse = await caches.match(request);
  
  if (cachedResponse) {
    return cachedResponse;
  }
  
  try {
    // 캐시에 없으면 네트워크에서 가져오기
    const networkResponse = await fetch(request);
    
    if (networkResponse.ok) {
      // 캐시에 저장
      const cache = await caches.open(STATIC_CACHE_NAME);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    console.error('Service Worker: Failed to fetch', request.url, error);
    
    // 기본 오프라인 응답
    return new Response('오프라인 상태입니다.', {
      status: 503,
      statusText: 'Service Unavailable'
    });
  }
}

// 백그라운드 동기화 (선택사항)
self.addEventListener('sync', (event) => {
  console.log('Service Worker: Background sync', event);
  
  if (event.tag === 'weather-update') {
    event.waitUntil(
      // 백그라운드에서 날씨 데이터 업데이트 로직
      updateWeatherInBackground()
    );
  }
});

// 푸시 알림 (선택사항)
self.addEventListener('push', (event) => {
  console.log('Service Worker: Push received', event);
  
  const options = {
    body: event.data ? event.data.text() : '새로운 날씨 정보가 있습니다.',
    icon: '/icon-192x192.png',
    badge: '/icon-96x96.png',
    vibrate: [100, 50, 100],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 1
    },
    actions: [
      {
        action: 'explore',
        title: '확인하기',
        icon: '/icon-192x192.png'
      },
      {
        action: 'close',
        title: '닫기',
        icon: '/icon-192x192.png'
      }
    ]
  };
  
  event.waitUntil(
    self.registration.showNotification('Weather Dashboard Pro', options)
  );
});

// 안전한 캐시 저장 함수
async function safeCacheStore(cacheName, request, response) {
  try {
    // URL 및 응답 유효성 검사
    const url = new URL(request.url);
    if (!['http:', 'https:'].includes(url.protocol)) {
      console.log('Skipping cache for unsupported protocol:', url.protocol);
      return;
    }
    
    if (!response.ok) {
      console.log('Not caching non-ok response:', response.status);
      return;
    }
    
    const cache = await caches.open(cacheName);
    await cache.put(request.clone(), response.clone());
    console.log('Successfully cached:', request.url);
  } catch (error) {
    console.warn('Cache storage failed:', error.message);
  }
}

// 안전한 캐시 조회 함수
async function safeCacheMatch(request) {
  try {
    const url = new URL(request.url);
    if (!['http:', 'https:'].includes(url.protocol)) {
      return null;
    }
    
    return await caches.match(request);
  } catch (error) {
    console.warn('Cache match failed:', error.message);
    return null;
  }
}
async function updateWeatherInBackground() {
  try {
    // 마지막 위치 정보 가져오기 (실제 구현 시 IndexedDB 사용 권장)
    const lastLocation = 'Seoul'; // 예시
    
    if (lastLocation) {
      const response = await fetch(
        `https://api.weatherapi.com/v1/current.json?key=${API_KEY}&q=${lastLocation}`
      );
      
      if (response.ok) {
        const data = await response.json();
        // 캐시 업데이트
        const cache = await caches.open(CACHE_NAME);
        await cache.put(response.url, new Response(JSON.stringify(data)));
        
        console.log('Service Worker: Weather data updated in background');
      }
    }
  } catch (error) {
    console.error('Service Worker: Background update failed', error);
  }
}