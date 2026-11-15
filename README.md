# AcessiWeb — Acessibilidade com IA

Extensão para Chrome que promove acessibilidade em sites e sistemas web para pessoas com deficiência visual. Projeto de TCC — PUC Minas ICEI, 2026.

## Funcionalidades

- **Leitura de texto** do trecho selecionado, ao passar o mouse, ao navegar com Tab ou da página inteira, com voz IA da ElevenLabs
- **Descrição de imagens** por IA (clique com o botão direito em uma imagem ou use o atalho de teclado)
- **Atalhos de teclado** para usar a extensão sem o mouse
- **Alto contraste**
- **Ajuste do tamanho da fonte**

## Atalhos de teclado

| Função | Atalho padrão |
|---|---|
| Ler o texto selecionado ou, sem seleção, o elemento em foco | `Alt+Shift+L` |
| Parar a leitura | `Alt+Shift+S` |
| Descrever a imagem em foco | `Alt+Shift+D` |
| Ler a página inteira | `Alt+Shift+G` |
| Ligar ou desligar a leitura ao navegar com Tab | sem tecla padrão |
| Ligar ou desligar o alto contraste | sem tecla padrão |
| Aumentar e diminuir o tamanho da fonte | sem tecla padrão |

O Chrome permite sugerir no máximo quatro atalhos por extensão. Os demais, e a troca de qualquer tecla, são configurados em `chrome://extensions/shortcuts` (o painel da extensão tem o botão **Alterar atalhos**, que abre essa página). No Mac, `Alt` é a tecla `Option`.

Como cada atalho se comporta:

- **Descrever imagem** escolhe, nesta ordem: a imagem em foco (ou dentro do link ou botão em foco), a imagem sob o mouse e, por fim, a maior imagem visível na tela.
- **Ler a página inteira** lê o conteúdo principal (ignora menus, laterais e rodapé) em trechos. Depois de cerca de 4 mil caracteres ela faz uma pausa, para não consumir a cota de voz sem a pessoa querer; o mesmo atalho continua de onde parou. Depois de **Parar**, o atalho também retoma do trecho interrompido.
- **Ler ao navegar com Tab** anuncia o tipo e o texto do elemento que recebe o foco ("Link: Leia mais"). Só responde ao teclado, não a cliques. É pensada para quem não usa leitor de tela; com NVDA ou outro leitor ligado, as duas vozes se sobrepõem.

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
