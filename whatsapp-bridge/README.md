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
