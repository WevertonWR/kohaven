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

function readTranscriptEntries(conversationId, full = false) {
  try {
    const file = full ? 'transcript_full.jsonl' : 'transcript.jsonl';
    const transcriptPath = path.join(BRAIN_ROOT, conversationId, '.system_generated', 'logs', file);
    if (!fs.existsSync(transcriptPath)) return [];
    const lines = fs.readFileSync(transcriptPath, 'utf8').trim().split('\n').filter(Boolean);
    const out = [];
    for (const l of lines) {
      try { out.push(JSON.parse(l)); } catch (e) {}
    }
    return out;
  } catch (e) {
    return [];
  }
}

function readLatestAssistantReply(conversationId) {
  const entries = readTranscriptEntries(conversationId, false);
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    const role = entry?.source || entry?.role || entry?.author || '';
    if (!/model|assistant/i.test(String(role))) continue;
    if (entry?.type && entry.type !== 'PLANNER_RESPONSE') continue;
    let txt = entry?.content || entry?.text || entry?.message || '';
    if (Array.isArray(entry?.truncated_fields) && entry.truncated_fields.includes('content')) {
      const fullEntries = readTranscriptEntries(conversationId, true);
      const match = fullEntries.find((f) => f.step_index === entry.step_index);
      if (match?.content) txt = match.content;
    }
    if (String(txt).trim()) return String(txt).trim();
  }
  return '';
}

function formatProgressUpdates(entries, afterStep, editedFiles) {
  const milestones = [];
  let maxStep = afterStep;
  for (const entry of entries) {
    const idx = Number(entry?.step_index || 0);
    if (idx <= afterStep) continue;
    if (idx > maxStep) maxStep = idx;

    if (entry?.type !== 'PLANNER_RESPONSE') continue;
    const calls = Array.isArray(entry?.tool_calls) ? entry.tool_calls : [];
    const textNote = String(entry?.content || '').trim();
    if (textNote && calls.length > 0) {
      milestones.push(`💬 ${textNote.slice(0, 600)}`);
    }
    for (const tc of calls) {
      const name = tc?.name || '';
      const args = tc?.args || {};
      if (name === 'update_steps' && Array.isArray(args.steps)) {
        const icon = { done: '✅', in_progress: '🔄', pending: '⏳', skipped: '⏭️', failed: '❌' };
        const lines = args.steps.map((s) => `${icon[s.status] || '•'} ${s.title}`);
        milestones.push(`📋 *Etapas:*\n${lines.join('\n')}`);
      } else if (name === 'update_focus' && args.focus) {
        milestones.push(`🔄 ${args.focus}`);
      } else if ((name === 'edit_file' || name === 'write_file') && args.Path) {
        const base = path.basename(String(args.Path));
        editedFiles.add(base);
        milestones.push(`✏️ Alterando \`${base}\``);
      } else if (name === 'read_file' && args.Path) {
        milestones.push(`📖 Analisando \`${path.basename(String(args.Path))}\``);
      } else if (name === 'search_web' && args.query) {
        milestones.push(`🌐 Pesquisando: "${String(args.query).slice(0, 60)}"`);
      } else if (name === 'invoke_subagent' && args.Role) {
        milestones.push(`🤖 Acionando: ${args.Role}`);
      } else if (name === 'run_command' && args.toolSummary) {
        milestones.push(`🛠️ ${args.toolSummary}`);
      }
    }
  }
  return { maxStep, milestones };
}

let lastBridgeConvId = '';

async function getLatestBridgeConversation(cfg) {
  if (lastBridgeConvId) {
    try {
      const cur = await callAntigravity('GetConversation', { conversationId: lastBridgeConvId }, cfg);
      const conv = cur?.conversation || cur;
      if (conv?.id) return conv;
    } catch (e) {}
  }
  const res = await callAntigravity('ListConversations', { pageSize: 15 }, cfg);
  const list = Array.isArray(res?.conversations) ? res.conversations : [];
  const bridgeConv = list.find((c) => Array.isArray(c?.metadata?.tags) && c.metadata.tags.includes('whatsapp-bridge'));
  return bridgeConv || list[0] || null;
}

function inspectTranscriptProgress(convId) {
  const entries = readTranscriptEntries(convId, false);
  let latestSteps = null;
  let latestFocus = '';
  let lastAction = '';
  const editedFiles = new Set();

  for (const entry of entries) {
    if (entry?.type !== 'PLANNER_RESPONSE') continue;
    const calls = Array.isArray(entry?.tool_calls) ? entry.tool_calls : [];
    for (const tc of calls) {
      const name = tc?.name || '';
      const args = tc?.args || {};
      if (name === 'update_steps' && Array.isArray(args.steps)) {
        latestSteps = args.steps;
      } else if (name === 'update_focus' && args.focus) {
        latestFocus = args.focus;
      } else if ((name === 'edit_file' || name === 'write_file') && args.Path) {
        const base = path.basename(String(args.Path));
        editedFiles.add(base);
        lastAction = `Alterou ${base}`;
      } else if (name === 'run_command' && args.toolSummary) {
        lastAction = args.toolSummary;
      }
    }
  }
  return { latestSteps, latestFocus, lastAction, editedFiles: [...editedFiles], totalSteps: entries.length };
}

function getRecentGitCommits(limit = 4) {
  try {
    const { execSync } = require('child_process');
    const repoDir = path.resolve(__dirname, '..');
    const gitExe = fs.existsSync('C:\\Users\\eg511\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Git.MinGit_Microsoft.Winget.Source_8wekyb3d8bbwe\\cmd\\git.exe')
      ? '"C:\\Users\\eg511\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Git.MinGit_Microsoft.Winget.Source_8wekyb3d8bbwe\\cmd\\git.exe"'
      : 'git';
    return execSync(`${gitExe} log -n ${limit} --oneline`, { cwd: repoDir, encoding: 'utf8', timeout: 4000 }).trim();
  } catch (e) {
    return '';
  }
}

const CHAT_HISTORY_PATH = path.join(__dirname, 'chat-history.json');

function loadChatHistory() {
  try {
    if (!fs.existsSync(CHAT_HISTORY_PATH)) return [];
    const arr = JSON.parse(fs.readFileSync(CHAT_HISTORY_PATH, 'utf8'));
    return Array.isArray(arr) ? arr.slice(-6) : [];
  } catch (e) {
    return [];
  }
}

function saveChatTurn(userMsg, assistantMsg) {
  try {
    const history = loadChatHistory();
    history.push({
      ts: new Date().toISOString(),
      user: String(userMsg || '').slice(0, 500),
      assistant: String(assistantMsg || '').slice(0, 700)
    });
    fs.writeFileSync(CHAT_HISTORY_PATH, JSON.stringify(history.slice(-6), null, 2));
  } catch (e) {}
}

async function handleSlashCommand(rawText, cfg) {
  const norm = String(rawText || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const cmd = norm.split(/\s+/)[0];

  if (cmd === '/novo' || cmd === '/limpar') {
    try { if (fs.existsSync(CHAT_HISTORY_PATH)) fs.unlinkSync(CHAT_HISTORY_PATH); } catch (e) {}
    return '🧹 Memória recente do chat no WhatsApp limpa! Pode mandar o novo assunto.';
  }

  if (cmd === '/ajuda' || cmd === '/comandos' || cmd === '/help') {
    return (
      'ℹ️ *Comandos disponíveis no WhatsApp:*\n\n' +
      '• */progresso* (ou `/status`) — Mostra se a tarefa atual está rodando ou concluída, foco atual, etapas e arquivos alterados.\n' +
      '• */atualizacao* (ou `/atualizacoes`) — Mostra o resumo do que foi atualizado na última tarefa, arquivos alterados e commits recentes.\n' +
      '• */novo* (ou `/limpar`) — Limpa o histórico recente da conversa no WhatsApp para começar um assunto do zero.\n' +
      '• */ajuda* — Lista os comandos disponíveis.'
    );
  }

  if (cmd === '/progresso' || cmd === '/status') {
    const conv = await getLatestBridgeConversation(cfg);
    if (!conv?.id) return '📊 Nenhuma tarefa encontrada no Antigravity ainda.';
    const fresh = await callAntigravity('GetConversation', { conversationId: conv.id }, cfg).catch(() => conv);
    const c = fresh?.conversation || fresh;
    const runState = c?.state?.runState || '';
    const isRunning = runState === 'RUN_STATE_RUNNING';
    const stateLabel = isRunning ? '🔄 *Em execução*' : (runState === 'RUN_STATE_IDLE' ? '✅ *Concluída*' : `ℹ️ *${runState || 'Desconhecido'}*`);
    const title = c?.annotations?.title || c?.state?.summary || conv.id;
    const info = inspectTranscriptProgress(conv.id);

    const parts = [
      `📊 *Progresso da Tarefa*`,
      `*Status:* ${stateLabel}`,
      `*Tarefa:* ${String(title).slice(0, 90)}`
    ];
    if (info.latestFocus) parts.push(`*Foco atual:* ${info.latestFocus}`);
    if (info.lastAction) parts.push(`*Última ação:* ${info.lastAction}`);
    if (Array.isArray(info.latestSteps) && info.latestSteps.length > 0) {
      const icon = { done: '✅', in_progress: '🔄', pending: '⏳', skipped: '⏭️', failed: '❌' };
      parts.push(`*Etapas:*\n${info.latestSteps.map(s => `${icon[s.status] || '•'} ${s.title}`).join('\n')}`);
    }
    if (info.editedFiles.length > 0) {
      parts.push(`*Arquivos mexidos:* ${info.editedFiles.join(', ')}`);
    }
    parts.push(`*Passos registrados:* ${info.totalSteps}`);
    return parts.join('\n\n').slice(0, 3500);
  }

  if (cmd === '/atualizacao' || cmd === '/atualizacoes' || cmd === '/resumo') {
    const conv = await getLatestBridgeConversation(cfg);
    const parts = [`📦 *Atualizações Recentes*`];
    if (conv?.id) {
      const info = inspectTranscriptProgress(conv.id);
      const reply = readLatestAssistantReply(conv.id);
      if (info.editedFiles.length > 0) {
        parts.push(`*Arquivos alterados na tarefa:*\n${info.editedFiles.map(f => `• ${f}`).join('\n')}`);
      }
      if (reply) {
        parts.push(`*Resumo da última resposta:*\n${reply.slice(0, 1800)}`);
      } else {
        parts.push(`*Status:* Tarefa ainda em andamento ou sem resumo final.`);
      }
    }
    const commits = getRecentGitCommits(4);
    if (commits) {
      parts.push(`*Últimos commits no Git:*\n${commits}`);
    }
    return parts.join('\n\n').slice(0, 3500);
  }

  return null;
}

async function dispatchToAntigravity(promptText, cfg, onProgress) {
  const history = loadChatHistory();
  const contextBlock = history.length > 0
    ? `[Contexto recente da conversa no WhatsApp — use para manter continuidade quando o usuário fizer perguntas de acompanhamento]\n` +
      history.map((h, i) => `(${i + 1}) Usuário: ${h.user}\nAntigravity: ${h.assistant}`).join('\n\n') +
      `\n\n[Mensagem atual do usuário via WhatsApp]\n`
    : '';
  const whatsappStyleHint = `[Modo WhatsApp: o usuário está acompanhando pelo celular no grupo Kohaven comando. Responda sempre em português natural e direto, e em tarefas com vários passos vá comentando brevemente o que está encontrando/fazendo entre as etapas.]\n\n`;
  const fullPrompt = `${whatsappStyleHint}${contextBlock}${promptText}`;

  const payload = {
    title: `WhatsApp: ${promptText.slice(0, 40)}`,
    model: cfg.model || 'pro',
    tags: ['whatsapp-bridge'],
    prompt: [{ text: fullPrompt }]
  };
  if (cfg.projectId) payload.projectId = cfg.projectId;

  const created = await callAntigravity('CreateConversation', payload, cfg);
  const convId = created?.conversation?.id || created?.id;
  if (!convId) throw new Error('Falha ao criar conversa no Antigravity.');
  lastBridgeConvId = convId;

  let lastStep = -1;
  let lastNotifyAt = Date.now();
  let pendingNotes = [];
  const editedFiles = new Set();

  const deadline = Date.now() + 10 * 60 * 1000; // até 10 min por tarefa
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 2500));
    const cur = await callAntigravity('GetConversation', { conversationId: convId }, cfg);
    const conv = cur?.conversation || cur;
    const runState = conv?.state?.runState || '';

    const entries = readTranscriptEntries(convId, false);
    const { maxStep, milestones } = formatProgressUpdates(entries, lastStep, editedFiles);
    lastStep = maxStep;
    if (milestones.length > 0) pendingNotes.push(...milestones);

    if (onProgress && runState !== 'RUN_STATE_IDLE') {
      if (pendingNotes.length > 0 && Date.now() - lastNotifyAt >= 5000) {
        const unique = [...new Set(pendingNotes)].slice(-6);
        pendingNotes = [];
        lastNotifyAt = Date.now();
        await onProgress(unique.join('\n')).catch(() => {});
      } else if (Date.now() - lastNotifyAt >= 20000) {
        lastNotifyAt = Date.now();
        await onProgress('⏳ Ainda trabalhando na sua tarefa...').catch(() => {});
      }
    }

    if (runState === 'RUN_STATE_IDLE') {
      const reply = readLatestAssistantReply(convId) || conv?.state?.summary || 'Tarefa concluída no Antigravity.';
      saveChatTurn(promptText, reply);
      const filesFooter = editedFiles.size > 0 ? `\n\n📁 *Arquivos alterados:* ${[...editedFiles].join(', ')}` : '';
      return `${reply}${filesFooter}`.slice(0, 3800);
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
    const reply = await dispatchToAntigravity(finalPrompt, cfg, async (progressText) => {
      await sendReply(remoteJid, { text: progressText });
    });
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
        if (/^(⚙️|🎙️|📝|✅|❌|🖼️|📋|🔄|✏️|🛠️|📊|📦|ℹ️|💬|📖|🌐|🤖|⏳)\s/.test(commandText.trim())) continue;

        // Comandos de barra (/progresso, /atualizacao, /ajuda) respondem direto sem abrir nova tarefa
        if (commandText.trim().startsWith('/')) {
          const slashReply = await handleSlashCommand(commandText, cfg);
          if (slashReply) {
            await sendReply(remoteJid, { text: slashReply }, msg);
            continue;
          }
        }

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

process.on('unhandledRejection', (err) => {
  console.warn('[Bridge unhandledRejection]', err?.message || err);
});

process.on('uncaughtException', (err) => {
  console.warn('[Bridge uncaughtException]', err?.message || err);
});

startBridge().catch((e) => {
  console.error('[Bridge Fatal]', e);
  process.exit(1);
});
