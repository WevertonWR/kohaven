# Ponte WhatsApp Pessoal -> Antigravity (Sem WhatsApp Business)

Conecta seu WhatsApp pessoal via **QR Code** (Baileys) a um grupo específico para enviar comandos de **texto ou áudio** diretamente para o Antigravity no seu PC.

## Como configurar em 3 passos

1. **Crie o grupo no WhatsApp:**
   - Crie um grupo só seu no WhatsApp (ex.: `Korhaven Comando`).
2. **Configure o `config.json`:**
   - Copie `config.example.json` para `config.json`:
     - `groupName`: nome exato do grupo (ex.: `"Korhaven Comando"`)
     - `allowedSenders`: lista com o seu número com DDI+DDD (ex.: `["5587999999999"]`) para ninguém mais mandar comandos
     - `groqApiKey`: sua chave do Groq (para transcrever áudios automaticamente)
     - `lsAddress`, `csrfToken`, `projectId`: preenchidos automaticamente se iniciado pelo Antigravity (ou via variáveis de ambiente `ANTIGRAVITY_LS_ADDRESS`, `ANTIGRAVITY_CSRF_TOKEN`, `ANTIGRAVITY_PROJECT_ID`).
3. **Instale e rode:**
   ```powershell
   cd whatsapp-bridge
   npm.cmd install
   npm.cmd start
   ```
   Escaneie o **QR Code** no terminal com seu WhatsApp (**Aparelhos Conectados**).

## Fluxo de comandos no grupo

Nenhuma mensagem (texto, imagem ou áudio) inicia tarefa sozinha — tudo entra na fila aguardando **`/executar`**:

- `/executar` (ou `/executar instrução extra`) — Interpreta os áudios da fila (Groq Whisper), junta imagens, áudios e textos em sequência e dispara a tarefa no Antigravity. Também pode ser usado **marcando/respondendo** qualquer mensagem anterior (inclusive enviada durante `antigravity sair`) para executar só ela, preservando o rascunho atual em `/fila`.
- `/reverter` — Marque a mensagem de uma alteração (áudio/texto/foto ou resposta do bot) e envie `/reverter` para desfazer os commits e arquivos daquela tarefa (com backup e suporte a refazer). Também aceita reversão parcial (`/reverter só o CSS`) e atalhos (`/reverter ultimo`, `/reverter lista`, `/reverter #1`, `/reverter <hash>`).
- `/fila` — Lista o que está aguardando `/executar`.
- `/cancelar` — Descarta os itens da fila atual.
- `/progresso` (ou `/status`) — Status da tarefa em execução/concluída.
- `/atualizacao` — Resumo da última entrega e commits recentes.
- `/novo` — Limpa o histórico recente da conversa no WhatsApp.
- `antigravity sair` (ou `/sair`) / `antigravity entrar` (ou `/entrar`) — Pausa ou reativa a escuta no grupo para usar como conversa normal (persiste em `bridge-state.json`). Enquanto pausado, nada é respondido/baixado/transcrito, mas as mensagens ficam indexadas em `message-archive.json` para você poder marcá-las depois com `/executar`. Use `/antigravity` para ver o status.
- `/ajuda` — Lista todos os comandos.
