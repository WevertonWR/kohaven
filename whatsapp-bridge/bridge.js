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
const QUEUE_PATH = path.join(__dirname, 'pending-queue.json');
const PID_PATH = path.join(__dirname, 'bridge.pid');
const BRAIN_ROOT = path.join(process.env.USERPROFILE || process.env.HOME || '', '.gemini', 'antigravity', 'brain');

function ensureSingleInstance() {
  try {
    if (fs.existsSync(PID_PATH)) {
      const oldPid = Number(fs.readFileSync(PID_PATH, 'utf8').trim());
      if (oldPid && oldPid !== process.pid) {
        try {
          process.kill(oldPid, 'SIGTERM');
          console.log(`[Bridge] Instância anterior encerrada (PID ${oldPid}).`);
        } catch (e) {}
      }
    }
    fs.writeFileSync(PID_PATH, String(process.pid));
  } catch (e) {}
}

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

async function transcribeAudioWithGroq(buffer, groqApiKey, mimeType = 'audio/ogg', filename = 'audio.ogg') {
  if (!groqApiKey) throw new Error('groqApiKey não configurada no config.json para transcrever áudios.');
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), filename);
  form.append('model', 'whisper-large-v3');
  form.append('language', 'pt');
  form.append('prompt', 'Korhaven, Haven, Raven, Antigravity, Groq, Whisper, WhatsApp, Cronômetro, Finanças, Hábitos, Treino, Medalhas, Obsidian, GitHub, Cloudflare, /executar, /fila, /cancelar, print, prints, iPhone.');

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

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function getAudioExtAndMime(audioMessage) {
  const raw = String(audioMessage?.mimetype || '').toLowerCase();
  if (raw.includes('mp4') || raw.includes('m4a') || raw.includes('aac')) return { ext: '.m4a', mimeType: 'audio/mp4' };
  if (raw.includes('mpeg') || raw.includes('mp3')) return { ext: '.mp3', mimeType: 'audio/mpeg' };
  if (raw.includes('wav')) return { ext: '.wav', mimeType: 'audio/wav' };
  if (raw.includes('webm')) return { ext: '.webm', mimeType: 'audio/webm' };
  return { ext: '.ogg', mimeType: 'audio/ogg' };
}

function loadPendingQueueMap() {
  try {
    if (!fs.existsSync(QUEUE_PATH)) return new Map();
    const obj = JSON.parse(fs.readFileSync(QUEUE_PATH, 'utf8'));
    if (!obj || typeof obj !== 'object') return new Map();
    const map = new Map();
    for (const [jid, items] of Object.entries(obj)) {
      if (Array.isArray(items) && items.length > 0) map.set(jid, items);
    }
    return map;
  } catch (e) {
    return new Map();
  }
}

function savePendingQueueMap(map) {
  try {
    const obj = {};
    for (const [jid, items] of map.entries()) {
      if (Array.isArray(items) && items.length > 0) obj[jid] = items;
    }
    fs.writeFileSync(QUEUE_PATH, JSON.stringify(obj, null, 2));
  } catch (e) {
    console.warn('[Bridge] Falha ao salvar fila pendente:', e?.message || e);
  }
}

function formatQueueSummary(items) {
  if (!Array.isArray(items) || items.length === 0) return '_(fila vazia)_';
  return items.map((item, i) => {
    const n = i + 1;
    if (item.kind === 'image') {
      const cap = item.text ? ` — legenda: "${String(item.text).slice(0, 70)}"` : '';
      return `${n}. 🖼️ Imagem${cap}`;
    }
    if (item.kind === 'audio') {
      const dur = item.seconds ? ` (${formatDuration(item.seconds)})` : '';
      const tr = item.transcript ? ` — "${String(item.transcript).slice(0, 70)}"` : ' (será interpretado no /executar)';
      return `${n}. 🎙️ Áudio${dur}${tr}`;
    }
    return `${n}. 📝 Texto: "${String(item.text || '').slice(0, 90)}"`;
  }).join('\n');
}

function parseSlashCommand(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed.startsWith('/')) return null;
  const match = trimmed.match(/^(\/[a-zA-ZÀ-ÿ0-9_-]+)(?:\s+([\s\S]*))?$/);
  if (!match) return null;
  const cmd = match[1].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const rest = String(match[2] || '').trim();
  return { cmd, rest };
}

async function handleSlashCommand(cmd, cfg) {
  if (cmd === '/novo' || cmd === '/limpar') {
    try { if (fs.existsSync(CHAT_HISTORY_PATH)) fs.unlinkSync(CHAT_HISTORY_PATH); } catch (e) {}
    return '🧹 Memória recente do chat no WhatsApp limpa! (Para limpar itens da fila pendente, use */cancelar*.)';
  }

  if (cmd === '/ajuda' || cmd === '/comandos' || cmd === '/help') {
    return (
      'ℹ️ *Comandos disponíveis no WhatsApp:*\n\n' +
      '• */executar* — Começa a tarefa juntando tudo o que está na fila (textos, imagens e áudios interpretados na hora). Aceita texto extra: `/executar foco no mobile`.\n' +
      '• */fila* — Mostra os itens salvos aguardando `/executar`.\n' +
      '• */cancelar* (ou `/limparfila`, `/descartar`) — Descarta a fila atual para começar de novo.\n' +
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

async function dispatchToAntigravity(promptText, cfg, onProgress, onStarted, titleHint = '') {
  const history = loadChatHistory();
  const contextBlock = history.length > 0
    ? `[Contexto recente da conversa no WhatsApp — use para manter continuidade quando o usuário fizer perguntas de acompanhamento]\n` +
      history.map((h, i) => `(${i + 1}) Usuário: ${h.user}\nAntigravity: ${h.assistant}`).join('\n\n') +
      `\n\n[Mensagem atual do usuário via WhatsApp]\n`
    : '';
  const whatsappStyleHint = `[Modo WhatsApp: o usuário está acompanhando pelo celular no grupo Kohaven comando. Responda sempre em português natural e direto, e em tarefas com vários passos vá comentando brevemente o que está encontrando/fazendo entre as etapas.]\n\n`;
  const fullPrompt = `${whatsappStyleHint}${contextBlock}${promptText}`;

  const cleanTitle = String(titleHint || promptText || 'Tarefa via WhatsApp').replace(/\s+/g, ' ').trim().slice(0, 40);
  const payload = {
    title: `WhatsApp: ${cleanTitle}`,
    model: cfg.model || 'pro',
    tags: ['whatsapp-bridge'],
    prompt: [{ text: fullPrompt }]
  };
  if (cfg.projectId) payload.projectId = cfg.projectId;

  const created = await callAntigravity('CreateConversation', payload, cfg);
  const convId = created?.conversation?.id || created?.id;
  if (!convId) throw new Error('Falha ao criar conversa no Antigravity.');
  lastBridgeConvId = convId;
  if (typeof onStarted === 'function') onStarted(convId);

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
  const pendingQueueByGroup = loadPendingQueueMap();
  const executionQueue = [];
  let activeTaskRunning = false;
  let activeTaskInfo = null;
  let upsertChain = Promise.resolve();

  const summarizeBatch = (items) => {
    if (!Array.isArray(items) || items.length === 0) return 'Tarefa vazia';
    const imgs = items.filter((x) => x.kind === 'image').length;
    const auds = items.filter((x) => x.kind === 'audio').length;
    const txts = items.filter((x) => x.kind === 'text').length;
    const counts = [];
    if (imgs) counts.push(`${imgs} ${imgs === 1 ? 'imagem' : 'imagens'}`);
    if (auds) counts.push(`${auds} ${auds === 1 ? 'áudio' : 'áudios'}`);
    if (txts) counts.push(`${txts} ${txts === 1 ? 'texto' : 'textos'}`);
    const firstHint = items.find((x) => x.transcript || x.text);
    const preview = firstHint ? ` — "${String(firstHint.transcript || firstHint.text).slice(0, 70)}"` : '';
    return `${counts.join(' + ')}${preview}`;
  };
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

  const enqueueItem = (jid, item) => {
    const list = pendingQueueByGroup.get(jid) || [];
    list.push(item);
    pendingQueueByGroup.set(jid, list);
    savePendingQueueMap(pendingQueueByGroup);
    return list.length;
  };

  const runBatch = async (batch) => {
    const { remoteJid, quotedMsg, itemsToRun, fromAutoQueue } = batch;
    activeTaskRunning = true;
    activeTaskInfo = {
      summary: summarizeBatch(itemsToRun),
      startedAt: Date.now()
    };
    try {
      const audioCount = itemsToRun.filter((x) => x.kind === 'audio').length;
      const itemLabel = itemsToRun.length === 1 ? '1 item' : `${itemsToRun.length} itens`;
      const audioHint = audioCount > 0 ? ` Interpretando ${audioCount} áudio${audioCount > 1 ? 's' : ''}...` : '';
      const prefix = fromAutoQueue ? '🚀 Tarefa anterior finalizada! Iniciando agora a próxima da fila' : '🚀 Executando tarefa';
      await sendReply(remoteJid, { text: `${prefix} (${itemLabel}).${audioHint}` }, quotedMsg);

      const audioLines = [];
      let audioIndex = 0;
      for (const item of itemsToRun) {
        if (item.kind !== 'audio') continue;
        audioIndex++;
        if (item.transcript) {
          audioLines.push(`${audioIndex}. "${item.transcript}"`);
          continue;
        }
        try {
          if (!fs.existsSync(item.path)) throw new Error('arquivo de áudio não encontrado no inbox');
          const buf = fs.readFileSync(item.path);
          const text = await transcribeAudioWithGroq(buf, cfg.groqApiKey, item.mimeType || 'audio/ogg', path.basename(item.path));
          item.transcript = text;
          delete item.transcriptError;
          audioLines.push(`${audioIndex}. ${text ? `"${text}"` : '_(áudio sem fala detectada)_'}`);
        } catch (err) {
          item.transcriptError = err?.message || String(err);
          console.warn('[Bridge] Falha ao transcrever áudio na fila:', item.transcriptError);
          audioLines.push(`${audioIndex}. _(falha no Whisper: ${item.transcriptError.slice(0, 80)} — enviarei o arquivo de áudio direto para o Antigravity)_`);
        }
      }

      if (audioLines.length > 0) {
        if (activeTaskInfo) activeTaskInfo.summary = summarizeBatch(itemsToRun);
        await sendReply(remoteJid, { text: `📝 *Áudio(s) interpretado(s):*\n${audioLines.join('\n')}`.slice(0, 3500) });
      }

      const promptLines = [
        '[Itens enviados em sequência antes de /executar — trate TUDO como uma única tarefa coesa. Quando houver prints/imagens acima de áudios ou textos explicativos, analise todas as imagens em conjunto e ligue cada ponto explicado nos áudios/textos aos prints correspondentes, como no chat do Antigravity.]'
      ];
      let titleHint = '';
      itemsToRun.forEach((item, idx) => {
        const n = idx + 1;
        if (item.kind === 'image') {
          const cap = item.text ? ` | Legenda: ${item.text}` : '';
          promptLines.push(`[${n}] Imagem: ${item.path}${cap}`);
          if (!titleHint && item.text) titleHint = item.text;
        } else if (item.kind === 'audio') {
          const dur = item.seconds ? ` (${formatDuration(item.seconds)})` : '';
          if (item.transcript) {
            promptLines.push(`[${n}] Áudio${dur} — transcrição: "${item.transcript}" (arquivo original para conferir se necessário: ${item.path})`);
            if (!titleHint) titleHint = item.transcript;
          } else {
            promptLines.push(`[${n}] Áudio${dur} — leia/ouça diretamente o arquivo: ${item.path}${item.transcriptError ? ` (erro na transcrição automática: ${item.transcriptError})` : ''}`);
          }
        } else {
          promptLines.push(`[${n}] Texto: ${item.text}`);
          if (!titleHint && item.text) titleHint = item.text;
        }
      });

      const finalPrompt = promptLines.join('\n');
      const reply = await dispatchToAntigravity(
        finalPrompt,
        cfg,
        async (progressText) => {
          await sendReply(remoteJid, { text: progressText });
        },
        null,
        titleHint || 'Tarefa via WhatsApp'
      );
      await sendReply(remoteJid, { text: `✅ ${reply}` }, quotedMsg);
    } catch (err) {
      console.error('[Bridge] Erro ao executar fila:', err);
      await sendReply(remoteJid, { text: `❌ Erro na tarefa: ${err?.message || err}` }, quotedMsg).catch(() => {});
    } finally {
      activeTaskRunning = false;
      activeTaskInfo = null;
      if (executionQueue.length > 0) {
        const nextBatch = executionQueue.shift();
        setTimeout(() => {
          runBatch({ ...nextBatch, fromAutoQueue: true }).catch((e) => {
            console.error('[Bridge] Erro ao iniciar próxima tarefa da fila:', e);
          });
        }, 1200);
      }
    }
  };

  const executeQueuedTask = async (remoteJid, quotedMsg, extraText = '') => {
    const queued = [...(pendingQueueByGroup.get(remoteJid) || [])];
    const extraClean = String(extraText || '').trim();
    const itemsToRun = [...queued];
    if (extraClean) {
      itemsToRun.push({
        id: `exec-extra-${Date.now()}`,
        kind: 'text',
        ts: new Date().toISOString(),
        text: extraClean,
        ephemeral: true
      });
    }

    if (itemsToRun.length === 0) {
      await sendReply(
        remoteJid,
        { text: '📭 A fila está vazia. Envie texto, imagem ou áudio primeiro e depois mande */executar*.' },
        quotedMsg
      );
      return;
    }

    // Separa os itens despachados da fila de rascunho para permitir novos envios sem misturar
    const dispatchedIds = new Set(queued.map((x) => x.id));
    const current = pendingQueueByGroup.get(remoteJid) || [];
    const remaining = current.filter((x) => !dispatchedIds.has(x.id));
    if (remaining.length > 0) pendingQueueByGroup.set(remoteJid, remaining);
    else pendingQueueByGroup.delete(remoteJid);
    savePendingQueueMap(pendingQueueByGroup);

    if (activeTaskRunning) {
      executionQueue.push({ remoteJid, quotedMsg, itemsToRun });
      const pos = executionQueue.length;
      await sendReply(
        remoteJid,
        { text: `⏳ Já há uma tarefa rodando agora.\nColoquei esta nova na *fila automática* (posição #${pos} — ${itemsToRun.length} ${itemsToRun.length === 1 ? 'item' : 'itens'}).\nAssim que a atual terminar, ela inicia sozinha e eu te aviso aqui!` },
        quotedMsg
      );
      return;
    }

    await runBatch({ remoteJid, quotedMsg, itemsToRun, fromAutoQueue: false });
  };

  sock.ev.on('messages.upsert', ({ messages, type }) => {
    if (type !== 'notify' && type !== 'append') return;
    upsertChain = upsertChain.then(async () => {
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
        if (/^(⚙️|🎙️|📝|✅|❌|🖼️|📋|🔄|✏️|🛠️|📊|📦|ℹ️|💬|📖|🌐|🤖|⏳|📥|📭|🗑️|🚀|📌|❓|🧹)\s/.test(commandText.trim())) continue;

        const shortId = String(msgId).slice(-6).replace(/[^a-zA-Z0-9]/g, '') || 'x';

        // Suporte a imagem enviada no grupo (sempre entra na fila; só executa se legenda começar com /executar)
        if (inner.imageMessage) {
          const imgBuf = await downloadMediaMessage(msg, 'buffer', {});
          const imgPath = path.join(INBOX_DIR, `img-${Date.now()}-${shortId}.jpg`);
          fs.writeFileSync(imgPath, imgBuf);
          console.log(`[Bridge] Imagem salva na fila: ${imgPath}`);

          const parsedCaption = parseSlashCommand(commandText);
          if (parsedCaption && parsedCaption.cmd === '/executar') {
            enqueueItem(remoteJid, {
              id: msgId,
              kind: 'image',
              ts: new Date().toISOString(),
              path: imgPath,
              text: parsedCaption.rest
            });
            executeQueuedTask(remoteJid, msg).catch((err) => {
              console.error('[Bridge] Erro ao disparar tarefa via imagem:', err);
            });
            continue;
          }

          const count = enqueueItem(remoteJid, {
            id: msgId,
            kind: 'image',
            ts: new Date().toISOString(),
            path: imgPath,
            text: commandText.trim()
          });
          const capNote = commandText.trim() ? ' (com legenda)' : '';
          await sendReply(
            remoteJid,
            { text: `📥 Imagem #${count}${capNote} salva na fila.\nMande mais itens (áudio, texto ou fotos) ou envie */executar* para começar.` },
            msg
          );
          continue;
        }

        // Suporte a áudio do WhatsApp (.ogg / .m4a / etc.) — salva na fila e interpreta quando /executar for enviado
        if (!commandText && inner.audioMessage) {
          const { ext, mimeType } = getAudioExtAndMime(inner.audioMessage);
          const audioBuf = await downloadMediaMessage(msg, 'buffer', {});
          const audioPath = path.join(INBOX_DIR, `audio-${Date.now()}-${shortId}${ext}`);
          fs.writeFileSync(audioPath, audioBuf);
          const seconds = Number(inner.audioMessage.seconds || 0);
          console.log(`[Bridge] Áudio salvo na fila: ${audioPath} (${seconds}s, ${mimeType})`);

          const count = enqueueItem(remoteJid, {
            id: msgId,
            kind: 'audio',
            ts: new Date().toISOString(),
            path: audioPath,
            mimeType,
            seconds
          });
          const durNote = seconds > 0 ? ` (${formatDuration(seconds)})` : '';
          await sendReply(
            remoteJid,
            { text: `📥 Áudio #${count}${durNote} salvo na fila (será interpretado no */executar*).\nMande mais itens ou envie */executar* para começar.` },
            msg
          );
          continue;
        }

        // Comandos de barra
        const parsedCmd = parseSlashCommand(commandText);
        if (parsedCmd) {
          if (parsedCmd.cmd === '/executar') {
            executeQueuedTask(remoteJid, msg, parsedCmd.rest).catch((err) => {
              console.error('[Bridge] Erro ao disparar tarefa via /executar:', err);
            });
            continue;
          }
          if (parsedCmd.cmd === '/fila') {
            const list = pendingQueueByGroup.get(remoteJid) || [];
            const sections = [];

            if (activeTaskRunning && activeTaskInfo) {
              const secElapsed = Math.max(1, Math.floor((Date.now() - activeTaskInfo.startedAt) / 1000));
              const progress = lastBridgeConvId ? inspectTranscriptProgress(lastBridgeConvId) : null;
              const focusLine = progress?.latestFocus ? `\n   Foco: _${progress.latestFocus}_` : '';
              sections.push(`🔄 *Em execução agora (${formatDuration(secElapsed)}):*\n• ${activeTaskInfo.summary}${focusLine}`);
            } else {
              sections.push(`🔄 *Em execução agora:* Nenhuma tarefa rodando.`);
            }

            if (executionQueue.length > 0) {
              const qLines = executionQueue.map((b, idx) => `${idx + 1}. ${summarizeBatch(b.itemsToRun)}`);
              sections.push(`⏳ *Na fila automática (${executionQueue.length} aguardando início):*\n${qLines.join('\n')}`);
            }

            if (list.length > 0) {
              sections.push(`📌 *Rascunho aguardando /executar (${list.length}):*\n${formatQueueSummary(list)}`);
            } else if (!activeTaskRunning && executionQueue.length === 0) {
              sections.push(`📭 *Rascunho:* vazio.`);
            }

            await sendReply(remoteJid, { text: sections.join('\n\n').slice(0, 3500) }, msg);
            continue;
          }
          if (parsedCmd.cmd === '/cancelar' || parsedCmd.cmd === '/limparfila' || parsedCmd.cmd === '/descartar') {
            const prev = pendingQueueByGroup.get(remoteJid) || [];
            pendingQueueByGroup.delete(remoteJid);
            savePendingQueueMap(pendingQueueByGroup);
            const msgOut = prev.length > 0
              ? `🗑️ Fila cancelada (${prev.length} ${prev.length === 1 ? 'item descartado' : 'itens descartados'}). Pode mandar o novo pedido.`
              : '📭 A fila já estava vazia.';
            await sendReply(remoteJid, { text: msgOut }, msg);
            continue;
          }
          const slashReply = await handleSlashCommand(parsedCmd.cmd, cfg);
          if (slashReply) {
            await sendReply(remoteJid, { text: slashReply }, msg);
            continue;
          }
          await sendReply(
            remoteJid,
            { text: `❓ Comando \`${parsedCmd.cmd}\` não reconhecido. Envie */ajuda* para ver os comandos (use */executar* para iniciar a fila).` },
            msg
          );
          continue;
        }

        // Texto comum sempre entra na fila aguardando /executar (ou frase direta de execução)
        commandText = String(commandText || '').trim();
        if (!commandText) continue;

        const normText = commandText.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if ((pendingQueueByGroup.get(remoteJid) || []).length > 0 && /^(pode\s+)?execut(ar|e)(\s+a\s+tarefa)?[.!]?$/.test(normText)) {
          executeQueuedTask(remoteJid, msg, '').catch((err) => {
            console.error('[Bridge] Erro ao disparar tarefa via texto:', err);
          });
          continue;
        }

        const count = enqueueItem(remoteJid, {
          id: msgId,
          kind: 'text',
          ts: new Date().toISOString(),
          text: commandText
        });
        await sendReply(
          remoteJid,
          { text: `📥 Mensagem #${count} salva na fila.\nMande mais itens ou envie */executar* para começar.` },
          msg
        );
      } catch (err) {
        console.error('[Bridge] Erro ao processar mensagem:', err);
        const remoteJid = msg?.key?.remoteJid;
        if (remoteJid) {
          await sendReply(remoteJid, { text: `❌ Erro: ${err?.message || err}` }, msg).catch(() => {});
        }
      }
      }
    }).catch((err) => {
      console.error('[Bridge] Erro na fila de entrada de mensagens:', err);
    });
  });
}

process.on('unhandledRejection', (err) => {
  console.warn('[Bridge unhandledRejection]', err?.message || err);
});

process.on('uncaughtException', (err) => {
  console.warn('[Bridge uncaughtException]', err?.message || err);
});

ensureSingleInstance();
startBridge().catch((e) => {
  console.error('[Bridge Fatal]', e);
  process.exit(1);
});
