const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';
const pending = new Map();
const cooldowns = new Map();

export function retryAfterMs(value, now = Date.now()) {
  if (!value) return 0;
  if (/^\d+(\.\d+)?$/.test(value.trim())) return Math.min(Number(value) * 1000, 86400000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.min(Math.max(0, date - now), 86400000) : 0;
}

function subscribe(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException('Đã hủy yêu cầu.', 'AbortError'));
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Đã hủy yêu cầu.', 'AbortError'));
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

async function request(url, options, bucket) {
  const read = (options.method || 'GET').toUpperCase() === 'GET';
  for (let attempt = 0; ; attempt++) {
    const blocked = cooldowns.get(bucket);
    if (blocked && blocked > Date.now()) throw Object.assign(new Error('Đang chờ giới hạn API. Vui lòng thử lại sau.'), {
      status: 429, code: 'RATE_LIMIT_EXCEEDED', retryAfterMs: blocked - Date.now(),
    });
    cooldowns.delete(bucket);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 15000);
    const config = { ...options, credentials: 'include', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...options.headers } };
    delete config.timeoutMs;
    if (options.body instanceof FormData) delete config.headers['Content-Type'];
    let response, data;
    try {
      response = await fetch(url, config);
      data = await response.json().catch(error => { if (controller.signal.aborted) throw error; return {}; });
    } catch (error) {
      if (controller.signal.aborted) throw new Error('Kết nối quá hạn. Vui lòng thử lại.');
      throw error;
    } finally { clearTimeout(timeout); }
    if (response.ok) return data;
    const delay = retryAfterMs(response.headers?.get('Retry-After')) || Math.min(500 * 2 ** attempt, 2000);
    if (response.status === 429) {
      if (cooldowns.size >= 100) cooldowns.delete(cooldowns.keys().next().value);
      cooldowns.set(bucket, Date.now() + delay);
    }
    // Reads retry twice at most; respect long Retry-After without a retry storm.
    // Mutations are never replayed, including after rate limits.
    if (read && [429, 503].includes(response.status) && attempt < 2 && delay <= 2000) {
      await new Promise(resolve => setTimeout(resolve, delay));
      continue;
    }
    throw Object.assign(new Error(data.error?.message || `HTTP ${response.status}: Không thể thực hiện yêu cầu.`), {
      status: response.status, code: data.error?.code || 'REQUEST_FAILED', data,
      retryAfterMs: response.status === 429 ? delay : 0,
    });
  }
}

export function apiClient(endpoint, options = {}) {
  if (options.signal?.aborted) return Promise.reject(new DOMException('Đã hủy yêu cầu.', 'AbortError'));
  const url = endpoint.startsWith('http') ? endpoint : `${BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
  const method = (options.method || 'GET').toUpperCase();
  const bucket = `${['GET','HEAD'].includes(method)?'read':'write'}:${url.split('?')[0].replace(/\/\d+(?=\/|$)/g, '/:id')}`;
  const key = JSON.stringify([url, options.headers || {}, options.cache, options.timeoutMs]);
  let promise = method === 'GET' ? pending.get(key) : null;
  if (!promise) {
    promise = request(url, options, bucket);
    if (method === 'GET' && pending.size < 100) {
      pending.set(key, promise);
      const clear = () => { if (pending.get(key) === promise) pending.delete(key); };
      promise.then(clear, clear);
    }
    if (method !== 'GET') pending.clear();
    if (endpoint === '/auth/logout') cooldowns.clear();
  }
  return subscribe(promise, options.signal);
}

// Convenient system health helper
export const systemApi = {
  getHealth: () => apiClient('/health'),
  getReady: () => apiClient('/ready'),
};
