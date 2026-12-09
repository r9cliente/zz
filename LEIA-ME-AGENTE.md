# Guia Rápido do Agente — ConsorcioBot Pro

Este pacote instala tudo o que você precisa para rodar o seu **próprio assistente de consórcio com WhatsApp + Painel CRM** no Windows, sem depender de conhecimento técnico ou scripts manuais.

---

## Como instalar no Windows (em 1 único instalador `.exe`)

### 1. Executar o Instalador Oficial (`.exe`)
1. Clique duas vezes no arquivo **`ConsorcioBot-Instalador-...exe`** (ou `ConsorcioBot-Agentes.exe`).
2. Confira sua chave de licença pré-ativada (`CBPRO-...`), escolha a pasta de instalação e clique em **Instalar Agora**.
   *(Se você extraiu manualmente o pacote portátil `.zip`, execute **`Instalar ConsorcioBot.exe`** dentro da pasta extraída.)*
3. O instalador verifica e instala automaticamente o que estiver faltando:
   - **Node.js 18+** (via WinGet ou modo portátil em `tools\node\`)
   - **Google Chrome / Microsoft Edge** (para conectar o WhatsApp Web e gerar os Cards PNG)
   - **FFmpeg** (para entender e enviar áudios PTT no WhatsApp)
   - Dependências do projeto, configuração de licença e atalhos do Windows

### 2. Iniciar e conectar seu WhatsApp (`ConsorcioBot Pro.exe`)
1. Ao concluir a instalação, marque para abrir automaticamente ou use o atalho **`ConsorcioBot Pro`** criado na sua Área de Trabalho (`ConsorcioBot Pro.exe`).
2. O painel web abrirá em `http://localhost:3000`.
3. Caso ainda não tenha informado sua chave API Gemini na tela de instalação, acesse **Configurações** e cole sua `GEMINI_KEY`.
4. Na aba **WhatsApp**, leia o **QR Code** com o WhatsApp do seu aparelho.

---

## Executáveis do dia a dia (Windows)

| Executável | Para que serve |
| --- | --- |
| **`ConsorcioBot Pro.exe`** | Inicia o bot em produção (`dist/index.cjs`) e abre o painel web no navegador (se já estiver rodando, apenas abre o painel). |
| **`Parar ConsorcioBot.exe`** | Encerra com segurança somente a instância do bot desta pasta. |
| **`Atualizar ConsorcioBot.exe`** | Encerra o bot, atualiza dependências, recompila o servidor e oferece reiniciar. |
| **`Instalar ConsorcioBot.exe`** | Reconfigura ou reinstala dependências, atalhos e `.env`. |
| **`Desinstalar ConsorcioBot.exe`** | Remove atalhos e, mediante confirmação, dependências ou dados locais. |

---

## Solução rápida de problemas

- **Erro ao baixar/enviar áudio no WhatsApp:** Execute **`Instalar ConsorcioBot.exe`** novamente para garantir que `tools\ffmpeg\bin\ffmpeg.exe` ou `C:\ffmpeg\bin\ffmpeg.exe` esteja ativo.
- **Porta 3000 ocupada:** Edite `PORT=3001` no arquivo `.env` (ou rode `Instalar ConsorcioBot.exe` informando outra porta) e inicie pelo **`ConsorcioBot Pro.exe`**.
- **Aviso do Windows SmartScreen em arquivos novos:** Clique em **"Mais informações"** → **"Executar assim mesmo"**.
