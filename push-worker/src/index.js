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
    return (user && user.id) ? user : null;
  } catch (e) {
    return null;
  }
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
  if (!env.KORHAVEN_PUSH_KV) return;
  try {
    const existing = await env.KORHAVEN_PUSH_KV.get('meta:logs', { type: 'json' });
    const list = Array.isArray(existing) ? existing : [];
    list.push({
      ts: new Date().toISOString(),
      level,
      category,
      message,
      detail
    });
    await env.KORHAVEN_PUSH_KV.put('meta:logs', JSON.stringify(list.slice(-80)));
  } catch (e) { }
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: getCorsHeaders(request) });
    }

    try {
      const url = new URL(request.url);
      let authUser = null;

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
      const protectedRoutes = ['/search', '/sync', '/test', '/logs', '/status'];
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

        if (request.method === 'GET' && url.pathname === '/search') {
          const rl = await checkRateLimit(request, `search:${user.id}`, 30, 60);
          if (rl.limited) return jsonResponse({ ok: false, error: 'Rate limit excedido em /search.' }, 429, request, { 'Retry-After': String(rl.retryAfter) });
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

      if (request.method === 'GET' && url.pathname === '/search') {
        const q = (url.searchParams.get('q') || '').trim();
        if (!q) return jsonResponse({ ok: false, error: 'Parâmetro q obrigatório.' }, 400, request);
        const decodeXml = (s) => String(s || '')
          .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
          .replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

        const newsPromise = fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`, {
          headers: { 'User-Agent': 'Mozilla/5.0' }
        }).then(r => r.text()).then(xml => {
          const out = [];
          const itemRe = /<item>([\s\S]*?)<\/item>/gi;
          let m;
          while ((m = itemRe.exec(xml)) !== null && out.length < 6) {
            const block = m[1];
            const title = decodeXml((block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
            const pubDate = decodeXml((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1]);
            if (title) out.push({ title, pubDate });
          }
          return out;
        }).catch(() => []);

        const ddgPromise = fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
        }).then(r => r.text()).then(html => {
          const out = [];
          const titleRe = /class="result__a"[^>]*>([\s\S]*?)<\/a>/gi;
          const snipRe = /class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
          const titles = [];
          const snips = [];
          let m;
          while ((m = titleRe.exec(html)) !== null && titles.length < 5) titles.push(decodeXml(m[1]));
          while ((m = snipRe.exec(html)) !== null && snips.length < 5) snips.push(decodeXml(m[1]));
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
        if (!body.deviceId || !body.subscription || !body.subscription.endpoint) {
          return jsonResponse({ error: 'deviceId e subscription são obrigatórios.' }, 400, request);
        }
        const userId = authUser.id;
        const key = `device:${body.deviceId}`;
        const existing = await env.KORHAVEN_PUSH_KV.get(key, { type: 'json' });
        if (existing && existing.userId && existing.userId !== userId) {
          return jsonResponse({ error: 'Acesso negado a este dispositivo.' }, 403, request);
        }
        const record = {
          userId,
          deviceId: body.deviceId,
          subscription: body.subscription,
          timezoneOffset: Number.isFinite(body.timezoneOffset) ? body.timezoneOffset : -180,
          reminders: Array.isArray(body.reminders) ? body.reminders : [],
          sentKeys: (existing && existing.sentKeys) ? existing.sentKeys : {},
          updatedAt: Date.now()
        };
        await env.KORHAVEN_PUSH_KV.put(key, JSON.stringify(record));
        await appendServerLog(env, 'success', 'push', `Sync recebido (${record.reminders.length} lembretes)`, { deviceId: body.deviceId });
        return jsonResponse({ ok: true, count: record.reminders.length }, 200, request);
      }

      if (request.method === 'POST' && url.pathname === '/test') {
        const body = parsedPostBody || await request.json();
        if (!body.subscription || !body.subscription.endpoint) {
          return jsonResponse({ error: 'subscription obrigatória.' }, 400, request);
        }
        const status = await sendWebPush(
          body.subscription,
          {
            title: '⚡ Korhaven Push Conectado!',
            body: 'Notificações em segundo plano ativas — vai tocar mesmo com o app fechado!',
            url: './'
          },
          env
        );
        await appendServerLog(env, status >= 200 && status < 300 ? 'success' : 'error', 'push', `Push de teste -> HTTP ${status}`);
        return jsonResponse({ ok: status >= 200 && status < 300, status }, 200, request);
      }

      if (request.method === 'GET' && url.pathname === '/logs') {
        const logs = await env.KORHAVEN_PUSH_KV.get('meta:logs', { type: 'json' });
        return jsonResponse({ ok: true, logs: Array.isArray(logs) ? logs : [] }, 200, request);
      }

      if (request.method === 'GET' && url.pathname === '/status') {
        const deviceId = url.searchParams.get('deviceId') || '';
        const lastCron = await env.KORHAVEN_PUSH_KV.get('meta:last_cron', { type: 'json' });
        const record = deviceId
          ? await env.KORHAVEN_PUSH_KV.get(`device:${deviceId}`, { type: 'json' })
          : null;
        const ownRecord = (record && (!record.userId || record.userId === authUser.id)) ? record : null;
        return jsonResponse({
          ok: true,
          lastCron,
          device: ownRecord ? {
            updatedAt: ownRecord.updatedAt,
            timezoneOffset: ownRecord.timezoneOffset,
            reminders: ownRecord.reminders || []
          } : null
        }, 200, request);
      }

      return jsonResponse({ ok: true, service: 'korhaven-push' }, 200, request);
    } catch (err) {
      return jsonResponse({ ok: false, error: String(err && err.message || err) }, 500, request);
    }
  },

  async scheduled(event, env) {
    if (!env.KORHAVEN_PUSH_KV || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return;

    const list = await env.KORHAVEN_PUSH_KV.list({ prefix: 'device:' });
    const debugDevices = [];

    for (const item of list.keys) {
      const devDebug = { key: item.name, clock: null, reminders: [], pushes: [], error: null };
      try {
        const record = await env.KORHAVEN_PUSH_KV.get(item.name, { type: 'json' });
        if (!record || !record.subscription || !Array.isArray(record.reminders)) {
          devDebug.error = 'invalid_record';
          debugDevices.push(devDebug);
          continue;
        }

        const { todayStr, timeStr, nowMinutes, dayOfWeek } = getLocalClock(record.timezoneOffset ?? -180);
        const sentKeys = {};
        for (const [k, v] of Object.entries(record.sentKeys || {})) {
          if (k.includes(`_${todayStr}_`)) sentKeys[k] = v;
        }

        devDebug.clock = `${todayStr} ${timeStr} (d=${dayOfWeek})`;
        devDebug.reminders = record.reminders.map(r => `${r.kind}:${r.date || '*'}:${r.time}`);

        let dirty = false;
        for (const rem of record.reminders) {
          if (rem.kind === 'habit') {
            const days = Array.isArray(rem.days) ? rem.days : [0, 1, 2, 3, 4, 5, 6];
            const targetMin = toMinutes(rem.time);
            const diff = nowMinutes - targetMin;
            if (!days.includes(dayOfWeek) || targetMin < 0 || diff < 0 || diff > 2) continue;
            const sentKey = `habit_${rem.id}_${todayStr}_${rem.time}`;
            if (sentKeys[sentKey]) continue;

            const status = await sendWebPush(
              record.subscription,
              { title: rem.title, body: rem.body, url: '#habits' },
              env
            );
            devDebug.pushes.push({ kind: 'habit', time: rem.time, status });
            if (status === 404 || status === 410) {
              await env.KORHAVEN_PUSH_KV.delete(item.name);
              dirty = false;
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
              record.subscription,
              { title: rem.title, body: rem.body, url: `./#notes?noteId=${encodeURIComponent(rem.id)}` },
              env
            );
            devDebug.pushes.push({ kind: 'note', time: rem.time, status });
            if (status === 404 || status === 410) {
              await env.KORHAVEN_PUSH_KV.delete(item.name);
              dirty = false;
              break;
            }
            sentKeys[sentKey] = true;
            dirty = true;
          }
        }

        if (dirty) {
          record.sentKeys = sentKeys;
          await env.KORHAVEN_PUSH_KV.put(item.name, JSON.stringify(record));
        }
      } catch (err) {
        devDebug.error = String(err && err.message || err);
      }
      debugDevices.push(devDebug);
    }

    // Só grava meta:last_cron quando disparar push, houver erro ou a cada 30 min (evita estourar limite diário de 1.000 writes do KV grátis)
    const hadActivity = debugDevices.some(d => (d.pushes && d.pushes.length > 0) || d.error);
    const isCheckpointMin = (new Date().getUTCMinutes() % 30) === 0;
    if (hadActivity || isCheckpointMin) {
      try {
        await env.KORHAVEN_PUSH_KV.put('meta:last_cron', JSON.stringify({
          at: Date.now(),
          deviceCount: list.keys.length,
          devices: debugDevices
        }));
      } catch (e) {}
    }
  }
};
