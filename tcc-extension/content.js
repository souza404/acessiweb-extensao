/**
 * AcessiWeb - Content Script
 * Executa no contexto da página web visitada pelo usuário.
 * Funcionalidades: Text-to-Speech, ajuste de contraste, ajuste de fonte.
 */

// ─── Estado da extensão ───────────────────────────────────────────────────────
let ttsActive = false;
let contrastActive = false;
let currentFontScale = 1.0;
const FONT_STEP = 0.1;

// Áudio da voz IA (ElevenLabs)
let currentAudio = null;
// Identifica a leitura mais recente, para descartar áudios que chegam depois de um "Parar"
let speechRequestId = 0;

// ─── Text-to-Speech ───────────────────────────────────────────────────────────

/**
 * Lê o texto em voz alta usando a voz IA da ElevenLabs, via Edge Function do Supabase.
 * @param {string} text - Texto a ser lido.
 */
async function speak(text) {
  if (!text || text.trim() === "") return;
  stopSpeech();
  const requestId = speechRequestId;

  try {
    const response = await callSupabaseFunction("text-to-speech", { text });

    if (!response.ok) {
      console.warn("AcessiWeb: falha na ElevenLabs.", response.status);
      return;
    }

    const blob = await response.blob();
    // Outra leitura começou (ou o usuário parou) enquanto o áudio era gerado
    if (requestId !== speechRequestId) return;

    const url = URL.createObjectURL(blob);
    currentAudio = new Audio(url);
    currentAudio.addEventListener("ended", () => URL.revokeObjectURL(url));
    await currentAudio.play();
  } catch (error) {
    console.warn("AcessiWeb: erro ao chamar ElevenLabs.", error);
  }
}

/**
 * Para a leitura em andamento.
 */
function stopSpeech() {
  speechRequestId++;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
}

/**
 * Lê o texto atualmente selecionado na página.
 */
function readSelectedText() {
  const selected = window.getSelection().toString().trim();
  if (selected) {
    speak(selected);
  } else {
    speak("Nenhum texto selecionado. Por favor, selecione um texto na página para ouvir.");
  }
}

// ─── Alto Contraste ───────────────────────────────────────────────────────────

const HIGH_CONTRAST_STYLE_ID = "acessiweb-high-contrast";

/**
 * Ativa o modo de alto contraste na página.
 */
function enableHighContrast() {
  if (document.getElementById(HIGH_CONTRAST_STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = HIGH_CONTRAST_STYLE_ID;
  style.textContent = `
    html, body, * {
      background-color: #000000 !important;
      color: #FFFF00 !important;
      border-color: #FFFF00 !important;
      outline-color: #FFFF00 !important;
    }
    a, a * {
      color: #00FFFF !important;
    }
    img, video, canvas, svg {
      filter: contrast(1.5) brightness(1.2) !important;
    }
    input, textarea, select, button {
      background-color: #111111 !important;
      color: #FFFF00 !important;
      border: 1px solid #FFFF00 !important;
    }
  `;
  document.head.appendChild(style);
  contrastActive = true;
}

/**
 * Desativa o modo de alto contraste.
 */
function disableHighContrast() {
  const style = document.getElementById(HIGH_CONTRAST_STYLE_ID);
  if (style) style.remove();
  contrastActive = false;
}

/**
 * Alterna o modo de alto contraste.
 */
function toggleHighContrast() {
  if (contrastActive) {
    disableHighContrast();
  } else {
    enableHighContrast();
  }
  return contrastActive;
}

// ─── Ajuste de Tamanho de Fonte ───────────────────────────────────────────────

const FONT_STYLE_ID = "acessiweb-font-scale";

/**
 * Aplica a escala de fonte a todos os elementos da página.
 * @param {number} scale - Fator de escala (ex: 1.2 = 20% maior).
 */
function applyFontScale(scale) {
  let style = document.getElementById(FONT_STYLE_ID);
  if (!style) {
    style = document.createElement("style");
    style.id = FONT_STYLE_ID;
    document.head.appendChild(style);
  }

  // Usa zoom no elemento raiz para escalar tudo proporcionalmente
  style.textContent = `
    html {
      font-size: ${scale * 100}% !important;
    }
    *, *::before, *::after {
      font-size: inherit;
    }
  `;
  currentFontScale = scale;
}

/**
 * Aumenta a fonte em um passo.
 */
function increaseFontSize() {
  const newScale = Math.min(currentFontScale + FONT_STEP, 2.0); // Máximo 200%
  applyFontScale(parseFloat(newScale.toFixed(2)));
  return currentFontScale;
}

/**
 * Diminui a fonte em um passo.
 */
function decreaseFontSize() {
  const newScale = Math.max(currentFontScale - FONT_STEP, 0.5); // Mínimo 50%
  applyFontScale(parseFloat(newScale.toFixed(2)));
  return currentFontScale;
}

/**
 * Restaura o tamanho original da fonte.
 */
function resetFontSize() {
  const style = document.getElementById(FONT_STYLE_ID);
  if (style) style.remove();
  currentFontScale = 1.0;
  return currentFontScale;
}

// ─── Leitura automática ao passar o mouse ─────────────────────────────────────

let hoverReadTimer = null;

function enableHoverRead() {
  document.addEventListener("mouseover", onMouseOver);
}

function disableHoverRead() {
  document.removeEventListener("mouseover", onMouseOver);
  clearTimeout(hoverReadTimer);
}

function onMouseOver(event) {
  const el = event.target;
  const text = el.innerText || el.alt || el.title || el.getAttribute("aria-label");
  if (!text || text.trim().length < 3) return;

  clearTimeout(hoverReadTimer);
  hoverReadTimer = setTimeout(() => {
    speak(text.trim().substring(0, 300)); // Lê no máximo 300 caracteres
  }, 800);
}

// ─── Listener de mensagens do Popup ───────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.action) {
    // TTS
    case "readSelected":
      readSelectedText();
      sendResponse({ status: "ok" });
      break;

    case "stopSpeech":
      stopSpeech();
      sendResponse({ status: "ok" });
      break;

    // Fala um texto arbitrário (usado pela descrição de imagem via OpenAI)
    case "speakText":
      speak(message.text);
      sendResponse({ status: "ok" });
      break;

    // Alto Contraste
    case "toggleContrast":
      const newContrastState = toggleHighContrast();
      sendResponse({ contrastActive: newContrastState });
      break;

    // Fonte
    case "increaseFont":
      const newScale = increaseFontSize();
      sendResponse({ fontScale: newScale });
      break;

    case "decreaseFont":
      const decreasedScale = decreaseFontSize();
      sendResponse({ fontScale: decreasedScale });
      break;

    case "resetFont":
      const resetScale = resetFontSize();
      sendResponse({ fontScale: resetScale });
      break;

    // Hover Read
    case "enableHoverRead":
      enableHoverRead();
      sendResponse({ status: "ok" });
      break;

    case "disableHoverRead":
      disableHoverRead();
      sendResponse({ status: "ok" });
      break;

    // Estado atual
    case "getState":
      sendResponse({
        contrastActive,
        fontScale: currentFontScale,
        speaking: Boolean(currentAudio && !currentAudio.paused),
      });
      break;

    default:
      sendResponse({ error: "Ação desconhecida" });
  }

  return true; // Mantém o canal aberto para respostas assíncronas
});

// Restaura estado salvo ao carregar a página
chrome.storage.local.get(["contrastActive", "fontScale", "hoverReadActive"], (data) => {
  if (data.contrastActive) enableHighContrast();
  if (data.fontScale && data.fontScale !== 1.0) applyFontScale(data.fontScale);
  if (data.hoverReadActive) enableHoverRead();
});
