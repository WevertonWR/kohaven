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
  fetchLatestBaileysVersion,
  BufferJSON
} = require('@whiskeysockets/baileys');
const { execFileSync } = require('child_process');

const CONFIG_PATH = path.join(__dirname, 'config.json');
const AUTH_DIR = path.join(__dirname, 'auth_info');
const QUEUE_PATH = path.join(__dirname, 'pending-queue.json');
const STATE_PATH = path.join(__dirname, 'bridge-state.json');
const MESSAGE_ARCHIVE_PATH = path.join(__dirname, 'message-archive.json');
const MAX_ARCHIVED_MESSAGES = 300;
const CHECKPOINTS_PATH = path.join(__dirname, 'task-checkpoints.json');
const REVERT_BACKUPS_DIR = path.join(__dirname, 'revert-backups');
const PID_PATH = path.join(__dirname, 'bridge.pid');
const REPO_DIR = path.resolve(__dirname, '..');
const GIT_FALLBACK_EXE = 'C:\\Users\\eg511\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Git.MinGit_Microsoft.Winget.Source_8wekyb3d8bbwe\\cmd\\git.exe';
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
  form.append('prompt', 'Korhaven, Haven, Raven, Antigravity, antigravity entrar, antigravity sair, Groq, Whisper, WhatsApp, Cronômetro, Finanças, Hábitos, Treino, Medalhas, Obsidian, GitHub, Cloudflare, /executar, /reverter, /fila, /cancelar, /entrar, /sair, print, prints, iPhone.');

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

function formatProgressUpdates(entries, afterStep, editedFiles, editedFilePaths) {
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
        const rawPath = String(args.Path);
        const base = path.basename(rawPath);
        editedFiles.add(base);
        if (editedFilePaths && path.isAbsolute(rawPath)) {
          const rel = path.relative(REPO_DIR, rawPath).replace(/\\/g, '/');
          if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) editedFilePaths.add(rel);
        }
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

function resolveGitExe() {
  return fs.existsSync(GIT_FALLBACK_EXE) ? GIT_FALLBACK_EXE : 'git';
}

function runGit(args, timeout = 15000) {
  return execFileSync(resolveGitExe(), args, {
    cwd: REPO_DIR,
    encoding: 'utf8',
    timeout,
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function tryRunGit(args, timeout = 10000) {
  try {
    return { ok: true, out: runGit(args, timeout).trim(), err: '' };
  } catch (e) {
    const stderr = e?.stderr ? String(e.stderr).trim() : '';
    const stdout = e?.stdout ? String(e.stdout).trim() : '';
    return { ok: false, out: stdout, err: stderr || e?.message || String(e) };
  }
}

function getRecentGitCommits(limit = 4) {
  const res = tryRunGit(['log', '-n', String(limit), '--oneline'], 4000);
  return res.ok ? res.out : '';
}

function getGitStatusMap() {
  const map = {};
  let raw = '';
  try {
    raw = runGit(['status', '--porcelain=v1', '-z'], 8000);
  } catch (e) {
    return map;
  }
  if (!raw) return map;
  const parts = raw.split('\0').filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i];
    if (entry.length < 4) continue;
    const status = entry.slice(0, 2);
    const filePath = entry.slice(3).replace(/\\/g, '/');
    map[filePath] = status;
    if (status[0] === 'R' || status[0] === 'C') i++;
  }
  return map;
}

function getUpstreamRef() {
  const res = tryRunGit(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], 4000);
  return res.ok ? res.out : '';
}

function getRefSha(ref) {
  if (!ref) return '';
  const res = tryRunGit(['rev-parse', '--verify', ref], 4000);
  return res.ok ? res.out : '';
}

function isCommitOnUpstream(sha, upstreamRef) {
  if (!sha || !upstreamRef) return false;
  const res = tryRunGit(['merge-base', '--is-ancestor', sha, upstreamRef], 4000);
  return res.ok;
}

function isMergeCommit(sha) {
  const res = tryRunGit(['rev-list', '--parents', '-n', '1', sha], 4000);
  if (!res.ok) return false;
  return res.out.trim().split(/\s+/).length > 2;
}

function getCommitsBetween(beforeHead, afterHead) {
  if (!beforeHead || !afterHead || beforeHead === afterHead) return [];
  const res = tryRunGit(['log', '--reverse', '--format=%H|%h|%s', `${beforeHead}..${afterHead}`], 8000);
  if (!res.ok || !res.out) return [];
  return res.out.split('\n').filter(Boolean).map((line) => {
    const [sha, short, ...rest] = line.split('|');
    return { sha: sha.trim(), short: (short || sha.slice(0, 7)).trim(), subject: rest.join('|').trim() };
  });
}

function getFilesInCommit(sha) {
  const res = tryRunGit(['diff-tree', '--no-commit-id', '--name-only', '-r', '-m', '--first-parent', sha], 6000);
  if (!res.ok || !res.out) return [];
  return [...new Set(res.out.split('\n').map((s) => s.trim().replace(/\\/g, '/')).filter(Boolean))];
}

function loadCheckpoints() {
  try {
    if (!fs.existsSync(CHECKPOINTS_PATH)) return [];
    const arr = JSON.parse(fs.readFileSync(CHECKPOINTS_PATH, 'utf8'));
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function saveCheckpoints(list) {
  try {
    const trimmed = Array.isArray(list) ? list.slice(-50) : [];
    fs.writeFileSync(CHECKPOINTS_PATH, JSON.stringify(trimmed, null, 2));
  } catch (e) {
    console.warn('[Bridge] Falha ao salvar checkpoints:', e?.message || e);
  }
}

function upsertCheckpoint(cp) {
  const list = loadCheckpoints();
  const idx = list.findIndex((x) => x.id === cp.id);
  if (idx >= 0) list[idx] = cp;
  else list.push(cp);
  saveCheckpoints(list);
}

function capturePreTaskSnapshot(title, groupJid, initialMsgIds = []) {
  const beforeHead = getRefSha('HEAD');
  const beforeBranch = (tryRunGit(['rev-parse', '--abbrev-ref', 'HEAD'], 4000).out || 'main').trim();
  const upstreamRef = getUpstreamRef();
  return {
    id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ts: new Date().toISOString(),
    groupJid: groupJid || '',
    title: String(title || 'Tarefa via WhatsApp').slice(0, 120),
    convId: '',
    beforeHead,
    afterHead: beforeHead,
    beforeBranch,
    upstreamRef,
    beforeRemoteHead: getRefSha(upstreamRef),
    afterRemoteHead: '',
    beforeStatusMap: getGitStatusMap(),
    commits: [],
    uncommittedCreated: [],
    uncommittedModified: [],
    editedFiles: [],
    messageIds: [...new Set(initialMsgIds.filter(Boolean))],
    pushed: false,
    isRevert: false,
    reverted: false,
    revertedAt: null,
    revertCommit: null,
    revertedByCheckpointId: null
  };
}

function finalizeTaskCheckpoint(cp, editedFilePaths = [], extraMsgIds = []) {
  if (!cp) return null;
  const afterHead = getRefSha('HEAD');
  const afterStatusMap = getGitStatusMap();
  const upstreamRef = cp.upstreamRef || getUpstreamRef();
  const afterRemoteHead = getRefSha(upstreamRef);
  const commits = getCommitsBetween(cp.beforeHead, afterHead);

  const commitFiles = new Set();
  for (const c of commits) {
    for (const f of getFilesInCommit(c.sha)) commitFiles.add(f);
  }

  const uncommittedCreated = [];
  const uncommittedModified = [];
  for (const [filePath, st] of Object.entries(afterStatusMap)) {
    if (filePath.startsWith('whatsapp-bridge/task-checkpoints.json') || filePath.startsWith('whatsapp-bridge/revert-backups')) continue;
    const prevSt = cp.beforeStatusMap?.[filePath];
    if (prevSt === st) continue;
    if (st === '??' && !prevSt) uncommittedCreated.push(filePath);
    else if (!prevSt) uncommittedModified.push(filePath);
  }

  const allFiles = new Set([...commitFiles, ...uncommittedCreated, ...uncommittedModified, ...editedFilePaths]);
  const pushed = Boolean(
    upstreamRef &&
    commits.length > 0 &&
    (isCommitOnUpstream(commits[commits.length - 1].sha, upstreamRef) ||
      (cp.beforeRemoteHead && afterRemoteHead && cp.beforeRemoteHead !== afterRemoteHead))
  );

  cp.afterHead = afterHead;
  cp.upstreamRef = upstreamRef;
  cp.afterRemoteHead = afterRemoteHead;
  cp.commits = commits;
  cp.uncommittedCreated = [...new Set(uncommittedCreated)];
  cp.uncommittedModified = [...new Set(uncommittedModified)];
  cp.editedFiles = [...allFiles];
  cp.pushed = pushed;
  cp.messageIds = [...new Set([...(cp.messageIds || []), ...extraMsgIds.filter(Boolean)])];
  upsertCheckpoint(cp);
  return cp;
}

function hasCheckpointChanges(cp) {
  return Boolean(
    cp && (
      (Array.isArray(cp.commits) && cp.commits.length > 0) ||
      (Array.isArray(cp.uncommittedCreated) && cp.uncommittedCreated.length > 0) ||
      (Array.isArray(cp.uncommittedModified) && cp.uncommittedModified.length > 0)
    )
  );
}

function findCheckpointByMessageId(msgId) {
  if (!msgId) return null;
  const list = loadCheckpoints();
  for (let i = list.length - 1; i >= 0; i--) {
    const cp = list[i];
    if (Array.isArray(cp.messageIds) && cp.messageIds.includes(msgId)) return cp;
  }
  return null;
}

function getListableCheckpoints(groupJid = '') {
  const list = loadCheckpoints().filter((cp) => (!groupJid || !cp.groupJid || cp.groupJid === groupJid));
  const withChanges = list.filter(hasCheckpointChanges);
  return (withChanges.length > 0 ? withChanges : list).slice().reverse();
}

function extractExplicitCommitHashes(text) {
  const raw = String(text || '');
  if (!raw || /Últimos commits no Git:/i.test(raw)) return [];
  const matches = new Set();
  const re = /\bcommits?\s+[`*_~]*([0-9a-f]{7,40})[`*_~]*(?:\s*(?:,|e|and)\s*[`*_~]*([0-9a-f]{7,40})[`*_~]*)*/gi;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const seg = m[0];
    const hashRe = /\b[0-9a-f]{7,40}\b/gi;
    let hm;
    while ((hm = hashRe.exec(seg)) !== null) matches.add(hm[0].toLowerCase());
  }
  return [...matches].filter((h) => tryRunGit(['cat-file', '-e', `${h}^{commit}`], 4000).ok);
}

function formatCheckpointList(groupJid = '') {
  const items = getListableCheckpoints(groupJid).slice(0, 8);
  if (items.length === 0) {
    return (
      '📭 Ainda não há checkpoints salvos para reverter.\n\n' +
      'A partir de agora, toda tarefa executada com */executar* ganha um checkpoint automático.\n' +
      'Você pode marcar a mensagem da alteração e enviar */reverter*.'
    );
  }
  const lines = items.map((cp, idx) => {
    const num = idx + 1;
    const status = cp.reverted ? '↩️ revertida' : (cp.isRevert ? '🔁 reversão' : '✅ ativa');
    const cCount = Array.isArray(cp.commits) ? cp.commits.length : 0;
    const uCount = (cp.uncommittedCreated?.length || 0) + (cp.uncommittedModified?.length || 0);
    const what = [];
    if (cCount > 0) what.push(`${cCount} commit${cCount > 1 ? 's' : ''}`);
    if (uCount > 0) what.push(`${uCount} arq. local`);
    const meta = what.length > 0 ? what.join(' + ') : 'sem alterações';
    const d = new Date(cp.ts);
    const hhmm = isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} `;
    return `*#${num}* ${hhmm}(${status} · ${meta})\n   ${String(cp.title || '').slice(0, 68)}`;
  });
  return (
    `↩️ *Alterações disponíveis para /reverter:*\n\n${lines.join('\n\n')}\n\n` +
    `*Como usar:*\n` +
    `• Marque a mensagem da tarefa e envie */reverter*\n` +
    `• Reversão parcial: marque e envie */reverter só o CSS*\n` +
    `• Atalhos: */reverter ultimo* ou */reverter #1*`
  );
}

function backupFileForRevert(backupRoot, relPath) {
  const src = path.join(REPO_DIR, relPath);
  if (!fs.existsSync(src)) return false;
  const dst = path.join(backupRoot, relPath);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.cpSync(src, dst, { recursive: true });
  return true;
}

function executeDeterministicRevert(target, options = {}) {
  const { groupJid = '', triggerMsgId = '', explicitCommits = null, label = '' } = options;
  const cp = target || null;
  const commits = explicitCommits
    ? explicitCommits.map((sha) => {
        const res = tryRunGit(['log', '-n', '1', '--format=%H|%h|%s', sha], 4000);
        if (!res.ok || !res.out) return { sha, short: sha.slice(0, 7), subject: '' };
        const [full, short, ...rest] = res.out.split('|');
        return { sha: full.trim(), short: (short || full.slice(0, 7)).trim(), subject: rest.join('|').trim() };
      })
    : [...(cp?.commits || [])];

  const uncommCreated = cp?.uncommittedCreated || [];
  const uncommModified = cp?.uncommittedModified || [];
  if (commits.length === 0 && uncommCreated.length === 0 && uncommModified.length === 0) {
    return {
      ok: false,
      text: 'ℹ️ Essa tarefa não fez nenhuma alteração de arquivo ou commit no repositório — não há nada para reverter.'
    };
  }

  if (cp?.reverted) {
    const revShort = cp.revertCommit ? cp.revertCommit.slice(0, 7) : '';
    return {
      ok: false,
      text: `ℹ️ Essa tarefa já foi revertida${revShort ? ` (commit \`${revShort}\`)` : ''}.\nPara refazer/reaplicar as alterações, marque a mensagem da reversão e envie */reverter*.`
    };
  }

  const branch = (tryRunGit(['rev-parse', '--abbrev-ref', 'HEAD'], 4000).out || 'main').trim();
  const upstreamRef = cp?.upstreamRef || getUpstreamRef();
  const currentStatus = getGitStatusMap();

  // Impede conflito silencioso se arquivos dos commits tiverem alterações locais não commitadas
  const touchedByCommits = new Set();
  for (const c of commits) {
    for (const f of getFilesInCommit(c.sha)) touchedByCommits.add(f);
  }
  const blockingDirty = [];
  for (const f of touchedByCommits) {
    if (currentStatus[f] && !uncommModified.includes(f) && !uncommCreated.includes(f)) {
      blockingDirty.push(f);
    }
  }
  if (blockingDirty.length > 0) {
    return {
      ok: false,
      text:
        `⚠️ Não reverti para não sobrescrever alterações locais em andamento:\n` +
        `${blockingDirty.slice(0, 8).map((f) => `• \`${f}\``).join('\n')}\n\n` +
        `Salve/descarte essas edições ou marque a mensagem e explique o que desfazer: */reverter <detalhe>*.`
    };
  }

  const backupId = `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const backupRoot = path.join(REVERT_BACKUPS_DIR, backupId);
  const restoredLocal = [];
  const removedLocal = [];

  for (const rel of uncommModified) {
    if (!currentStatus[rel]) continue;
    try {
      backupFileForRevert(backupRoot, rel);
      const r = tryRunGit(['checkout', '--', rel], 8000);
      if (r.ok) restoredLocal.push(rel);
    } catch (e) {}
  }

  for (const rel of uncommCreated) {
    const abs = path.join(REPO_DIR, rel);
    if (!fs.existsSync(abs)) continue;
    try {
      backupFileForRevert(backupRoot, rel);
      fs.rmSync(abs, { recursive: true, force: true });
      removedLocal.push(rel);
    } catch (e) {}
  }

  let revertCommitSha = '';
  let wasPushed = false;
  let pushNote = '';
  const revertedShorts = [];
  const shortTitle = String(label || cp?.title || commits.map((c) => c.short).join(', ')).replace(/\s+/g, ' ').slice(0, 60);

  if (commits.length > 0) {
    const shouldPush = Boolean(
      upstreamRef && commits.some((c) => isCommitOnUpstream(c.sha, upstreamRef))
    );
    let orderedReverse = [...commits].reverse();
    if (commits.length > 1) {
      const sortRes = tryRunGit(['rev-list', '--no-walk', '--topo-order', ...commits.map((c) => c.sha)], 6000);
      if (sortRes.ok && sortRes.out) {
        const bySha = new Map(commits.map((c) => [c.sha, c]));
        const sorted = sortRes.out.split('\n').map((s) => bySha.get(s.trim())).filter(Boolean);
        if (sorted.length === commits.length) orderedReverse = sorted;
      }
    }
    let failedCommit = null;
    let failedErr = '';

    for (const c of orderedReverse) {
      const args = ['revert', '--no-commit'];
      if (isMergeCommit(c.sha)) args.push('-m', '1');
      args.push(c.sha);
      const res = tryRunGit(args, 15000);
      if (!res.ok) {
        failedCommit = c;
        failedErr = res.err;
        break;
      }
      revertedShorts.push(c.short);
    }

    if (failedCommit) {
      tryRunGit(['revert', '--abort'], 8000);
      tryRunGit(['reset', '--merge'], 8000);
      // Restaura backups locais se algo foi mexido antes da falha
      if (fs.existsSync(backupRoot)) {
        for (const rel of [...restoredLocal, ...removedLocal]) {
          const bkp = path.join(backupRoot, rel);
          if (fs.existsSync(bkp)) {
            const dst = path.join(REPO_DIR, rel);
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            fs.cpSync(bkp, dst, { recursive: true });
          }
        }
      }
      return {
        ok: false,
        text:
          `⚠️ Deu conflito ao tentar reverter automaticamente o commit \`${failedCommit.short}\` (${String(failedCommit.subject || '').slice(0, 50)}) — provavelmente uma tarefa mais nova mexeu nas mesmas linhas.\n\n` +
          `Nada foi alterado (o repositório segue limpo).\n` +
          `Para desfazer só essa parte sem quebrar o resto, marque a mensagem e envie:\n*/reverter <descreva o que desfazer>*` +
          (failedErr ? `\n\n_Detalhe:_ ${failedErr.slice(0, 140)}` : '')
      };
    }

    const diffCached = tryRunGit(['diff', '--cached', '--quiet'], 6000);
    if (!diffCached.ok) {
      const commitRes = tryRunGit(
        ['commit', '-m', `revert: desfaz alterações (${shortTitle})`],
        12000
      );
      if (!commitRes.ok) {
        tryRunGit(['reset', '--merge'], 8000);
        return { ok: false, text: `❌ Falha ao criar commit de reversão: ${commitRes.err.slice(0, 180)}` };
      }
      revertCommitSha = getRefSha('HEAD');
      if (shouldPush && revertCommitSha) {
        const pushRes = tryRunGit(['push', 'origin', branch], 20000);
        if (pushRes.ok) {
          wasPushed = true;
          pushNote = `\n🚀 Enviado para \`origin/${branch}\` (site/repositório atualizado).`;
        } else {
          pushNote = `\n⚠️ Revertido localmente, mas o \`git push\` falhou: ${pushRes.err.slice(0, 120)}`;
        }
      }
    }
  }

  const touchedBridge = [...touchedByCommits, ...restoredLocal, ...removedLocal].some(
    (f) => f === 'whatsapp-bridge/bridge.js'
  );

  // Marca o checkpoint original como revertido e cria um novo checkpoint de "reversão" (permite refazer marcando esta resposta!)
  const redoCpId = `cp-rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (cp) {
    cp.reverted = true;
    cp.revertedAt = new Date().toISOString();
    cp.revertCommit = revertCommitSha || null;
    cp.revertedByCheckpointId = redoCpId;
    upsertCheckpoint(cp);
  }

  const redoCp = {
    id: redoCpId,
    ts: new Date().toISOString(),
    groupJid: groupJid || cp?.groupJid || '',
    title: `Reversão de: ${shortTitle}`.slice(0, 120),
    convId: '',
    beforeHead: revertCommitSha ? getRefSha(`${revertCommitSha}^`) : getRefSha('HEAD'),
    afterHead: revertCommitSha || getRefSha('HEAD'),
    beforeBranch: branch,
    upstreamRef,
    beforeRemoteHead: '',
    afterRemoteHead: wasPushed ? revertCommitSha : '',
    beforeStatusMap: {},
    commits: revertCommitSha
      ? [{ sha: revertCommitSha, short: revertCommitSha.slice(0, 7), subject: `revert: desfaz alterações (${shortTitle})` }]
      : [],
    uncommittedCreated: [],
    uncommittedModified: [],
    editedFiles: [...new Set([...touchedByCommits, ...restoredLocal, ...removedLocal])],
    messageIds: [triggerMsgId].filter(Boolean),
    pushed: wasPushed,
    isRevert: true,
    reverted: false,
    revertedAt: null,
    revertCommit: null,
    revertedByCheckpointId: null
  };
  if (revertCommitSha) upsertCheckpoint(redoCp);

  const lines = [`↩️ *Alterações revertidas!*`, `*Alvo:* ${shortTitle}`];
  if (revertedShorts.length > 0) {
    lines.push(`*Commits desfeitos:* ${revertedShorts.map((s) => `\`${s}\``).join(', ')}`);
  }
  if (revertCommitSha) {
    lines.push(`*Commit de reversão:* \`${revertCommitSha.slice(0, 7)}\``);
  }
  if (restoredLocal.length > 0 || removedLocal.length > 0) {
    const localCount = restoredLocal.length + removedLocal.length;
    lines.push(`*Arquivos locais restaurados/removidos:* ${localCount} (backup salvo em \`revert-backups/${backupId}\`)`);
  }
  if (touchedBridge) {
    lines.push(`⚠️ Como \`bridge.js\` foi revertido, reinicie a ponte se quiser carregar a versão anterior.`);
  }
  if (pushNote) lines.push(pushNote.trim());
  if (revertCommitSha) {
    lines.push(`_Se mudar de ideia, marque esta mensagem e envie */reverter* para refazer._`);
  }

  return {
    ok: true,
    text: lines.join('\n'),
    redoCheckpointId: revertCommitSha ? redoCpId : null
  };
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

function loadPausedGroups() {
  try {
    if (!fs.existsSync(STATE_PATH)) return new Set();
    const obj = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    const list = Array.isArray(obj?.pausedGroups) ? obj.pausedGroups : [];
    return new Set(list.map((s) => String(s || '').trim()).filter(Boolean));
  } catch (e) {
    return new Set();
  }
}

function savePausedGroups(pausedSet) {
  try {
    fs.writeFileSync(STATE_PATH, JSON.stringify({ pausedGroups: [...pausedSet] }, null, 2));
  } catch (e) {
    console.warn('[Bridge] Falha ao salvar estado de pausa:', e?.message || e);
  }
}

function unwrapMessageContent(m) {
  if (!m) return null;
  return (
    m.ephemeralMessage?.message ||
    m.viewOnceMessage?.message ||
    m.viewOnceMessageV2?.message ||
    m.documentWithCaptionMessage?.message ||
    m
  );
}

function getContextInfo(inner) {
  if (!inner) return null;
  return (
    inner.extendedTextMessage?.contextInfo ||
    inner.imageMessage?.contextInfo ||
    inner.audioMessage?.contextInfo ||
    inner.videoMessage?.contextInfo ||
    inner.documentMessage?.contextInfo ||
    null
  );
}

function getMessageText(inner) {
  if (!inner) return '';
  return String(
    inner.conversation ||
    inner.extendedTextMessage?.text ||
    inner.imageMessage?.caption ||
    inner.videoMessage?.caption ||
    inner.documentMessage?.caption ||
    ''
  ).trim();
}

function stripHeavyMediaFields(inner) {
  if (!inner || typeof inner !== 'object') return null;
  const out = {};
  for (const key of ['imageMessage', 'audioMessage', 'videoMessage', 'documentMessage']) {
    if (!inner[key] || typeof inner[key] !== 'object') continue;
    const copy = { ...inner[key] };
    delete copy.jpegThumbnail;
    delete copy.contextInfo;
    out[key] = copy;
  }
  return Object.keys(out).length > 0 ? out : null;
}

function loadMessageArchive() {
  try {
    if (!fs.existsSync(MESSAGE_ARCHIVE_PATH)) return [];
    const arr = JSON.parse(fs.readFileSync(MESSAGE_ARCHIVE_PATH, 'utf8'), BufferJSON.reviver);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function saveMessageArchive(list) {
  try {
    const trimmed = Array.isArray(list) ? list.slice(-MAX_ARCHIVED_MESSAGES) : [];
    fs.writeFileSync(MESSAGE_ARCHIVE_PATH, JSON.stringify(trimmed, BufferJSON.replacer));
  } catch (e) {
    console.warn('[Bridge] Falha ao salvar arquivo passivo de mensagens:', e?.message || e);
  }
}

function buildArchivedMessageEntry(msg, inner, remoteJid, commandText, tsSec = 0, localPath = '') {
  const msgId = msg?.key?.id || '';
  if (!msgId || !remoteJid || !inner) return null;
  let kind = 'other';
  let seconds = 0;
  let mimeType = '';
  if (inner.imageMessage) {
    kind = 'image';
    mimeType = String(inner.imageMessage.mimetype || 'image/jpeg');
  } else if (inner.audioMessage) {
    kind = 'audio';
    seconds = Number(inner.audioMessage.seconds || 0);
    mimeType = getAudioExtAndMime(inner.audioMessage).mimeType;
  } else if (inner.videoMessage) {
    kind = 'video';
    seconds = Number(inner.videoMessage.seconds || 0);
    mimeType = String(inner.videoMessage.mimetype || 'video/mp4');
  } else if (inner.documentMessage) {
    kind = 'document';
    mimeType = String(inner.documentMessage.mimetype || '');
  } else if (commandText) {
    kind = 'text';
  } else {
    return null;
  }

  const trimmedMedia = (kind === 'image' || kind === 'audio') ? stripHeavyMediaFields(inner) : null;
  return {
    id: msgId,
    groupJid: remoteJid,
    ts: tsSec > 0 ? new Date(tsSec * 1000).toISOString() : new Date().toISOString(),
    fromMe: Boolean(msg.key?.fromMe),
    participant: String(msg.key?.participant || ''),
    kind,
    text: String(commandText || '').trim().slice(0, 4000),
    seconds,
    mimeType,
    localPath: localPath || '',
    rawMsg: trimmedMedia
      ? {
          key: {
            remoteJid: msg.key?.remoteJid || remoteJid,
            fromMe: Boolean(msg.key?.fromMe),
            id: msgId,
            ...(msg.key?.participant ? { participant: msg.key.participant } : {})
          },
          message: trimmedMedia
        }
      : null
  };
}

function recordArchivedMessage(entry) {
  if (!entry?.id || !entry?.groupJid) return;
  const list = loadMessageArchive();
  const idx = list.findIndex((x) => x.id === entry.id && x.groupJid === entry.groupJid);
  if (idx >= 0) {
    const prev = list[idx];
    list[idx] = {
      ...prev,
      ...entry,
      localPath: entry.localPath || prev.localPath || '',
      rawMsg: entry.rawMsg || prev.rawMsg || null
    };
  } else {
    list.push(entry);
  }
  saveMessageArchive(list);
}

function attachArchiveLocalPath(msgId, groupJid, localPath) {
  if (!msgId || !groupJid || !localPath) return;
  const list = loadMessageArchive();
  const idx = list.findIndex((x) => x.id === msgId && x.groupJid === groupJid);
  if (idx < 0) return;
  list[idx].localPath = localPath;
  saveMessageArchive(list);
}

function findArchivedMessage(msgId, groupJid = '') {
  if (!msgId) return null;
  const list = loadMessageArchive();
  for (let i = list.length - 1; i >= 0; i--) {
    const entry = list[i];
    if (entry.id === msgId && (!groupJid || entry.groupJid === groupJid)) return entry;
  }
  return null;
}

function formatShortTimestamp(isoTs) {
  const d = new Date(isoTs);
  if (isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}

function isQuotedItemInDraft(draftItems, quotedMsgId) {
  if (!quotedMsgId || !Array.isArray(draftItems)) return false;
  return draftItems.some((item) => item?.id === quotedMsgId);
}

function parsePresenceCommand(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;
  const norm = trimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

  if (/^\/sair$/.test(norm)) return 'leave';
  if (/^\/entrar$/.test(norm)) return 'enter';

  const slashNamed = norm.match(/^\/(?:anti[\s-]?gravit[yi]?|anti[\s-]?graft)(?:\s+([\s\S]*))?$/);
  if (slashNamed) {
    const arg = String(slashNamed[1] || '').replace(/[.!?]+$/g, '').trim();
    if (!arg || arg === 'status') return 'status';
    if (arg === 'sair') return 'leave';
    if (arg === 'entrar') return 'enter';
    return null;
  }

  if (/^(?:anti[\s-]?gravit[yi]?|anti[\s-]?graft)[\s,:-]+sair[.!?]*$/.test(norm)) return 'leave';
  if (/^(?:anti[\s-]?gravit[yi]?|anti[\s-]?graft)[\s,:-]+entrar[.!?]*$/.test(norm)) return 'enter';
  return null;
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
      '• */executar* — Começa a tarefa juntando tudo o que está na fila (textos, imagens e áudios interpretados na hora). Aceita texto extra: `/executar foco no mobile`. Também pode ser usado *marcando/respondendo* qualquer mensagem antiga (inclusive enviada durante `antigravity sair`) para executar só ela.\n' +
      '• */reverter* — Marque a mensagem de uma alteração e envie `/reverter` para desfazer os commits/arquivos dela. Aceita reversão parcial (`/reverter só o CSS`) e atalhos (`/reverter ultimo`, `/reverter lista`, `/reverter #1`).\n' +
      '• */fila* — Mostra os itens salvos aguardando `/executar`.\n' +
      '• */cancelar* (ou `/limparfila`, `/descartar`) — Descarta a fila atual para começar de novo.\n' +
      '• */progresso* (ou `/status`) — Mostra se a tarefa atual está rodando ou concluída, foco atual, etapas e arquivos alterados.\n' +
      '• */atualizacao* (ou `/atualizacoes`) — Mostra o resumo do que foi atualizado na última tarefa, arquivos alterados e commits recentes.\n' +
      '• */novo* (ou `/limpar`) — Limpa o histórico recente da conversa no WhatsApp para começar um assunto do zero.\n' +
      '• *antigravity sair* (ou `/sair`) / *antigravity entrar* (ou `/entrar`) — Pausa ou reativa a escuta no grupo para usar como conversa normal (ignora mensagens, imagens e áudios enquanto pausado). Use `/antigravity` para ver o status.\n' +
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
  const editedFilePaths = new Set();

  const deadline = Date.now() + 10 * 60 * 1000; // até 10 min por tarefa
  while (Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 2500));
    const cur = await callAntigravity('GetConversation', { conversationId: convId }, cfg);
    const conv = cur?.conversation || cur;
    const runState = conv?.state?.runState || '';

    const entries = readTranscriptEntries(convId, false);
    const { maxStep, milestones } = formatProgressUpdates(entries, lastStep, editedFiles, editedFilePaths);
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
      return {
        text: `${reply}${filesFooter}`.slice(0, 3800),
        editedFilePaths: [...editedFilePaths],
        convId
      };
    }
  }
  return {
    text: 'A tarefa ainda está em execução no Antigravity (tempo limite de espera no WhatsApp atingido).',
    editedFilePaths: [...editedFilePaths],
    convId
  };
}

async function startBridge() {
  const cfg = loadConfig();
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();
  const bridgeLogger = pino({ level: 'warn' });

  const sock = makeWASocket({
    version,
    auth: state,
    logger: bridgeLogger,
    printQRInTerminal: false,
    syncFullHistory: false,
    markOnlineOnConnect: false,
    keepAliveIntervalMs: 25000,
    connectTimeoutMs: 60000,
    defaultQueryTimeoutMs: 60000
  });

  // Mantém a sessão marcada como offline/ausente (sendActiveReceipts=false) para não suprimir notificações push no celular
  let socketOpen = false;
  let offlineTimer = null;
  let openFollowupTimer = null;
  let lastOfflineReason = '';

  const markOfflinePresence = async (reason = '') => {
    if (!socketOpen) return;
    try {
      await sock.sendPresenceUpdate('unavailable');
      if (reason === 'open' || reason === 'open-followup' || reason !== lastOfflineReason) {
        console.log(`[Bridge] Presença definida como offline (unavailable) [${reason || 'guard'}] para manter notificações no celular.`);
        lastOfflineReason = reason;
      }
    } catch (e) {
      if (reason === 'open' || reason === 'open-followup') {
        console.warn('[Bridge] Não foi possível definir presença offline:', e?.message || e);
      }
    }
  };

  const scheduleOfflinePresence = (delayMs = 1500, reason = 'post-send') => {
    if (!socketOpen) return;
    if (offlineTimer) clearTimeout(offlineTimer);
    offlineTimer = setTimeout(() => {
      offlineTimer = null;
      markOfflinePresence(reason).catch(() => {});
    }, delayMs);
  };

  // Baileys v6.7.16 (socket.js:558-569) envia <presence/> sem type="unavailable" quando creds.update chega sem update.me.name.
  // Reaplica unavailable logo em seguida para impedir que o WhatsApp considere a sessão online.
  sock.ev.on('creds.update', async () => {
    try {
      await saveCreds();
    } finally {
      if (socketOpen) scheduleOfflinePresence(400, 'creds-guard');
    }
  });

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr, isOnline, receivedPendingNotifications } = update;
    if (isOnline === true && socketOpen) {
      markOfflinePresence('isOnline-guard').catch(() => {});
    }
    if (receivedPendingNotifications && socketOpen) {
      scheduleOfflinePresence(600, 'pending-notifs');
    }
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
      socketOpen = true;
      lastOfflineReason = '';
      await markOfflinePresence('open');
      if (openFollowupTimer) clearTimeout(openFollowupTimer);
      openFollowupTimer = setTimeout(() => {
        openFollowupTimer = null;
        markOfflinePresence('open-followup').catch(() => {});
      }, 3500);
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
          const pausedNote = pausedGroups.has(matched.id) ? ' [pausado — conversa normal]' : '';
          console.log(`[Bridge] Grupo alvo confirmado: "${matched.subject}" (${matched.id})${pausedNote}`);
        } else {
          console.warn(`[Bridge] Grupo "${cfg.groupJid || cfg.groupName}" não encontrado! Grupos disponíveis:`, entries.map(g => `${g.subject} [${g.id}]`).join(' | '));
        }
      } catch (e) {
        console.warn('[Bridge] Erro ao listar grupos:', e?.message || e);
      }
    } else if (connection === 'close') {
      socketOpen = false;
      if (offlineTimer) {
        clearTimeout(offlineTimer);
        offlineTimer = null;
      }
      if (openFollowupTimer) {
        clearTimeout(openFollowupTimer);
        openFollowupTimer = null;
      }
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
  const pausedGroups = loadPausedGroups();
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
    scheduleOfflinePresence(1500);
    return res;
  };

  const unwrapMessage = unwrapMessageContent;

  const resolveQuotedTargetItem = async (ctxInfo, remoteJid) => {
    const quotedMsgId = ctxInfo?.stanzaId || '';
    if (!quotedMsgId) return { ok: false, error: 'Não encontrei o ID da mensagem marcada.' };

    const quotedInner = unwrapMessage(ctxInfo?.quotedMessage);
    const archived = findArchivedMessage(quotedMsgId, remoteJid);
    const qShortId = String(quotedMsgId).slice(-6).replace(/[^a-zA-Z0-9]/g, '') || 'q';
    const ts = archived?.ts || '';

    const hasImage = Boolean(quotedInner?.imageMessage || archived?.kind === 'image');
    const hasAudio = Boolean(quotedInner?.audioMessage || archived?.kind === 'audio');
    const captionOrText = getMessageText(quotedInner) || String(archived?.text || '').trim();

    if (hasImage) {
      if (archived?.localPath && fs.existsSync(archived.localPath)) {
        return {
          ok: true,
          item: { id: quotedMsgId, kind: 'image', ts, path: archived.localPath, text: captionOrText, fromQuoted: true }
        };
      }
      const targetMsg = archived?.rawMsg || (quotedInner?.imageMessage
        ? {
            key: {
              remoteJid,
              id: quotedMsgId,
              participant: ctxInfo?.participant || undefined,
              fromMe: !ctxInfo?.participant
            },
            message: quotedInner
          }
        : null);
      if (targetMsg) {
        try {
          const imgBuf = await downloadMediaMessage(
            targetMsg,
            'buffer',
            {},
            { reuploadRequest: sock.updateMediaMessage, logger: bridgeLogger }
          );
          const imgPath = path.join(INBOX_DIR, `img-${Date.now()}-${qShortId}.jpg`);
          fs.writeFileSync(imgPath, imgBuf);
          attachArchiveLocalPath(quotedMsgId, remoteJid, imgPath);
          return {
            ok: true,
            item: { id: quotedMsgId, kind: 'image', ts, path: imgPath, text: captionOrText, fromQuoted: true }
          };
        } catch (err) {
          console.warn('[Bridge] Falha ao baixar imagem marcada:', err?.message || err);
          if (captionOrText) {
            return {
              ok: true,
              warning: 'Não consegui baixar a imagem antiga do WhatsApp (talvez tenha expirado), então usei a legenda dela.',
              item: { id: quotedMsgId, kind: 'text', ts, text: `${captionOrText}\n[Nota: a imagem original não pôde ser baixada novamente do WhatsApp.]`, fromQuoted: true }
            };
          }
          return {
            ok: false,
            error: '⚠️ Não consegui baixar a imagem marcada (ela pode ter expirado no WhatsApp ou ser anterior ao arquivamento). Reenvie a foto ou descreva o pedido e mande */executar*.'
          };
        }
      }
      if (captionOrText) {
        return {
          ok: true,
          warning: 'A imagem antiga não estava disponível para download; usei a legenda dela.',
          item: { id: quotedMsgId, kind: 'text', ts, text: captionOrText, fromQuoted: true }
        };
      }
      return {
        ok: false,
        error: '⚠️ Essa imagem marcada não tem mídia acessível para download. Reenvie a foto e use */executar*.'
      };
    }

    if (hasAudio) {
      const audioMeta = quotedInner?.audioMessage || archived?.rawMsg?.message?.audioMessage || {};
      const inferred = getAudioExtAndMime(audioMeta);
      const mimeType = archived?.mimeType || inferred.mimeType;
      const ext = inferred.ext;
      const seconds = Number(audioMeta?.seconds || archived?.seconds || 0);

      if (archived?.localPath && fs.existsSync(archived.localPath)) {
        return {
          ok: true,
          item: { id: quotedMsgId, kind: 'audio', ts, path: archived.localPath, mimeType, seconds, fromQuoted: true }
        };
      }
      const targetMsg = archived?.rawMsg || (quotedInner?.audioMessage
        ? {
            key: {
              remoteJid,
              id: quotedMsgId,
              participant: ctxInfo?.participant || undefined,
              fromMe: !ctxInfo?.participant
            },
            message: quotedInner
          }
        : null);
      if (targetMsg) {
        try {
          const audioBuf = await downloadMediaMessage(
            targetMsg,
            'buffer',
            {},
            { reuploadRequest: sock.updateMediaMessage, logger: bridgeLogger }
          );
          const audioPath = path.join(INBOX_DIR, `audio-${Date.now()}-${qShortId}${ext}`);
          fs.writeFileSync(audioPath, audioBuf);
          attachArchiveLocalPath(quotedMsgId, remoteJid, audioPath);
          return {
            ok: true,
            item: { id: quotedMsgId, kind: 'audio', ts, path: audioPath, mimeType, seconds, fromQuoted: true }
          };
        } catch (err) {
          console.warn('[Bridge] Falha ao baixar áudio marcado:', err?.message || err);
          return {
            ok: false,
            error: '⚠️ Não consegui baixar o áudio marcado (ele pode ter expirado no WhatsApp ou ser anterior ao arquivamento). Reenvie o áudio e use */executar*.'
          };
        }
      }
      return {
        ok: false,
        error: '⚠️ Esse áudio marcado não tem mídia acessível para download. Reenvie o áudio e use */executar*.'
      };
    }

    if (captionOrText) {
      return {
        ok: true,
        item: { id: quotedMsgId, kind: 'text', ts, text: captionOrText, fromQuoted: true }
      };
    }

    if (quotedInner?.videoMessage || archived?.kind === 'video') {
      return { ok: false, error: '⚠️ Ainda não executo vídeos marcados sem legenda. Descreva o que quer ou envie como texto/áudio/print.' };
    }
    if (quotedInner?.documentMessage || archived?.kind === 'document') {
      return { ok: false, error: '⚠️ Ainda não executo documentos marcados sem legenda. Envie a instrução em texto/áudio junto ou use `/executar <instrução>`.' };
    }

    return {
      ok: false,
      error: '⚠️ Não consegui ler o conteúdo dessa mensagem marcada (ela pode ser anterior ao arquivamento local ou de um tipo não suportado). Reenvie ou copie o texto e mande */executar*.'
    };
  };

  const enqueueItem = (jid, item) => {
    const list = pendingQueueByGroup.get(jid) || [];
    list.push(item);
    pendingQueueByGroup.set(jid, list);
    savePendingQueueMap(pendingQueueByGroup);
    return list.length;
  };

  const runBatch = async (batch) => {
    const { remoteJid, quotedMsg, itemsToRun, fromAutoQueue, fromQuoted, preservedDraftCount, extraWarning, customPrompt, customTitle } = batch;
    const linkedMsgIds = new Set();
    for (const item of itemsToRun) {
      if (item?.id && !item.ephemeral) linkedMsgIds.add(item.id);
    }
    if (quotedMsg?.key?.id) linkedMsgIds.add(quotedMsg.key.id);

    const trackReply = async (content, quoted) => {
      const r = await sendReply(remoteJid, content, quoted);
      if (r?.key?.id) linkedMsgIds.add(r.key.id);
      return r;
    };

    activeTaskRunning = true;
    activeTaskInfo = {
      summary: customTitle || summarizeBatch(itemsToRun),
      startedAt: Date.now()
    };
    let checkpoint = null;
    try {
      const audioCount = itemsToRun.filter((x) => x.kind === 'audio').length;
      const itemLabel = itemsToRun.length === 1 ? '1 item' : `${itemsToRun.length} itens`;
      const audioHint = audioCount > 0 ? ` Interpretando ${audioCount} áudio${audioCount > 1 ? 's' : ''}...` : '';
      const prefix = fromAutoQueue
        ? '🚀 Tarefa anterior finalizada! Iniciando agora a próxima da fila'
        : (fromQuoted ? '🚀 Executando mensagem marcada' : '🚀 Executando tarefa');
      const startParts = [customTitle ? `${prefix}: ${customTitle}` : `${prefix} (${itemLabel}).${audioHint}`];
      if (extraWarning) startParts.push(`⚠️ ${extraWarning}`);
      if (preservedDraftCount > 0) {
        startParts.push(`📌 ${preservedDraftCount === 1 ? 'Seu 1 item no rascunho continua salvo' : `Seus ${preservedDraftCount} itens no rascunho continuam salvos`} em */fila*.`);
      }
      await trackReply({ text: startParts.join('\n') }, quotedMsg);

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
        if (activeTaskInfo && !customTitle) activeTaskInfo.summary = summarizeBatch(itemsToRun);
        await trackReply({ text: `📝 *Áudio(s) interpretado(s):*\n${audioLines.join('\n')}`.slice(0, 3500) });
      }

      let finalPrompt = customPrompt || '';
      let titleHint = customTitle || '';
      if (!finalPrompt) {
        const promptLines = [
          fromQuoted
            ? '[Mensagem marcada (respondida) diretamente pelo usuário com /executar — mesmo que enviada antes ou durante pausa (antigravity sair). Trate a mensagem marcada (e qualquer instrução extra abaixo) como uma única tarefa coesa.]'
            : '[Itens enviados em sequência antes de /executar — trate TUDO como uma única tarefa coesa. Quando houver prints/imagens acima de áudios ou textos explicativos, analise todas as imagens em conjunto e ligue cada ponto explicado nos áudios/textos aos prints correspondentes, como no chat do Antigravity.]'
        ];
        itemsToRun.forEach((item, idx) => {
          const n = idx + 1;
          const when = item.fromQuoted && item.ts ? ` [enviada em ${formatShortTimestamp(item.ts)}]` : '';
          if (item.kind === 'image') {
            const cap = item.text ? ` | Legenda: ${item.text}` : '';
            promptLines.push(`[${n}] Imagem${when}: ${item.path}${cap}`);
            if (!titleHint && item.text) titleHint = item.text;
          } else if (item.kind === 'audio') {
            const dur = item.seconds ? ` (${formatDuration(item.seconds)})` : '';
            if (item.transcript) {
              promptLines.push(`[${n}] Áudio${dur}${when} — transcrição: "${item.transcript}" (arquivo original para conferir se necessário: ${item.path})`);
              if (!titleHint) titleHint = item.transcript;
            } else {
              promptLines.push(`[${n}] Áudio${dur}${when} — leia/ouça diretamente o arquivo: ${item.path}${item.transcriptError ? ` (erro na transcrição automática: ${item.transcriptError})` : ''}`);
            }
          } else {
            const label = item.fromQuoted ? `Mensagem marcada${when}` : 'Texto';
            promptLines.push(`[${n}] ${label}: ${item.text}`);
            if (!titleHint && item.text) titleHint = item.text;
          }
        });
        finalPrompt = promptLines.join('\n');
      }

      const cpTitle = customTitle || summarizeBatch(itemsToRun);
      checkpoint = capturePreTaskSnapshot(cpTitle, remoteJid, [...linkedMsgIds]);
      upsertCheckpoint(checkpoint);

      const result = await dispatchToAntigravity(
        finalPrompt,
        cfg,
        async (progressText) => {
          await trackReply({ text: progressText });
        },
        (convId) => {
          if (checkpoint) {
            checkpoint.convId = convId;
            checkpoint.messageIds = [...new Set([...(checkpoint.messageIds || []), ...linkedMsgIds])];
            upsertCheckpoint(checkpoint);
          }
        },
        titleHint || 'Tarefa via WhatsApp'
      );
      const replyText = typeof result === 'string' ? result : result.text;
      const editedPaths = typeof result === 'object' && Array.isArray(result.editedFilePaths) ? result.editedFilePaths : [];
      const finalized = finalizeTaskCheckpoint(checkpoint, editedPaths, [...linkedMsgIds]);
      const hasRevertibleChanges = hasCheckpointChanges(finalized);
      const revertHint = hasRevertibleChanges
        ? `\n\n_↩️ Para desfazer esta alteração, marque esta mensagem e envie */reverter*._`
        : '';
      const finalMsg = await trackReply({ text: `✅ ${replyText}${revertHint}`.slice(0, 3950) }, quotedMsg);
      if (finalized && finalMsg?.key?.id) {
        finalized.messageIds = [...new Set([...(finalized.messageIds || []), finalMsg.key.id])];
        upsertCheckpoint(finalized);
      }
    } catch (err) {
      console.error('[Bridge] Erro ao executar fila:', err);
      if (checkpoint) finalizeTaskCheckpoint(checkpoint, [], [...linkedMsgIds]);
      await trackReply({ text: `❌ Erro na tarefa: ${err?.message || err}` }, quotedMsg).catch(() => {});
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

  const executeQueuedTask = async (remoteJid, quotedMsg, extraText = '', ctxInfo = null) => {
    const queued = [...(pendingQueueByGroup.get(remoteJid) || [])];
    const extraClean = String(extraText || '').trim();
    const quotedMsgId = ctxInfo?.stanzaId || '';

    // Se o usuário marcou uma mensagem que NÃO está no rascunho atual (ex.: enviada em "antigravity sair" ou mais antiga),
    // executa exatamente a mensagem marcada (preservando o rascunho intacto em /fila).
    if (quotedMsgId && !isQuotedItemInDraft(queued, quotedMsgId)) {
      const resolved = await resolveQuotedTargetItem(ctxInfo, remoteJid);
      if (!resolved.ok) {
        await sendReply(remoteJid, { text: resolved.error }, quotedMsg);
        return;
      }
      const itemsToRun = [resolved.item];
      if (extraClean) {
        itemsToRun.push({
          id: `exec-extra-${Date.now()}`,
          kind: 'text',
          ts: new Date().toISOString(),
          text: extraClean,
          ephemeral: true
        });
      }
      const batch = {
        remoteJid,
        quotedMsg,
        itemsToRun,
        fromQuoted: true,
        preservedDraftCount: queued.length,
        extraWarning: resolved.warning || ''
      };
      if (activeTaskRunning) {
        executionQueue.push(batch);
        const pos = executionQueue.length;
        const draftNote = queued.length > 0 ? `\n📌 ${queued.length === 1 ? 'Seu 1 item no rascunho continua salvo' : `Seus ${queued.length} itens no rascunho continuam salvos`} em */fila*.` : '';
        await sendReply(
          remoteJid,
          { text: `⏳ Já há uma tarefa rodando agora.\nColoquei a *mensagem marcada* na fila automática (posição #${pos}).\nAssim que a atual terminar, ela inicia sozinha e eu te aviso aqui!${draftNote}` },
          quotedMsg
        );
        return;
      }
      await runBatch({ ...batch, fromAutoQueue: false });
      return;
    }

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
        { text: '📭 A fila está vazia. Envie texto, imagem ou áudio primeiro (ou marque uma mensagem anterior) e mande */executar*.' },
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
    const first = messages?.[0];
    if (first && (first.key?.remoteJid === cfg.groupJid || type === 'notify')) {
      console.log(`[Bridge RAW upsert] type=${type} count=${messages?.length || 0} jid=${first?.key?.remoteJid || ''} fromMe=${Boolean(first?.key?.fromMe)} hasMsg=${Boolean(first?.message)}`);
    }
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
        if (/^(⚙️|🎙️|📝|✅|❌|🖼️|📋|🔄|✏️|🛠️|📊|📦|ℹ️|💬|📖|🌐|🤖|⏳|📥|📭|🗑️|🚀|📌|❓|🧹|↩️|🔁|⚠️|😴|👋)\s/.test(commandText.trim())) continue;

        // Modo conversa normal / pausa ("antigravity sair" / "antigravity entrar")
        // Verificado antes de baixar mídias ou enfileirar qualquer item.
        const presenceCmd = inner.imageMessage ? null : parsePresenceCommand(commandText);
        if (presenceCmd) {
          const isPaused = pausedGroups.has(remoteJid);
          const draftCount = (pendingQueueByGroup.get(remoteJid) || []).length;
          if (presenceCmd === 'leave') {
            if (isPaused) {
              await sendReply(
                remoteJid,
                { text: 'ℹ️ Já estou fora deste grupo (modo *conversa normal*). Envie *antigravity entrar* (ou */entrar*) quando quiser me ativar.' },
                msg
              );
            } else {
              pausedGroups.add(remoteJid);
              savePausedGroups(pausedGroups);
              const notes = [
                '😴 *Antigravity saiu da escuta neste grupo.*',
                'O grupo agora está em *conversa normal*: vou ignorar mensagens, imagens e áudios (nada entra na fila e nada será interpretado como tarefa).'
              ];
              if (draftCount > 0) {
                notes.push(`📌 Mantive ${draftCount} ${draftCount === 1 ? 'item salvo' : 'itens salvos'} no rascunho para quando eu voltar.`);
              }
              if (activeTaskRunning) {
                notes.push('⏳ A tarefa já em execução vai terminar normalmente.');
              }
              notes.push('Para voltar a usar o Antigravity, envie *antigravity entrar* (ou */entrar*). Depois, se quiser transformar alguma mensagem daqui em tarefa, é só marcá-la e enviar */executar*.');
              await sendReply(remoteJid, { text: notes.join('\n\n') }, msg);
            }
            continue;
          }
          if (presenceCmd === 'enter') {
            if (!isPaused) {
              await sendReply(
                remoteJid,
                { text: '✅ Já estou ativo neste grupo! Mande suas mensagens normalmente e use */executar* para iniciar.' },
                msg
              );
            } else {
              pausedGroups.delete(remoteJid);
              savePausedGroups(pausedGroups);
              const notes = [
                '👋 *Antigravity entrou de volta neste grupo!*',
                'Voltei a escutar normalmente (tudo entra na fila e só começa com */executar*).'
              ];
              if (draftCount > 0) {
                notes.push(`📌 Há ${draftCount} ${draftCount === 1 ? 'item aguardando' : 'itens aguardando'} no rascunho — envie */fila* para ver ou */executar* para rodar.`);
              }
              await sendReply(remoteJid, { text: notes.join('\n\n') }, msg);
            }
            continue;
          }
          if (presenceCmd === 'status') {
            const statusText = isPaused
              ? '😴 *Status:* Pausado (modo *conversa normal*).\nEnvie *antigravity entrar* (ou */entrar*) para voltar a escutar.'
              : '✅ *Status:* Ativo (escutando e salvando itens na fila para */executar*).\nEnvie *antigravity sair* (ou */sair*) para pausar.';
            await sendReply(remoteJid, { text: statusText }, msg);
            continue;
          }
        }

        // Arquiva passivamente (sem baixar mídia, sem gastar Groq Whisper e sem responder) para permitir marcar qualquer mensagem antiga com /executar
        const shouldArchive = Boolean(
          inner.imageMessage ||
          inner.audioMessage ||
          (!parseSlashCommand(commandText) && commandText.trim())
        );
        if (shouldArchive) {
          const archiveEntry = buildArchivedMessageEntry(msg, inner, remoteJid, commandText, tsSec);
          if (archiveEntry) recordArchivedMessage(archiveEntry);
        }

        // Enquanto pausado, ignora tudo em silêncio (sem baixar mídias, sem transcrever áudio e sem responder)
        if (pausedGroups.has(remoteJid)) {
          continue;
        }

        const shortId = String(msgId).slice(-6).replace(/[^a-zA-Z0-9]/g, '') || 'x';
        const ctxInfo = getContextInfo(inner);

        // Suporte a imagem enviada no grupo (sempre entra na fila; só executa se legenda começar com /executar)
        if (inner.imageMessage) {
          const imgBuf = await downloadMediaMessage(msg, 'buffer', {});
          const imgPath = path.join(INBOX_DIR, `img-${Date.now()}-${shortId}.jpg`);
          fs.writeFileSync(imgPath, imgBuf);
          attachArchiveLocalPath(msgId, remoteJid, imgPath);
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
          attachArchiveLocalPath(msgId, remoteJid, audioPath);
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
            executeQueuedTask(remoteJid, msg, parsedCmd.rest, ctxInfo).catch((err) => {
              console.error('[Bridge] Erro ao disparar tarefa via /executar:', err);
            });
            continue;
          }
          if (parsedCmd.cmd === '/checkpoints' || parsedCmd.cmd === '/historico') {
            await sendReply(remoteJid, { text: formatCheckpointList(remoteJid) }, msg);
            continue;
          }
          if (parsedCmd.cmd === '/reverter' || parsedCmd.cmd === '/desfazer') {
            const ctxInfo =
              inner.extendedTextMessage?.contextInfo ||
              inner.imageMessage?.contextInfo ||
              inner.audioMessage?.contextInfo ||
              null;
            const quotedMsgId = ctxInfo?.stanzaId || '';
            const quotedInner = unwrapMessage(ctxInfo?.quotedMessage);
            const quotedText = String(
              quotedInner?.conversation ||
              quotedInner?.extendedTextMessage?.text ||
              quotedInner?.imageMessage?.caption ||
              ''
            ).trim();
            const rest = String(parsedCmd.rest || '').trim();
            const restNorm = rest.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

            if (restNorm === 'lista' || restNorm === 'listar' || restNorm === 'historico') {
              await sendReply(remoteJid, { text: formatCheckpointList(remoteJid) }, msg);
              continue;
            }

            if (!quotedMsgId && !rest) {
              await sendReply(remoteJid, { text: formatCheckpointList(remoteJid) }, msg);
              continue;
            }

            const matchedByQuote = quotedMsgId ? findCheckpointByMessageId(quotedMsgId) : null;
            const isLastShortcut = /^ultim[oa]$/i.test(restNorm);
            const numMatch = rest.match(/^#?(\d{1,2})$/);
            const bareHashMatch = rest.match(/^([0-9a-f]{7,40})$/i);

            // Reversão parcial com instrução em linguagem natural (ex.: "/reverter só a parte do CSS")
            if (rest && !isLastShortcut && !numMatch && !bareHashMatch) {
              const ctxLines = [`[Pedido de REVERSÃO PARCIAL via WhatsApp: "${rest}"]`];
              if (matchedByQuote) {
                ctxLines.push(`Tarefa marcada: ${matchedByQuote.title}`);
                if (matchedByQuote.commits?.length) {
                  ctxLines.push(`Commits dessa tarefa: ${matchedByQuote.commits.map((c) => `${c.short} (${c.subject})`).join(' | ')}`);
                }
                if (matchedByQuote.editedFiles?.length) {
                  ctxLines.push(`Arquivos dessa tarefa: ${matchedByQuote.editedFiles.join(', ')}`);
                }
                if (matchedByQuote.beforeHead) ctxLines.push(`HEAD antes: ${matchedByQuote.beforeHead.slice(0, 7)} | HEAD depois: ${(matchedByQuote.afterHead || '').slice(0, 7)}`);
              }
              if (quotedText) ctxLines.push(`Mensagem marcada:\n"${quotedText.slice(0, 900)}"`);
              ctxLines.push('Instrução: reverta APENAS a parte solicitada pelo usuário acima, preservando todo o restante do projeto e sem desfazer alterações não relacionadas. Commit e push se o repositório estiver sincronizado com origin.');
              const partialBatch = {
                remoteJid,
                quotedMsg: msg,
                itemsToRun: [{ id: msgId, kind: 'text', ts: new Date().toISOString(), text: `/reverter ${rest}` }],
                customPrompt: ctxLines.join('\n'),
                customTitle: `Reversão parcial: ${rest.slice(0, 50)}`
              };
              if (activeTaskRunning) {
                executionQueue.push(partialBatch);
                await sendReply(
                  remoteJid,
                  { text: `⏳ Tarefa em execução agora. Coloquei a reversão parcial na fila automática (posição #${executionQueue.length}).` },
                  msg
                );
              } else {
                runBatch({ ...partialBatch, fromAutoQueue: false }).catch((err) => {
                  console.error('[Bridge] Erro na reversão parcial:', err);
                });
              }
              continue;
            }

            // Reversão determinística completa (instantânea via Git)
            if (activeTaskRunning) {
              await sendReply(
                remoteJid,
                { text: '⏳ Há uma tarefa em execução agora. Para evitar conflito no Git, aguarde ela terminar e envie */reverter* novamente.' },
                msg
              );
              continue;
            }

            let targetCp = matchedByQuote;
            let explicitCommits = null;
            let explicitLabel = '';

            if (!targetCp && isLastShortcut) {
              targetCp = getListableCheckpoints(remoteJid).find((cp) => !cp.reverted && hasCheckpointChanges(cp)) || null;
              if (!targetCp) {
                await sendReply(remoteJid, { text: '📭 Nenhuma alteração ativa encontrada nos checkpoints para reverter.' }, msg);
                continue;
              }
            } else if (!targetCp && numMatch) {
              const idx = Number(numMatch[1]) - 1;
              const list = getListableCheckpoints(remoteJid);
              targetCp = list[idx] || null;
              if (!targetCp) {
                await sendReply(remoteJid, { text: `❓ Checkpoint #${numMatch[1]} não encontrado. Envie */reverter lista* para ver os números.` }, msg);
                continue;
              }
            } else if (!targetCp && bareHashMatch) {
              const sha = bareHashMatch[1].toLowerCase();
              if (!tryRunGit(['cat-file', '-e', `${sha}^{commit}`], 4000).ok) {
                await sendReply(remoteJid, { text: `❓ Commit \`${sha}\` não encontrado no repositório.` }, msg);
                continue;
              }
              explicitCommits = [sha];
              explicitLabel = `Commit ${sha.slice(0, 7)}`;
            } else if (!targetCp && quotedMsgId) {
              const hashes = extractExplicitCommitHashes(quotedText);
              if (hashes.length >= 1 && hashes.length <= 5) {
                explicitCommits = hashes;
                explicitLabel = `Commits da mensagem marcada (${hashes.map((h) => h.slice(0, 7)).join(', ')})`;
              } else {
                await sendReply(
                  remoteJid,
                  {
                    text:
                      `⚠️ Não encontrei checkpoint automático para essa mensagem (ela pode ser anterior ao */reverter*).\n\n` +
                      `Você pode:\n` +
                      `• Enviar */reverter ultimo*\n` +
                      `• Enviar */reverter lista* e escolher */reverter #N*\n` +
                      `• Marcar a mensagem e explicar o que desfazer: */reverter <detalhe>*`
                  },
                  msg
                );
                continue;
              }
            }

            const revertRes = executeDeterministicRevert(targetCp, {
              groupJid: remoteJid,
              triggerMsgId: msgId,
              explicitCommits,
              label: explicitLabel
            });
            const revReply = await sendReply(remoteJid, { text: revertRes.text }, msg);
            if (revertRes.ok && revertRes.redoCheckpointId && revReply?.key?.id) {
              const list = loadCheckpoints();
              const redo = list.find((x) => x.id === revertRes.redoCheckpointId);
              if (redo) {
                redo.messageIds = [...new Set([...(redo.messageIds || []), revReply.key.id])];
                upsertCheckpoint(redo);
              }
            }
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
        const hasQuotedMsg = Boolean(ctxInfo?.stanzaId);
        if (((pendingQueueByGroup.get(remoteJid) || []).length > 0 || hasQuotedMsg) && /^(pode\s+)?execut(ar|e)(\s+a\s+tarefa)?[.!]?$/.test(normText)) {
          executeQueuedTask(remoteJid, msg, '', ctxInfo).catch((err) => {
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
