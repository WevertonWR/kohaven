/* ============================================
   KORHAVEN — Cloudflare Worker (Web Push + Cron)
   Zero dependências externas (Web Crypto nativo)
   ============================================ */

const ALLOWED_ORIGINS = [
  'https://kohavenapp.vercel.app',
  'https://wevertonwr.github.io'
];

function getCorsHeaders(request) {
  const origin = request ? (request.headers.get('Origin') || '') : '';
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const isVercel = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);
  const allowOrigin = (ALLOWED_ORIGINS.includes(origin) || isLocal || isVercel) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin'

  };
}

function jsonResponse(data, status = 200, request = null, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...getCorsHeaders(request), ...extraHeaders }
  });
}

async function verifySupabaseAuth(request, env, fallbackToken = '') {
  const auth = request.headers.get('Authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  const token = (match ? match[1] : (fallbackToken || '')).trim();
  if (!token) return null;

  const sbUrl = env.SUPABASE_URL || 'https://jiverhdkghqhasqiwxmu.supabase.co';
  const sbKey = env.SUPABASE_ANON_KEY || 'sb_publishable_d1TUTrPL7tZow75uGtRqpA_yernbS71';
  try {
    const resp = await fetch(`${sbUrl}/auth/v1/user`, {
      headers: {
        'apikey': sbKey,
        'Authorization': `Bearer ${token}`
      }
    });
    if (!resp.ok) return null;
    const user = await resp.json();
    return (user && user.id) ? { ...user, _token: token } : null;
  } catch (e) {
    return null;
  }
}

function getSupabaseConfig(env) {
  return {
    url: env.SUPABASE_URL || 'https://jiverhdkghqhasqiwxmu.supabase.co',
    anonKey: env.SUPABASE_ANON_KEY || 'sb_publishable_d1TUTrPL7tZow75uGtRqpA_yernbS71',
    serviceKey: (env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  };
}

function getServiceHeaders(serviceKey, extra = {}) {
  const h = {
    'apikey': serviceKey,
    'User-Agent': 'Korhaven-Push-Worker/1.0',
    ...extra
  };
  // Chaves sb_secret_... não são JWT; mandar Authorization: Bearer causa 401 no PostgREST
  if (serviceKey && !serviceKey.startsWith('sb_secret_')) {
    h['Authorization'] = `Bearer ${serviceKey}`;
  }
  return h;
}

async function checkRateLimit(request, bucket, maxRequests, windowSeconds) {
  try {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const cache = caches.default;
    const cacheKey = new Request(`https://ratelimit.korhaven.internal/${bucket}/${encodeURIComponent(ip)}`);
    const hit = await cache.match(cacheKey);
    const now = Math.floor(Date.now() / 1000);
    let state = { count: 0, resetAt: now + windowSeconds };
    if (hit) {
      const parsed = await hit.json().catch(() => null);
      if (parsed && parsed.resetAt > now) state = parsed;
    }
    state.count += 1;
    const ttl = Math.max(1, state.resetAt - now);
    await cache.put(
      cacheKey,
      new Response(JSON.stringify(state), {
        headers: { 'Cache-Control': `max-age=${ttl}`, 'Content-Type': 'application/json' }
      })
    );
    if (state.count > maxRequests) {
      return { limited: true, retryAfter: ttl };
    }
    return { limited: false, remaining: Math.max(0, maxRequests - state.count) };
  } catch (e) {
    return { limited: false };
  }
}

function b64uEncode(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64uDecode(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((acc, a) => acc + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

async function hmacSha256(keyBytes, dataBytes) {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, dataBytes);
  return new Uint8Array(sig);
}

async function createVapidJwt(audience, subject, publicKeyB64u, privateKeyB64u) {
  const pubBytes = b64uDecode(publicKeyB64u);
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('VAPID_PUBLIC_KEY inválida');
  }
  const x = b64uEncode(pubBytes.slice(1, 33));
  const y = b64uEncode(pubBytes.slice(33, 65));

  const jwk = { kty: 'EC', crv: 'P-256', x, y, d: privateKeyB64u };
  const signingKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const enc = new TextEncoder();
  const header = b64uEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const payload = b64uEncode(enc.encode(JSON.stringify({ aud: audience, exp, sub: subject })));
  const unsigned = `${header}.${payload}`;

  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    enc.encode(unsigned)
  );
  return `${unsigned}.${b64uEncode(new Uint8Array(sig))}`;
}

async function encryptWebPushPayload(payloadObj, p256dhB64u, authB64u) {
  const enc = new TextEncoder();
  const userPubBytes = b64uDecode(p256dhB64u);
  const userAuthBytes = b64uDecode(authB64u);

  const userPubKey = await crypto.subtle.importKey(
    'raw',
    userPubBytes,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const asKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );

  const asPubBytes = new Uint8Array(await crypto.subtle.exportKey('raw', asKeyPair.publicKey));
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: userPubKey },
      asKeyPair.privateKey,
      256
    )
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));

  // RFC 8291 key derivation
  const prkKey = await hmacSha256(userAuthBytes, sharedSecret);
  const keyInfo = concatBytes(enc.encode('WebPush: info\0'), userPubBytes, asPubBytes);
  const ikm = await hmacSha256(prkKey, concatBytes(keyInfo, new Uint8Array([1])));

  const prk = await hmacSha256(salt, ikm);
  const cekFull = await hmacSha256(prk, concatBytes(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])));
  const nonceFull = await hmacSha256(prk, concatBytes(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])));

  const cek = cekFull.slice(0, 16);
  const nonce = nonceFull.slice(0, 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const plaintext = concatBytes(enc.encode(JSON.stringify(payloadObj)), new Uint8Array([2]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext)
  );

  const header = new Uint8Array(16 + 4 + 1 + asPubBytes.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096, false);
  header[20] = asPubBytes.length;
  header.set(asPubBytes, 21);

  return concatBytes(header, ciphertext);
}

async function sendWebPush(subscription, payloadObj, env) {
  const endpointUrl = new URL(subscription.endpoint);
  const audience = `${endpointUrl.protocol}//${endpointUrl.host}`;
  const jwt = await createVapidJwt(
    audience,
    env.VAPID_SUBJECT || 'mailto:admin@korhaven.app',
    env.VAPID_PUBLIC_KEY,
    env.VAPID_PRIVATE_KEY
  );

  const body = await encryptWebPushPayload(
    payloadObj,
    subscription.keys.p256dh,
    subscription.keys.auth
  );

  const res = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      'Authorization': `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`,
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      'TTL': '3600',
      'Urgency': 'high'
    },
    body
  });

  return res.status;
}

function toMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return -1;
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{1,2})/);
  if (!m) return -1;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function getLocalClock(timezoneOffsetMinutes) {
  // timezoneOffsetMinutes: ex. -180 para Brasília (UTC-3)
  const now = new Date(Date.now() + timezoneOffsetMinutes * 60000);
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  return {
    todayStr: `${y}-${m}-${d}`,
    timeStr: `${hh}:${mm}`,
    nowMinutes: now.getUTCHours() * 60 + now.getUTCMinutes(),
    dayOfWeek: now.getUTCDay()
  };
}

async function appendServerLog(env, level, category, message, detail = null) {
  try {
    const cache = caches.default;
    const cacheKey = new Request('https://logs.korhaven.internal/meta-logs');
    const hit = await cache.match(cacheKey);
    const existing = hit ? await hit.json().catch(() => []) : [];
    const list = Array.isArray(existing) ? existing : [];
    list.push({ ts: new Date().toISOString(), level, category, message, detail });
    await cache.put(cacheKey, new Response(JSON.stringify(list.slice(-60)), {
      headers: { 'Cache-Control': 'max-age=86400', 'Content-Type': 'application/json' }
    }));
  } catch (e) { }
}

const EDGE_TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const EDGE_ENDPOINTS = [
  { host: 'api.msedgeservices.com/tts/cognitiveservices/websocket/v1', gecVer: '1-143.0.3650.75' },
  { host: 'api.msedgeservices.com/tts/cognitiveservices/websocket/v1', gecVer: '1-130.0.2849.68' },
  { host: 'speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1', gecVer: '1-143.0.3650.75' }
];

async function generateSecMsGec() {
  const WINDOWS_EPOCH = 11644473600;
  let ticks = Math.floor(Date.now() / 1000) + WINDOWS_EPOCH;
  ticks -= ticks % 300;
  const ticksStr = `${ticks}0000000`; // evita perda de precisão em BigInt/float
  const data = new TextEncoder().encode(`${ticksStr}${EDGE_TRUSTED_CLIENT_TOKEN}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function escapeSsmlXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function synthesizeEdgeTTS(text, voice = 'pt-BR-AntonioNeural', ratePct = 0, pitchHz = 0) {
  const cleanText = String(text || '').trim().slice(0, 900);
  if (!cleanText) throw new Error('Texto vazio');

  const safeVoice = /^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9]+Neural$/.test(String(voice || ''))
    ? voice
    : 'pt-BR-AntonioNeural';
  const rateStr = `${ratePct >= 0 ? '+' : ''}${Math.round(ratePct)}%`;
  const pitchStr = `${pitchHz >= 0 ? '+' : ''}${Math.round(pitchHz)}Hz`;

  let ws = null;
  let lastStatus = 0;
  const gec = await generateSecMsGec();
  const muid = crypto.randomUUID().replace(/-/g, '').toUpperCase();

  for (const ep of EDGE_ENDPOINTS) {
    const connId = crypto.randomUUID().replace(/-/g, '');
    const edgeVer = ep.gecVer.split('-')[1] || '143.0.3650.75';
    const wsUrl = `https://${ep.host}?Ocp-Apim-Subscription-Key=${EDGE_TRUSTED_CLIENT_TOKEN}&TrustedClientToken=${EDGE_TRUSTED_CLIENT_TOKEN}&ConnectionId=${connId}&Sec-MS-GEC=${gec}&Sec-MS-GEC-Version=${encodeURIComponent(ep.gecVer)}`;
    const resp = await fetch(wsUrl, {
      headers: {
        'Upgrade': 'websocket',
        'Pragma': 'no-cache',
        'Cache-Control': 'no-cache',
        'Cookie': `muid=${muid};`,
        'Origin': 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${edgeVer} Safari/537.36 Edg/${edgeVer}`
      }
    });
    lastStatus = resp.status;
    if (resp.webSocket) {
      ws = resp.webSocket;
      break;
    }
  }

  if (!ws) throw new Error(`Edge TTS handshake falhou (HTTP ${lastStatus})`);
  ws.accept();

  const reqId = crypto.randomUUID().replace(/-/g, '');
  const ts = new Date().toISOString();
  const chunks = [];
  const dbg = [];
  const audioMarker = new TextEncoder().encode('Path:audio\r\n');

  const findMarker = (bytes, marker) => {
    outer: for (let i = 0; i <= bytes.length - marker.length; i++) {
      for (let j = 0; j < marker.length; j++) {
        if (bytes[i + j] !== marker[j]) continue outer;
      }
      return i + marker.length;
    }
    return -1;
  };

  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      try { ws.close(); } catch (e) { }
      if (chunks.length > 0) resolve(concatBytes(...chunks));
      else reject(new Error(`Edge TTS timeout (${dbg.join('|')})`));
    }, 12000);

    ws.addEventListener('message', async (evt) => {
      try {
        if (typeof evt.data === 'string') {
          if (evt.data.includes('Path:turn.end')) {
            // Aguarda 1 microtask caso o último chunk Blob ainda esteja convertendo
            setTimeout(() => {
              clearTimeout(timer);
              try { ws.close(); } catch (e) { }
              if (chunks.length > 0) resolve(concatBytes(...chunks));
              else reject(new Error('Edge TTS sem áudio'));
            }, 30);
          }
        } else {
          let bytes = null;
          if (evt.data instanceof ArrayBuffer) {
            bytes = new Uint8Array(evt.data);
          } else if (ArrayBuffer.isView(evt.data)) {
            bytes = new Uint8Array(evt.data.buffer, evt.data.byteOffset, evt.data.byteLength);
          } else if (evt.data && typeof evt.data.arrayBuffer === 'function') {
            bytes = new Uint8Array(await evt.data.arrayBuffer());
          }
          if (bytes && bytes.length > 2) {
            const headerLen = (bytes[0] << 8) | bytes[1];
            const payloadStart = 2 + headerLen;
            if (payloadStart < bytes.length) {
              chunks.push(bytes.slice(payloadStart));
            } else {
              const idx = findMarker(bytes, audioMarker);
              if (idx !== -1 && idx < bytes.length) chunks.push(bytes.slice(idx));
            }
          }
        }
      } catch (e) { }
    });

    ws.addEventListener('error', () => {
      clearTimeout(timer);
      reject(new Error('Edge TTS WebSocket error'));
    });

    ws.addEventListener('close', () => {
      clearTimeout(timer);
      if (chunks.length > 0) resolve(concatBytes(...chunks));
      else reject(new Error('Edge TTS conexão fechada sem áudio'));
    });

    const configMsg =
      `X-Timestamp:${ts}\r\n` +
      `Content-Type:application/json; charset=utf-8\r\n` +
      `Path:speech.config\r\n\r\n` +
      JSON.stringify({
        context: {
          synthesis: {
            audio: {
              metadataoptions: { sentenceBoundaryEnabled: false, wordBoundaryEnabled: false },
              outputFormat: 'audio-24khz-48kbitrate-mono-mp3'
            }
          }
        }
      });

    const ssml =
      `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="pt-BR">` +
      `<voice name="${safeVoice}">` +
      `<prosody pitch="${pitchStr}" rate="${rateStr}">${escapeSsmlXml(cleanText)}</prosody>` +
      `</voice></speak>`;

    const ssmlMsg =
      `X-RequestId:${reqId}\r\n` +
      `Content-Type:application/ssml+xml\r\n` +
      `X-Timestamp:${ts}\r\n` +
      `Path:ssml\r\n\r\n` +
      ssml;

    ws.send(configMsg);
    ws.send(ssmlMsg);
  });
}

function decodeXmlEntities(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = parseInt(code, 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractBingTargetUrl(rawLink) {
  const clean = decodeXmlEntities(rawLink);
  try {
    const parsed = new URL(clean);
    const target = parsed.searchParams.get('url');
    if (target && /^https?:\/\//i.test(target)) return target;
  } catch (e) { }
  return /^https?:\/\//i.test(clean) ? clean : '';
}

function normalizeBingNewsThumb(rawImg) {
  const clean = decodeXmlEntities(rawImg).trim();
  if (!clean) return '';
  try {
    const u = new URL(clean.replace(/^http:\/\//i, 'https://'));
    if (!/(^|\.)bing\.(com|net)$/i.test(u.hostname)) return '';
    if (!u.searchParams.has('w')) u.searchParams.set('w', '640');
    if (!u.searchParams.has('h')) u.searchParams.set('h', '360');
    if (!u.searchParams.has('c')) u.searchParams.set('c', '14');
    return u.toString();
  } catch (e) {
    return '';
  }
}

function safeHostLabel(urlStr) {
  try {
    return new URL(urlStr).hostname.replace(/^www\./i, '');
  } catch (e) {
    return '';
  }
}

function normTitleKey(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function fetchBingNewsRss(query, limit = 8) {
  const isGeneral = !query || /^(brasil|manchetes|ultimas|últimas|gerais|hoje)$/i.test(query.trim());
  const effectiveQ = isGeneral ? 'noticias brasil' : query.trim();
  const rssUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(effectiveQ)}&setlang=pt-BR&cc=BR&format=rss`;
  const resp = await fetch(rssUrl, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Korhaven/1.0)' },
    signal: AbortSignal.timeout(6000)
  });
  if (!resp.ok) return [];
  const xml = await resp.text();
  const out = [];
  const seen = new Set();
  const itemRe = /<item>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRe.exec(xml)) !== null && out.length < limit) {
    const block = m[1];
    const title = decodeXmlEntities((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
    if (!title) continue;
    const key = normTitleKey(title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const snippet = decodeXmlEntities((block.match(/<description>([\s\S]*?)<\/description>/i) || [])[1]);
    const pubDate = decodeXmlEntities((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1]);
    const rawLink = (block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || '';
    const link = extractBingTargetUrl(rawLink);
    const sourceTag = decodeXmlEntities((block.match(/<News:Source>([\s\S]*?)<\/News:Source>/i) || [])[1]);
    const source = sourceTag || safeHostLabel(link) || 'Notícia';
    const rawImg = (block.match(/<News:Image>([\s\S]*?)<\/News:Image>/i) || [])[1] || '';
    const thumb = normalizeBingNewsThumb(rawImg);
    out.push({ title, snippet, pubDate, source, link, thumb });
  }
  return out;
}

async function fetchGoogleNewsRss(query, limit = 6) {
  const isGeneral = !query || /^(brasil|manchetes|ultimas|últimas|gerais|hoje)$/i.test(query.trim());
  const rssUrl = isGeneral
    ? 'https://news.google.com/rss?hl=pt-BR&gl=BR&ceid=BR:pt-419'
    : `https://news.google.com/rss/search?q=${encodeURIComponent(query.trim())}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
  const resp = await fetch(rssUrl, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Korhaven/1.0)' },
    signal: AbortSignal.timeout(6000)
  });
  if (!resp.ok) return [];
  const xml = await resp.text();
  const out = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRe.exec(xml)) !== null && out.length < limit) {
    const block = m[1];
    const title = decodeXmlEntities((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
    if (!title) continue;
    const pubDate = decodeXmlEntities((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1]);
    const link = decodeXmlEntities((block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1]);
    const source = decodeXmlEntities((block.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1]) || 'Notícia';
    out.push({ title, snippet: '', pubDate, source, link, thumb: '' });
  }
  return out;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: getCorsHeaders(request) });
    }

    try {
      const url = new URL(request.url);
      let authUser = null;

      // Edge Neural TTS gratuito e ilimitado (PT-BR, sem chave API)
      if (request.method === 'POST' && url.pathname === '/tts') {
        const rl = await checkRateLimit(request, 'tts', 60, 60);
        if (rl.limited) return jsonResponse({ ok: false, error: 'Muitas requisições de voz. Aguarde instantes.' }, 429, request, { 'Retry-After': String(rl.retryAfter) });
        const body = await request.json().catch(() => null);
        const text = String(body?.text || '').trim();
        if (!text) return jsonResponse({ ok: false, error: 'Texto obrigatório.' }, 400, request);
        const voice = String(body?.voice || 'pt-BR-AntonioNeural');
        const rate = Number.isFinite(Number(body?.rate)) ? Number(body.rate) : 0;
        const pitch = Number.isFinite(Number(body?.pitch)) ? Number(body.pitch) : 0;
        try {
          let mp3;
          try {
            mp3 = await synthesizeEdgeTTS(text, voice, rate, pitch);
          } catch (firstErr) {
            if (voice !== 'pt-BR-AntonioNeural') {
              mp3 = await synthesizeEdgeTTS(text, 'pt-BR-AntonioNeural', rate, pitch);
            } else {
              throw firstErr;
            }
          }
          return new Response(mp3, {
            status: 200,
            headers: {
              'Content-Type': 'audio/mpeg',
              'X-TTS-Engine': 'edge-neural',
              'Cache-Control': 'no-store',
              ...getCorsHeaders(request)
            }
          });
        } catch (ttsErr) {
          return jsonResponse({ ok: false, error: String(ttsErr?.message || ttsErr) }, 502, request);
        }
      }

      // Proxy OAuth2 do Strava (troca code ou refresh_token sem CORS e sem expor fluxo no cliente)
      if (request.method === 'POST' && (url.pathname === '/strava/token' || url.pathname === '/strava/refresh')) {
        const rl = await checkRateLimit(request, 'strava', 30, 60);
        if (rl.limited) return jsonResponse({ ok: false, error: 'Rate limit Strava excedido.' }, 429, request);
        const body = await request.json().catch(() => null);
        if (!body || !body.client_id || !body.client_secret) {
          return jsonResponse({ ok: false, error: 'client_id e client_secret são obrigatórios.' }, 400, request);
        }
        const form = new URLSearchParams({
          client_id: String(body.client_id).trim(),
          client_secret: String(body.client_secret).trim(),
          grant_type: url.pathname === '/strava/refresh' ? 'refresh_token' : 'authorization_code'
        });
        if (url.pathname === '/strava/refresh') {
          if (!body.refresh_token) return jsonResponse({ ok: false, error: 'refresh_token obrigatório.' }, 400, request);
          form.set('refresh_token', String(body.refresh_token).trim());
        } else {
          if (!body.code) return jsonResponse({ ok: false, error: 'code obrigatório.' }, 400, request);
          form.set('code', String(body.code).trim());
        }
        const sResp = await fetch('https://www.strava.com/oauth/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form
        });
        const sData = await sResp.json().catch(() => ({}));
        return jsonResponse(sData, sResp.status, request);
      }

      // Chave pública VAPID é pública por padrão do protocolo Web Push
      if (request.method === 'GET' && url.pathname === '/vapid-public-key') {
        const rl = await checkRateLimit(request, 'vapid', 30, 60);
        if (rl.limited) return jsonResponse({ error: 'Muitas requisições. Tente em instantes.' }, 429, request, { 'Retry-After': String(rl.retryAfter) });
        if (!env.VAPID_PUBLIC_KEY) {
          return jsonResponse({ error: 'VAPID_PUBLIC_KEY não configurada no Worker.' }, 500, request);
        }
        return jsonResponse({ publicKey: env.VAPID_PUBLIC_KEY }, 200, request);
      }

      // Todas as rotas operacionais exigem JWT válido do Supabase Auth
      const protectedRoutes = ['/search', '/news', '/sync', '/test', '/logs', '/status', '/cron-debug'];
      let parsedPostBody = null;
      if (protectedRoutes.includes(url.pathname)) {
        let fallbackToken = '';
        if (request.method === 'POST') {
          parsedPostBody = await request.json().catch(() => null);
          if (parsedPostBody && typeof parsedPostBody._token === 'string') {
            fallbackToken = parsedPostBody._token;
          }
        }
        const user = await verifySupabaseAuth(request, env, fallbackToken);
        if (!user) {
          return jsonResponse({ ok: false, error: 'Não autorizado. Faça login para acessar.' }, 401, request);
        }

        if (request.method === 'GET' && (url.pathname === '/search' || url.pathname === '/news')) {
          const rl = await checkRateLimit(request, `${url.pathname.slice(1)}:${user.id}`, 30, 60);
          if (rl.limited) return jsonResponse({ ok: false, error: `Rate limit excedido em ${url.pathname}.` }, 429, request, { 'Retry-After': String(rl.retryAfter) });
        } else if (request.method === 'POST' && url.pathname === '/sync') {
          const rl = await checkRateLimit(request, `sync:${user.id}`, 20, 60);
          if (rl.limited) return jsonResponse({ ok: false, error: 'Rate limit excedido em /sync.' }, 429, request, { 'Retry-After': String(rl.retryAfter) });
        } else if (request.method === 'POST' && url.pathname === '/test') {
          const rl = await checkRateLimit(request, `test:${user.id}`, 5, 60);
          if (rl.limited) return jsonResponse({ ok: false, error: 'Rate limit excedido em /test.' }, 429, request, { 'Retry-After': String(rl.retryAfter) });
        } else if (request.method === 'GET' && (url.pathname === '/logs' || url.pathname === '/status')) {
          const rl = await checkRateLimit(request, `meta:${user.id}`, 25, 60);
          if (rl.limited) return jsonResponse({ ok: false, error: 'Rate limit excedido.' }, 429, request, { 'Retry-After': String(rl.retryAfter) });
        }

        authUser = user;
      }

      if (request.method === 'GET' && url.pathname === '/news') {
        const q = (url.searchParams.get('q') || 'Brasil').trim();
        let news = await fetchBingNewsRss(q, 8).catch(() => []);
        let feedSource = 'bing';
        if (!news.length) {
          news = await fetchGoogleNewsRss(q, 6).catch(() => []);
          feedSource = 'google';
        }
        return jsonResponse({ ok: true, query: q, feedSource, news }, 200, request);
      }

      if (request.method === 'GET' && url.pathname === '/search') {
        const q = (url.searchParams.get('q') || '').trim();
        if (!q) return jsonResponse({ ok: false, error: 'Parâmetro q obrigatório.' }, 400, request);

        const newsPromise = fetchBingNewsRss(q, 6)
          .then(items => items.length ? items : fetchGoogleNewsRss(q, 6))
          .catch(() => []);

        const ddgPromise = fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          signal: AbortSignal.timeout(6000)
        }).then(r => r.text()).then(html => {
          const out = [];
          const titleRe = /class="result__a"[^>]*>([\s\S]*?)<\/a>/gi;
          const snipRe = /class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
          const titles = [];
          const snips = [];
          let m;
          while ((m = titleRe.exec(html)) !== null && titles.length < 5) titles.push(decodeXmlEntities(m[1]));
          while ((m = snipRe.exec(html)) !== null && snips.length < 5) snips.push(decodeXmlEntities(m[1]));
          for (let i = 0; i < titles.length; i++) {
            out.push({ title: titles[i], snippet: snips[i] || '' });
          }
          return out;
        }).catch(() => []);

        const [news, web] = await Promise.all([newsPromise, ddgPromise]);
        return jsonResponse({ ok: true, query: q, news, web }, 200, request);
      }

      if (request.method === 'POST' && url.pathname === '/sync') {
        const body = parsedPostBody || await request.json();
        const userId = authUser.id;
        const sb = getSupabaseConfig(env);
        const tz = Number.isFinite(body.timezoneOffset) ? body.timezoneOffset : -180;
        const reminders = Array.isArray(body.reminders) ? body.reminders : [];
        const nowIso = new Date().toISOString();

        // Se trouxe subscription, faz upsert do aparelho atual
        if (body.deviceId && body.subscription && body.subscription.endpoint) {
          const sbResp = await fetch(`${sb.url}/rest/v1/korhaven_push_devices`, {
            method: 'POST',
            headers: {
              'apikey': sb.anonKey,
              'Authorization': `Bearer ${authUser._token}`,
              'Content-Type': 'application/json',
              'Prefer': 'resolution=merge-duplicates,return=minimal'
            },
            body: JSON.stringify({
              device_id: body.deviceId,
              user_id: userId,
              subscription: body.subscription,
              timezone_offset: tz,
              reminders,
              updated_at: nowIso
            })
          });

          if (!sbResp.ok) {
            const errTxt = await sbResp.text().catch(() => '');
            return jsonResponse({ ok: false, error: `Supabase sync (${sbResp.status}): ${errTxt.slice(0, 140)}` }, 500, request);
          }
        }

        // Atualiza reminders em TODOS os aparelhos da conta do usuário (sync cross-device)
        await fetch(`${sb.url}/rest/v1/korhaven_push_devices?user_id=eq.${encodeURIComponent(userId)}`, {
          method: 'PATCH',
          headers: {
            'apikey': sb.anonKey,
            'Authorization': `Bearer ${authUser._token}`,
            'Content-Type': 'application/json',
            'Prefer': 'return=minimal'
          },
          body: JSON.stringify({
            reminders,
            timezone_offset: tz,
            updated_at: nowIso
          })
        }).catch(() => { });

        await appendServerLog(env, 'success', 'push', `Sync Supabase OK (${reminders.length} lembretes)`, { deviceId: body.deviceId || 'all-devices' });
        return jsonResponse({ ok: true, count: reminders.length }, 200, request);
      }

      if (request.method === 'POST' && url.pathname === '/test') {
        const body = parsedPostBody || await request.json();
        if (!body.subscription || !body.subscription.endpoint) {
          return jsonResponse({ error: 'subscription obrigatória.' }, 400, request);
        }
        const status = await sendWebPush(
          body.subscription,
          {
            title: '🚀 Tudo pronto no Korhaven!',
            body: 'Notificações ligadas! Vou te avisar na hora certa mesmo com o app fechado 😉',
            url: './'
          },
          env
        );
        await appendServerLog(env, status >= 200 && status < 300 ? 'success' : 'error', 'push', `Push de teste -> HTTP ${status}`);
        return jsonResponse({ ok: status >= 200 && status < 300, status }, 200, request);
      }

      if (request.method === 'GET' && url.pathname === '/logs') {
        let logs = [];
        try {
          const hit = await caches.default.match(new Request('https://logs.korhaven.internal/meta-logs'));
          if (hit) logs = await hit.json().catch(() => []);
        } catch (e) { }
        return jsonResponse({ ok: true, logs: Array.isArray(logs) ? logs : [] }, 200, request);
      }

      if (request.method === 'GET' && url.pathname === '/status') {
        const deviceId = url.searchParams.get('deviceId') || '';
        const sb = getSupabaseConfig(env);
        let ownRecord = null;
        if (deviceId) {
          const sbResp = await fetch(
            `${sb.url}/rest/v1/korhaven_push_devices?device_id=eq.${encodeURIComponent(deviceId)}&select=device_id,timezone_offset,reminders,updated_at`,
            { headers: { 'apikey': sb.anonKey, 'Authorization': `Bearer ${authUser._token}` } }
          );
          if (sbResp.ok) {
            const rows = await sbResp.json().catch(() => []);
            if (Array.isArray(rows) && rows[0]) {
              ownRecord = {
                updatedAt: rows[0].updated_at,
                timezoneOffset: rows[0].timezone_offset,
                reminders: rows[0].reminders || []
              };
            }
          }
        }
        let lastCron = null;
        try {
          const hit = await caches.default.match(new Request('https://logs.korhaven.internal/last-cron'));
          if (hit) lastCron = await hit.json().catch(() => null);
        } catch (e) { }
        return jsonResponse({ ok: true, lastCron, device: ownRecord }, 200, request);
      }

      if (request.method === 'GET' && url.pathname === '/cron-debug') {
        const sb = getSupabaseConfig(env);
        let sbStatus = 0;
        let sbErr = '';
        let rowCount = 0;
        if (sb.serviceKey) {
          try {
            const testResp = await fetch(
              `${sb.url}/rest/v1/korhaven_push_devices?select=device_id,updated_at,sent_keys`,
              { headers: getServiceHeaders(sb.serviceKey) }
            );
            sbStatus = testResp.status;
            if (testResp.ok) {
              const rows = await testResp.json().catch(() => []);
              rowCount = Array.isArray(rows) ? rows.length : 0;
            } else {
              sbErr = (await testResp.text().catch(() => '')).slice(0, 160);
            }
          } catch (e) {
            sbErr = String(e && e.message || e);
          }
        }
        return jsonResponse({
          ok: sbStatus === 200,
          hasVapidPub: !!env.VAPID_PUBLIC_KEY,
          hasVapidPriv: !!env.VAPID_PRIVATE_KEY,
          hasServiceKey: !!sb.serviceKey,
          keyPrefix: sb.serviceKey ? sb.serviceKey.slice(0, 9) : '',
          sbStatus,
          rowCount,
          sbErr
        }, 200, request);
      }

      return jsonResponse({ ok: true, service: 'korhaven-push' }, 200, request);
    } catch (err) {
      return jsonResponse({ ok: false, error: String(err && err.message || err) }, 500, request);
    }
  },

  async scheduled(event, env) {
    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return;
    const sb = getSupabaseConfig(env);
    if (!sb.serviceKey) return;

    const listResp = await fetch(
      `${sb.url}/rest/v1/korhaven_push_devices?select=device_id,subscription,timezone_offset,reminders,sent_keys`,
      { headers: getServiceHeaders(sb.serviceKey) }
    );
    if (!listResp.ok) return;
    const rows = await listResp.json().catch(() => []);
    if (!Array.isArray(rows)) return;

    const debugDevices = [];

    for (const row of rows) {
      const devDebug = { key: row.device_id, clock: null, reminders: [], pushes: [], error: null };
      try {
        if (!row.subscription || !Array.isArray(row.reminders)) {
          devDebug.error = 'invalid_record';
          debugDevices.push(devDebug);
          continue;
        }

        const { todayStr, timeStr, nowMinutes, dayOfWeek } = getLocalClock(row.timezone_offset ?? -180);
        const sentKeys = {};
        for (const [k, v] of Object.entries(row.sent_keys || {})) {
          if (k.includes(`_${todayStr}_`) || k.startsWith('timer_2h_')) sentKeys[k] = v;
        }

        devDebug.clock = `${todayStr} ${timeStr} (d=${dayOfWeek})`;
        devDebug.reminders = row.reminders.map(r => `${r.kind}:${r.date || '*'}:${r.time}`);

        let dirty = false;
        let removed = false;
        for (const rem of row.reminders) {
          if (rem.kind === 'habit') {
            if (rem.doneToday === todayStr || rem.dismissedToday === todayStr) continue;
            if (rem.snoozeUntil && Date.now() < Number(rem.snoozeUntil)) continue;

            const days = (Array.isArray(rem.days) ? rem.days : [0, 1, 2, 3, 4, 5, 6]).map(Number);
            const targetMin = toMinutes(rem.time);
            const diff = nowMinutes - targetMin;
            if (!days.includes(dayOfWeek) || targetMin < 0 || diff < 0 || diff > 120) continue;
            // Dispara no horário exato e depois a cada 10 minutos (0, 10, 20, 30...) até concluir, dispensar ou adiar
            if ((diff % 10) !== 0) continue;
            const slot = Math.floor(diff / 10);
            const habitKey = rem.code || rem.id;
            const sentKey = `habit_${habitKey}_${todayStr}_${rem.time}_s${slot}`;
            if (sentKeys[sentKey]) continue;

            const variants = Array.isArray(rem.variants) && rem.variants.length > 0 ? rem.variants : null;
            const daySeed = Math.floor(Date.now() / 86400000);
            const picked = variants ? variants[(daySeed + slot) % variants.length] : { title: rem.title, body: rem.body };
            let titleTxt = picked.title || rem.title || `${rem.time} · ${rem.habitName || 'Hábito'}`;
            if (rem.time && !titleTxt.includes(rem.time)) titleTxt = `${rem.time} · ${titleTxt}`;
            const bodyTxt = picked.body || rem.body || '';

            const status = await sendWebPush(
              row.subscription,
              { title: titleTxt, body: bodyTxt, url: '#habits', tag: sentKey },
              env
            );
            devDebug.pushes.push({ kind: 'habit', code: habitKey, time: rem.time, status });
            if (status === 404 || status === 410) {
              await fetch(`${sb.url}/rest/v1/korhaven_push_devices?device_id=eq.${encodeURIComponent(row.device_id)}`, {
                method: 'DELETE',
                headers: getServiceHeaders(sb.serviceKey)
              });
              removed = true;
              break;
            }
            sentKeys[sentKey] = true;
            dirty = true;
          } else if (rem.kind === 'timer_milestone') {
            if (rem.state !== 'running' || !rem.startTime) continue;
            const elapsedMs = Date.now() - Number(rem.startTime) - Number(rem.totalPaused || 0);
            const block2h = Math.floor(elapsedMs / (2 * 3600000));
            if (block2h < 1 || block2h > 12) continue;
            const sentKey = `timer_2h_${rem.startTime}_b${block2h}`;
            if (sentKeys[sentKey]) continue;

            const totalHours = block2h * 2;
            const label = rem.sessionName || rem.category || 'Foco';
            const titleTxt = totalHours === 2
              ? `⏱️ 2h de foco em ${label}!`
              : `🔥 ${totalHours}h no cronômetro (${label})!`;
            const bodyTxt = totalHours === 2
              ? 'Mandando muito bem! Continue firme — e se já terminou, lembre-se de salvar o cronômetro.'
              : `Você já completou ${totalHours} horas seguidas! Lembre-se de pausar ou salvar quando encerrar.`;

            const status = await sendWebPush(
              row.subscription,
              { title: titleTxt, body: bodyTxt, url: '#timer', tag: sentKey },
              env
            );
            devDebug.pushes.push({ kind: 'timer_milestone', hours: totalHours, status });
            if (status === 404 || status === 410) {
              await fetch(`${sb.url}/rest/v1/korhaven_push_devices?device_id=eq.${encodeURIComponent(row.device_id)}`, {
                method: 'DELETE',
                headers: getServiceHeaders(sb.serviceKey)
              });
              removed = true;
              break;
            }
            sentKeys[sentKey] = true;
            dirty = true;
          } else if (rem.kind === 'note') {
            const targetMin = toMinutes(rem.time);
            const diff = nowMinutes - targetMin;
            if (rem.date !== todayStr || targetMin < 0 || diff < 0 || diff > 2) continue;
            const sentKey = `note_${rem.id}_${todayStr}_${rem.time}`;
            if (sentKeys[sentKey]) continue;

            const status = await sendWebPush(
              row.subscription,
              { title: rem.title, body: rem.body, url: `./#notes?noteId=${encodeURIComponent(rem.id)}`, tag: sentKey },
              env
            );
            devDebug.pushes.push({ kind: 'note', time: rem.time, status });
            if (status === 404 || status === 410) {
              await fetch(`${sb.url}/rest/v1/korhaven_push_devices?device_id=eq.${encodeURIComponent(row.device_id)}`, {
                method: 'DELETE',
                headers: getServiceHeaders(sb.serviceKey)
              });
              removed = true;
              break;
            }
            sentKeys[sentKey] = true;
            dirty = true;
          }
        }

        if (dirty && !removed) {
          await fetch(`${sb.url}/rest/v1/korhaven_push_devices?device_id=eq.${encodeURIComponent(row.device_id)}`, {
            method: 'PATCH',
            headers: getServiceHeaders(sb.serviceKey, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ sent_keys: sentKeys })
          });
        }
      } catch (err) {
        devDebug.error = String(err && err.message || err);
      }
      debugDevices.push(devDebug);
    }

    try {
      await caches.default.put(
        new Request('https://logs.korhaven.internal/last-cron'),
        new Response(JSON.stringify({
          at: Date.now(),
          deviceCount: rows.length,
          devices: debugDevices
        }), { headers: { 'Cache-Control': 'max-age=3600', 'Content-Type': 'application/json' } })
      );
    } catch (e) { }
  }
};
