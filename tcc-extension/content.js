/**
 * AcessiWeb - Content Script
 * Executa no contexto da página web visitada pelo usuário.
 * Funcionalidades: Text-to-Speech (seleção, mouse, foco do teclado e página inteira),
 * ajuste de contraste, ajuste de fonte.
 */

// ─── Estado da extensão ───────────────────────────────────────────────────────
let ttsActive = false;
let contrastActive = false;
let currentFontScale = 1.0;
const FONT_STEP = 0.1;

// Áudio da voz IA (ElevenLabs)
let currentAudio = null;
// Encerra a espera pelo fim do áudio atual quando a leitura é interrompida
let cancelCurrentPlayback = null;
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

  const blob = await fetchSpeechAudio(text);
  // Outra leitura começou (ou o usuário parou) enquanto o áudio era gerado
  if (!blob || requestId !== speechRequestId) return;

  await playAudioBlob(blob, requestId);
}

/**
 * Pede o áudio de um texto à Edge Function. Retorna um Blob, ou null se falhar.
 */
async function fetchSpeechAudio(text) {
  try {
    const response = await callSupabaseFunction("text-to-speech", { text });
    if (!response.ok) {
      console.warn("AcessiWeb: falha na ElevenLabs.", response.status);
      return null;
    }
    return await response.blob();
  } catch (error) {
    console.warn("AcessiWeb: erro ao chamar ElevenLabs.", error);
    return null;
  }
}

/**
 * Toca um áudio já gerado.
 * @returns {Promise<boolean>} true se tocou até o fim; false se foi interrompido ou falhou.
 */
function playAudioBlob(blob, requestId) {
  return new Promise((resolve) => {
    if (requestId !== speechRequestId) {
      resolve(false);
      return;
    }

    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);

    const finish = (completed) => {
      URL.revokeObjectURL(url);
      if (currentAudio === audio) currentAudio = null;
      if (cancelCurrentPlayback === cancel) cancelCurrentPlayback = null;
      resolve(completed);
    };
    const cancel = () => finish(false);

    audio.addEventListener("ended", () => finish(true));
    audio.addEventListener("error", () => finish(false));
    currentAudio = audio;
    cancelCurrentPlayback = cancel;

    audio.play().catch((error) => {
      // O navegador bloqueia áudio em páginas com as quais a pessoa ainda não interagiu
      console.warn("AcessiWeb: o navegador não permitiu tocar o áudio.", error);
      finish(false);
    });
  });
}

/**
 * Para a leitura em andamento.
 */
function stopSpeech() {
  speechRequestId++;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (cancelCurrentPlayback) {
    const cancel = cancelCurrentPlayback;
    cancelCurrentPlayback = null;
    cancel();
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

/**
 * Atalho de teclado: lê a seleção; se não houver, lê o elemento em foco.
 */
function readSelectionOrFocus() {
  const selected = window.getSelection().toString().trim();
  if (selected) {
    speak(selected);
    return;
  }

  const el = document.activeElement;
  if (el && el !== document.body && el !== document.documentElement) {
    const text = describeFocusedElement(el);
    if (text) {
      speak(text);
      return;
    }
  }

  speak("Nenhum texto selecionado e nenhum elemento em foco. Selecione um texto ou use a tecla Tab para escolher um elemento.");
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

// ─── Leitura ao navegar com o teclado (Tab) ───────────────────────────────────

const FOCUS_READ_DELAY_MS = 250;

let focusReadActive = false;
let focusReadTimer = null;
// A leitura por foco só responde ao teclado; cliques do mouse também movem o foco
let lastInputWasKeyboard = false;

function onKeyDownModality() {
  lastInputWasKeyboard = true;
}

function onMouseDownModality() {
  lastInputWasKeyboard = false;
}

function enableFocusRead() {
  document.addEventListener("focusin", onFocusIn);
  document.addEventListener("keydown", onKeyDownModality, true);
  document.addEventListener("mousedown", onMouseDownModality, true);
  focusReadActive = true;
}

function disableFocusRead() {
  document.removeEventListener("focusin", onFocusIn);
  document.removeEventListener("keydown", onKeyDownModality, true);
  document.removeEventListener("mousedown", onMouseDownModality, true);
  clearTimeout(focusReadTimer);
  focusReadActive = false;
}

/**
 * Nome falado do tipo de elemento, para a pessoa saber o que pode fazer com ele.
 */
function getElementRoleName(el) {
  const role = el.getAttribute("role");
  const tag = el.tagName;

  if (tag === "INPUT") {
    const type = (el.getAttribute("type") || "text").toLowerCase();
    if (type === "checkbox") return el.checked ? "Caixa de seleção marcada" : "Caixa de seleção desmarcada";
    if (type === "radio") return el.checked ? "Opção selecionada" : "Opção";
    if (["button", "submit", "reset", "image"].includes(type)) return "Botão";
    return "Campo de edição";
  }
  if (tag === "TEXTAREA") return "Campo de edição";
  if (tag === "SELECT") return "Lista de opções";
  if (tag === "BUTTON" || role === "button") return "Botão";
  if ((tag === "A" && el.hasAttribute("href")) || role === "link") return "Link";
  if (tag === "IMG") return "Imagem";
  if (/^H[1-6]$/.test(tag) || role === "heading") return "Título";
  if (role === "tab") return "Aba";
  if (role === "menuitem") return "Item de menu";
  return "";
}

/**
 * Texto falado para o elemento em foco: tipo do elemento seguido do conteúdo.
 */
function describeFocusedElement(el) {
  const roleName = getElementRoleName(el);
  let text = getElementSpeechText(el);
  // Botões feitos com <input> guardam o texto em value
  if (!text && roleName === "Botão" && el.value) text = el.value.trim();

  if (roleName && text) return `${roleName}: ${text}`;
  return text || roleName;
}

function onFocusIn(event) {
  if (!lastInputWasKeyboard) return;
  const el = event.target;
  if (!(el instanceof Element)) return;

  // O atraso evita ler todos os elementos quando a pessoa aperta Tab várias vezes seguidas
  clearTimeout(focusReadTimer);
  focusReadTimer = setTimeout(() => {
    const text = describeFocusedElement(el);
    if (text && text.length >= 2) speak(text);
  }, FOCUS_READ_DELAY_MS);
}

// ─── Leitura da página inteira ────────────────────────────────────────────────

// Cada trecho vira um áudio. Trechos curtos começam a tocar mais rápido.
const PAGE_CHUNK_CHARS = 700;
// A leitura faz uma pausa depois deste total, para não gastar a cota de voz sem a pessoa querer
const PAGE_SESSION_CHARS = 4000;
const PAGE_PAUSE_HINT = "Pausa na leitura. Use o atalho de ler a página para continuar.";

const PAGE_BLOCK_SELECTOR = "h1, h2, h3, h4, h5, h6, p, li, blockquote, figcaption, dt, dd, td, th, pre";
const PAGE_SKIP_SELECTOR = [
  "nav", "aside", "footer", "body > header", "script", "style", "noscript",
  "[hidden]", "[aria-hidden='true']",
  "[role='navigation']", "[role='complementary']", "[role='contentinfo']", "[role='banner']",
].join(",");

// Trechos da página que ainda não foram lidos (permite parar e continuar)
let pageQueue = [];
let pageQueueUrl = "";

function isElementVisible(el) {
  return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
}

/**
 * Divide um texto longo em partes de até maxChars, cortando no fim das frases.
 */
function splitLongText(text, maxChars) {
  const parts = [];
  let rest = text;
  while (rest.length > maxChars) {
    const slice = rest.slice(0, maxChars);
    const sentenceEnd = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
    const wordEnd = slice.lastIndexOf(" ");
    const cut = sentenceEnd > maxChars * 0.4 ? sentenceEnd + 1 : (wordEnd > 0 ? wordEnd : maxChars);
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/**
 * Junta os blocos de texto da página em trechos de leitura, na ordem em que aparecem.
 */
function collectPageChunks() {
  const root = document.querySelector("main, [role='main'], article") || document.body;

  let texts = [...root.querySelectorAll(PAGE_BLOCK_SELECTOR)]
    // Só o bloco mais externo: um <li> dentro de outro bloco já é lido junto com ele
    .filter((el) => !el.parentElement.closest(PAGE_BLOCK_SELECTOR))
    .filter((el) => !el.closest(PAGE_SKIP_SELECTOR) && isElementVisible(el))
    .map((el) => normalizeForSpeech(el.innerText || ""))
    .filter((text) => text.length >= 2);

  // Páginas montadas só com <div>: usa o texto visível inteiro
  if (texts.length === 0) {
    const all = normalizeForSpeech(root.innerText || "");
    texts = all ? [all] : [];
  }

  const chunks = [];
  let current = "";
  for (const text of texts) {
    for (const part of splitLongText(text, PAGE_CHUNK_CHARS)) {
      if (current && current.length + part.length + 1 > PAGE_CHUNK_CHARS) {
        chunks.push(current);
        current = "";
      }
      current = current ? `${current} ${part}` : part;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Lê o conteúdo principal da página, trecho por trecho.
 * Se a leitura foi interrompida (Parar) ou pausou, continua de onde ficou.
 */
async function readPage() {
  if (pageQueue.length === 0 || pageQueueUrl !== location.href) {
    pageQueue = collectPageChunks();
    pageQueueUrl = location.href;
  }
  if (pageQueue.length === 0) {
    speak("Não encontrei texto para ler nesta página.");
    return;
  }

  stopSpeech();
  const requestId = speechRequestId;
  let spokenChars = 0;
  let nextAudio = fetchSpeechAudio(pageQueue[0]);

  while (pageQueue.length > 0) {
    const blob = await nextAudio;
    // Interrompido ou sem áudio: o trecho continua na fila para a próxima vez
    if (!blob || requestId !== speechRequestId) return;

    const text = pageQueue[0];
    const pauseAfter = spokenChars + text.length >= PAGE_SESSION_CHARS && pageQueue.length > 1;
    // Já pede o áudio do próximo trecho enquanto este toca, para não haver silêncio entre eles
    nextAudio = pageQueue.length > 1 && !pauseAfter ? fetchSpeechAudio(pageQueue[1]) : null;

    const completed = await playAudioBlob(blob, requestId);
    if (!completed) return;

    pageQueue.shift();
    spokenChars += text.length;

    if (pauseAfter) {
      speak(PAGE_PAUSE_HINT);
      return;
    }
  }
}

// ─── Imagem para descrever pelo atalho ────────────────────────────────────────

const MIN_IMAGE_SIDE_PX = 80;

/**
 * Escolhe a imagem que o atalho de teclado deve descrever, nesta ordem:
 * a imagem em foco (ou dentro do elemento em foco), a imagem sob o mouse
 * e, por fim, a maior imagem visível na tela.
 */
function findImageToDescribe() {
  const active = document.activeElement;
  if (active instanceof HTMLImageElement) return active;
  if (active && active !== document.body) {
    const inside = active.querySelector("img");
    if (inside) return inside;
  }

  const hovered = document.querySelector("img:hover");
  if (hovered) return hovered;

  let best = null;
  let bestArea = 0;
  for (const img of document.images) {
    const rect = img.getBoundingClientRect();
    const width = Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0);
    const height = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
    if (width < MIN_IMAGE_SIDE_PX || height < MIN_IMAGE_SIDE_PX) continue;
    if (getComputedStyle(img).visibility === "hidden") continue;
    if (width * height > bestArea) {
      best = img;
      bestArea = width * height;
    }
  }
  return best;
}

// ─── Listener de mensagens do Popup e do Background ───────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.action) {
    // TTS
    case "readSelected":
      readSelectedText();
      sendResponse({ status: "ok" });
      break;

    case "readSelectionOrFocus":
      readSelectionOrFocus();
      sendResponse({ status: "ok" });
      break;

    case "readPage":
      readPage();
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

    // Leitura ao navegar com Tab
    case "enableFocusRead":
      enableFocusRead();
      sendResponse({ status: "ok" });
      break;

    case "disableFocusRead":
      disableFocusRead();
      sendResponse({ status: "ok" });
      break;

    // Imagem que o atalho de teclado deve descrever
    case "getImageToDescribe": {
      const img = findImageToDescribe();
      sendResponse({ srcUrl: img ? img.currentSrc || img.src : null });
      break;
    }

    // Estado atual
    case "getState":
      sendResponse({
        contrastActive,
        focusReadActive,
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
chrome.storage.local.get(["contrastActive", "fontScale", "hoverReadActive", "focusReadActive"], (data) => {
  if (data.contrastActive) enableHighContrast();
  if (data.fontScale && data.fontScale !== 1.0) applyFontScale(data.fontScale);
  if (data.hoverReadActive) enableHoverRead();
  if (data.focusReadActive) enableFocusRead();
});
