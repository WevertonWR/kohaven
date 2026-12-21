/* ============================================================================
   KORHAVEN — Ponte WhatsApp Pessoal (Baileys) -> Antigravity ConversationService
   Conecta ao seu WhatsApp pessoal via QR Code (sem WhatsApp Business API),
   escuta um grupo específico (texto + áudio transcrito via Groq Whisper),
   envia o comando para o Antigravity e responde no mesmo grupo.
   ============================================================================ */

const fs = require('fs');
const path = require('path');
const pino = require('pino');
const qrcode = require('qrcode-terminal');
const QRCode = require('qrcode');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion
} = require('@whiskeysockets/baileys');

const CONFIG_PATH = path.join(__dirname, 'config.json');
const AUTH_DIR = path.join(__dirname, 'auth_info');
const BRAIN_ROOT = path.join(process.env.USERPROFILE || process.env.HOME || '', '.gemini', 'antigravity', 'brain');

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) {
    console.error('[Bridge] Crie whatsapp-bridge/config.json a partir de config.example.json antes de iniciar.');
    process.exit(1);
  }
  const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  return {
    groupName: String(cfg.groupName || '').trim(),
    groupJid: String(cfg.groupJid || '').trim(),
    allowedSenders: Array.isArray(cfg.allowedSenders) ? cfg.allowedSenders.map(s => String(s).replace(/\D/g, '')).filter(Boolean) : [],
    groqApiKey: String(cfg.groqApiKey || process.env.GROQ_API_KEY || '').trim(),
    model: String(cfg.model || 'pro').trim(),
    lsAddress: String(cfg.lsAddress || process.env.ANTIGRAVITY_LS_ADDRESS || '').trim(),
    csrfToken: String(cfg.csrfToken || process.env.ANTIGRAVITY_CSRF_TOKEN || '').trim(),
    projectId: String(cfg.projectId || process.env.ANTIGRAVITY_PROJECT_ID || '').trim()
  };
}

async function transcribeAudioWithGroq(buffer, groqApiKey) {
  if (!groqApiKey) throw new Error('groqApiKey não configurada no config.json para transcrever áudios.');
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: 'audio/ogg' }), 'audio.ogg');
  form.append('model', 'whisper-large-v3');
  form.append('language', 'pt');
  form.append('prompt', 'Korhaven, Haven, Raven, Finanças, Hábitos, Treino, Obsidian, GitHub, Cloudflare.');

  const resp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${groqApiKey}` },
    body: form
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Groq Whisper HTTP ${resp.status}: ${errText.slice(0, 140)}`);
  }
  const data = await resp.json();
  return String(data?.text || '').trim();
}

async function callAntigravity(method, body, cfg) {
  if (!cfg.lsAddress || !cfg.csrfToken) {
    throw new Error('lsAddress e csrfToken do Antigravity não definidos (configure no config.json ou rode via shell do Antigravity).');
  }
  const resp = await fetch(`http://${cfg.lsAddress}/product.v1.ConversationService/${method}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Connect-Protocol-Version': '1',
      'x-antigravity-csrf-token': cfg.csrfToken
    },
    body: JSON.stringify(body)
  });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    throw new Error(`Antigravity ${method} HTTP ${resp.status}: ${txt.slice(0, 180)}`);
  }
  return resp.json();
}

function readLatestAssistantReply(conversationId) {
  try {
    const transcriptPath = path.join(BRAIN_ROOT, conversationId, '.system_generated', 'logs', 'transcript.jsonl');
    if (!fs.existsSync(transcriptPath)) return '';
    const lines = fs.readFileSync(transcriptPath, 'utf8').trim().split('\n');
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        const entry = JSON.parse(lines[i]);
        const role = entry?.role || entry?.author || '';
        const txt = entry?.text || entry?.content || entry?.message || '';
        if (/model|assistant/i.test(String(role)) && String(txt).trim()) {
          return String(txt).trim();
        }
      } catch (e) {}
    }
  } catch (e) {}
  return '';
}

async function dispatchToAntigravity(promptText, cfg) {
  const payload = {
    title: `WhatsApp: ${promptText.slice(0, 40)}`,
    model: cfg.model || 'pro',
    tags: ['whatsapp-bridge'],
    prompt: [{ text: promptText }]
  };
  if (cfg.projectId) payload.projectId = cfg.projectId;

  const created = await callAntigravity('CreateConversation', payload, cfg);
  const convId = created?.conversation?.id;
  if (!convId) throw new Error('Falha ao criar conversa no Antigravity.');

  const deadline = Date.now() + 10 * 60 * 1000; // até 10 min por tarefa
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 3000));
    const cur = await callAntigravity('GetConversation', { conversationId: convId }, cfg);
    const runState = cur?.conversation?.state?.runState || '';
    if (runState === 'RUN_STATE_IDLE') {
      const reply = readLatestAssistantReply(convId) || cur?.conversation?.state?.summary || 'Tarefa concluída no Antigravity.';
      return reply.slice(0, 3500);
    }
  }
  return 'A tarefa ainda está em execução no Antigravity (tempo limite de espera no WhatsApp atingido).';
}

async function startBridge() {
  const cfg = loadConfig();
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'warn' }),
    printQRInTerminal: false,
    syncFullHistory: false
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      const localPng = path.join(__dirname, 'qr.png');
      const artifactPng = path.join(BRAIN_ROOT, '7aa9f538-6e30-47c5-90fd-5f589fc99618', 'whatsapp-qr.png');
      try {
        await QRCode.toFile(localPng, qr, { width: 440, margin: 3, color: { dark: '#000000', light: '#ffffff' } });
        if (fs.existsSync(path.dirname(artifactPng))) {
          fs.copyFileSync(localPng, artifactPng);
        }
        console.log('[Bridge] QR_PNG_READY:', localPng);
      } catch (e) {
        console.warn('[Bridge] Falha ao gerar QR PNG:', e.message);
      }
      console.log('\n[Bridge] Escaneie o QR Code no seu WhatsApp (Aparelhos Conectados):\n');
      qrcode.generate(qr, { small: true });
    }
    if (connection === 'open') {
      console.log('[Bridge] WhatsApp conectado! Escutando grupo:', cfg.groupJid || cfg.groupName || '(defina no config.json)');
      try {
        const groups = await sock.groupFetchAllParticipating();
        const entries = Object.values(groups || {});
        for (const g of entries) {
          if (g.id && g.subject) groupNameCache.set(g.id, g.subject);
        }
        const matched = cfg.groupJid
          ? entries.find(g => g.id === cfg.groupJid)
          : entries.find(g => g.subject?.toLowerCase() === cfg.groupName.toLowerCase());
        if (matched) {
          console.log(`[Bridge] Grupo alvo confirmado: "${matched.subject}" (${matched.id})`);
        } else {
          console.warn(`[Bridge] Grupo "${cfg.groupJid || cfg.groupName}" não encontrado! Grupos disponíveis:`, entries.map(g => `${g.subject} [${g.id}]`).join(' | '));
        }
      } catch (e) {
        console.warn('[Bridge] Erro ao listar grupos:', e?.message || e);
      }
    } else if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = code !== DisconnectReason.loggedOut;
      console.warn(`[Bridge] Conexão encerrada (código ${code}). Reconectando: ${shouldReconnect}`);
      if (shouldReconnect) setTimeout(startBridge, 4000);
    }
  });

  const groupNameCache = new Map();
  const processedIds = new Set();
  const sentByBridgeIds = new Set();
  const pendingImagesByGroup = new Map();
  const INBOX_DIR = path.join(__dirname, 'inbox');
  if (!fs.existsSync(INBOX_DIR)) fs.mkdirSync(INBOX_DIR, { recursive: true });

  const sendReply = async (jid, content, quoted) => {
    const res = await sock.sendMessage(jid, content, quoted ? { quoted } : undefined);
    if (res?.key?.id) sentByBridgeIds.add(res.key.id);
    return res;
  };

  const unwrapMessage = (m) => {
    if (!m) return null;
    return (
      m.ephemeralMessage?.message ||
      m.viewOnceMessage?.message ||
      m.viewOnceMessageV2?.message ||
      m.documentWithCaptionMessage?.message ||
      m
    );
  };

  const consumePendingImages = (jid) => {
    const list = pendingImagesByGroup.get(jid) || [];
    const fresh = list.filter((item) => Date.now() - item.ts < 120000);
    if (fresh.length > 0) pendingImagesByGroup.delete(jid);
    return fresh;
  };

  const runCommandWithImages = async (remoteJid, commandText, quotedMsg, explicitImages = []) => {
    const attached = [...explicitImages, ...consumePendingImages(remoteJid)];
    let finalPrompt = String(commandText || '').trim();
    if (attached.length > 0) {
      const imgList = attached.map((img, i) => `Imagem ${i + 1}: ${img.path}`).join('\n');
      finalPrompt = `${imgList}\n\nPedido do usuário: ${finalPrompt || 'Analise a(s) imagem(ns) enviada(s) e execute o que for necessário.'}`;
    }
    if (!finalPrompt) return;
    const reply = await dispatchToAntigravity(finalPrompt, cfg);
    await sendReply(remoteJid, { text: `✅ ${reply}` }, quotedMsg);
  };

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify' && type !== 'append') return;
    for (const msg of messages) {
      try {
        const inner = unwrapMessage(msg?.message);
        if (!inner) continue;
        const msgId = msg.key?.id;
        if (!msgId || processedIds.has(msgId) || sentByBridgeIds.has(msgId)) continue;

        // Evita reprocessar histórico antigo em eventos 'append' de sincronização
        const tsSec = Number(msg.messageTimestamp || 0);
        if (type === 'append' && tsSec > 0 && (Date.now() / 1000 - tsSec) > 120) continue;

        processedIds.add(msgId);

        const remoteJid = msg.key?.remoteJid || '';
        if (!remoteJid.endsWith('@g.us')) continue; // Apenas grupos

        // Confere se é o grupo configurado
        let gName = groupNameCache.get(remoteJid) || '';
        if (cfg.groupJid) {
          if (remoteJid !== cfg.groupJid) continue;
        } else if (cfg.groupName) {
          if (!gName) {
            const meta = await sock.groupMetadata(remoteJid).catch(() => null);
            gName = meta?.subject || '';
            if (gName) groupNameCache.set(remoteJid, gName);
          }
          if (gName.toLowerCase() !== cfg.groupName.toLowerCase()) continue;
        } else {
          continue;
        }

        // Filtro de remetentes: aceita sempre o próprio dono (fromMe), ou números em allowedSenders
        if (!msg.key?.fromMe && cfg.allowedSenders.length > 0) {
          const senderNum = String(msg.key?.participant || '').split('@')[0].replace(/\D/g, '');
          if (!cfg.allowedSenders.includes(senderNum)) continue;
        }

        const msgKeys = Object.keys(inner).join(',');
        console.log(`[Bridge] Mensagem no grupo "${gName || cfg.groupName}" (type=${type}, fromMe=${Boolean(msg.key?.fromMe)}, keys=${msgKeys})`);

        let commandText =
          inner.conversation ||
          inner.extendedTextMessage?.text ||
          inner.imageMessage?.caption ||
          '';

        // Ignora mensagens de status enviadas pela própria ponte
        if (/^(⚙️|🎙️|📝|✅|❌|🖼️)\s/.test(commandText.trim())) continue;

        // Suporte a imagem enviada no grupo (com ou sem legenda)
        if (inner.imageMessage) {
          const imgBuf = await downloadMediaMessage(msg, 'buffer', {});
          const imgPath = path.join(INBOX_DIR, `img-${Date.now()}.jpg`);
          fs.writeFileSync(imgPath, imgBuf);
          console.log(`[Bridge] Imagem salva em: ${imgPath}`);

          if (commandText.trim()) {
            await sendReply(remoteJid, { text: '🖼️ Recebi a imagem e o texto! Executando no Antigravity...' }, msg);
            await runCommandWithImages(remoteJid, commandText, msg, [{ path: imgPath, ts: Date.now() }]);
          } else {
            const list = pendingImagesByGroup.get(remoteJid) || [];
            list.push({ path: imgPath, ts: Date.now() });
            pendingImagesByGroup.set(remoteJid, list);
            await sendReply(remoteJid, { text: '🖼️ Imagem recebida! Aguardando áudio/texto (ou executando em instantes)...' }, msg);
            setTimeout(() => {
              const stillPending = pendingImagesByGroup.get(remoteJid);
              if (stillPending && stillPending.some((x) => x.path === imgPath)) {
                runCommandWithImages(remoteJid, '', msg).catch((err) => {
                  console.error('[Bridge] Erro ao executar imagem pendente:', err);
                });
              }
            }, 8000);
          }
          continue;
        }

        // Suporte a áudio do WhatsApp (.ogg)
        if (!commandText && inner.audioMessage) {
          await sendReply(remoteJid, { text: '🎙️ Ouvindo áudio...' }, msg);
          const audioBuf = await downloadMediaMessage(msg, 'buffer', {});
          commandText = await transcribeAudioWithGroq(audioBuf, cfg.groqApiKey);
          if (commandText) {
            await sendReply(remoteJid, { text: `📝 Entendi: "${commandText}"\n⚙️ Executando no Antigravity...` });
          }
        } else if (commandText) {
          await sendReply(remoteJid, { text: '⚙️ Recebido! Executando no Antigravity...' }, msg);
        }

        commandText = String(commandText || '').trim();
        if (!commandText) continue;

        await runCommandWithImages(remoteJid, commandText, msg);
      } catch (err) {
        console.error('[Bridge] Erro ao processar mensagem:', err);
        const remoteJid = msg?.key?.remoteJid;
        if (remoteJid) {
          await sendReply(remoteJid, { text: `❌ Erro: ${err?.message || err}` }, msg).catch(() => {});
        }
      }
    }
  });
}

startBridge().catch((e) => {
  console.error('[Bridge Fatal]', e);
  process.exit(1);
});
