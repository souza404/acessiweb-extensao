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

const HOVER_READ_DELAY_MS = 700;
const HOVER_MAX_CHARS = 400;

// Elementos que formam uma unidade de leitura (parágrafo, item, botão...)
const HOVER_READABLE_SELECTOR = [
  "p", "li", "h1", "h2", "h3", "h4", "h5", "h6",
  "a", "button", "label", "td", "th", "dt", "dd",
  "figcaption", "blockquote", "summary", "caption", "legend",
  "img[alt]", "input", "select", "textarea",
  "[role='button']", "[role='link']", "[role='menuitem']", "[role='tab']", "[role='heading']",
].join(",");

let hoverReadTimer = null;
let hoverCandidate = null;
let lastHoverReadElement = null;

function enableHoverRead() {
  document.addEventListener("mouseover", onMouseOver);
  document.addEventListener("mouseout", onMouseOut);
}

function disableHoverRead() {
  document.removeEventListener("mouseover", onMouseOver);
  document.removeEventListener("mouseout", onMouseOut);
  clearTimeout(hoverReadTimer);
  hoverCandidate = null;
  lastHoverReadElement = null;
}

/**
 * Encontra o elemento "legível" mais próximo do ponto sob o mouse, em vez de
 * usar o alvo bruto do evento (que pode ser um container com a página inteira).
 */
function findReadableElement(target) {
  if (!(target instanceof Element)) return null;
  return target.closest(HOVER_READABLE_SELECTOR);
}

/**
 * Normaliza o texto para leitura: cada linha/bloco vira uma frase separada,
 * evitando que palavras de elementos vizinhos fiquem coladas.
 */
function normalizeForSpeech(rawText) {
  return rawText
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((line) => (/[.!?:;…]$/.test(line) ? line : `${line}.`))
    .join(" ");
}

/**
 * Corta o texto no fim de uma frase (ou palavra) para não interromper no meio.
 */
function truncateAtBoundary(text, maxChars) {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, maxChars);
  const sentenceEnd = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
  if (sentenceEnd > maxChars * 0.5) return slice.slice(0, sentenceEnd + 1);
  const wordEnd = slice.lastIndexOf(" ");
  return `${slice.slice(0, wordEnd > 0 ? wordEnd : maxChars)}…`;
}

/**
 * Extrai o texto que descreve o elemento, priorizando rótulos acessíveis.
 */
function getElementSpeechText(el) {
  const label = el.getAttribute("aria-label") || (el.tagName === "IMG" ? el.alt : "");
  if (label && label.trim()) return label.trim();

  if (el.matches("input, select, textarea")) {
    const fieldLabel = el.labels?.[0]?.innerText || el.placeholder || el.title || "";
    return fieldLabel.trim();
  }

  const text = el.innerText || el.title || "";
  return truncateAtBoundary(normalizeForSpeech(text), HOVER_MAX_CHARS);
}

function onMouseOver(event) {
  const el = findReadableElement(event.target);
  if (!el || el === hoverCandidate) return;

  clearTimeout(hoverReadTimer);
  hoverCandidate = el;

  // Não repete a leitura se o mouse volta para o elemento que acabou de ser lido
  if (el === lastHoverReadElement) return;

  hoverReadTimer = setTimeout(() => {
    const text = getElementSpeechText(el);
    if (!text || text.length < 2) return;
    lastHoverReadElement = el;
    speak(text);
  }, HOVER_READ_DELAY_MS);
}

function onMouseOut(event) {
  // Saiu do elemento candidato antes do atraso: cancela a leitura pendente
  if (hoverCandidate && !hoverCandidate.contains(event.relatedTarget)) {
    clearTimeout(hoverReadTimer);
    hoverCandidate = null;
  }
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
