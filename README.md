# AcessiWeb — Acessibilidade com IA

Extensão para Chrome que promove acessibilidade em sites e sistemas web para pessoas com deficiência visual. Projeto de TCC — PUC Minas ICEI, 2026.

## Funcionalidades

- **Leitura de texto** do trecho selecionado ou ao passar o mouse, com voz IA da ElevenLabs
- **Descrição de imagens** por IA (clique com o botão direito em uma imagem)
- **Alto contraste**
- **Ajuste do tamanho da fonte**

## Estrutura

```
tcc-extension/        Extensão do Chrome (Manifest V3)
supabase/functions/   Edge Functions que acessam os serviços de IA
  text-to-speech/     Gera o áudio da leitura com a ElevenLabs
  describe-image/     Gera a descrição de imagens
```

As chaves das APIs de IA ficam apenas como secrets nas Edge Functions do Supabase; a extensão usa somente a anon key pública (`tcc-extension/config.js`).

## Como instalar a extensão

1. Abra `chrome://extensions` e ative o **Modo do desenvolvedor**.
2. Clique em **Carregar sem compactação** e selecione a pasta `tcc-extension`.

## Edge Functions

Configure os secrets e publique as funções com o Supabase CLI:

```bash
supabase secrets set ELEVENLABS_API_KEY=... OPENAI_API_KEY=...
supabase functions deploy text-to-speech
supabase functions deploy describe-image
```
