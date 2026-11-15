/**
 * AcessiWeb - Background Service Worker (Manifest V3)
 * Gerencia estado persistente, comunicação entre popup e content scripts,
 * e a descrição de imagens sob demanda (OpenAI Vision via Supabase Edge Function).
 */

importScripts("config.js");

const DESCRIBE_IMAGE_MENU_ID = "acessiweb-describe-image";

const DEFAULT_SETTINGS = {
  contrastActive: false,
  fontScale: 1.0,
  hoverReadActive: false,
  focusReadActive: false,
};

// Define as configurações padrão sem apagar as que a pessoa já escolheu
// (onInstalled também dispara quando a extensão é atualizada).
chrome.runtime.onInstalled.addListener(async () => {
  const saved = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  await chrome.storage.local.set({ ...DEFAULT_SETTINGS, ...saved });

  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: DESCRIBE_IMAGE_MENU_ID,
      title: "Descrever imagem com AcessiWeb",
      contexts: ["image"],
    });
  });

  console.log("AcessiWeb instalado com sucesso!");
});

/**
 * Converte um ArrayBuffer em uma string base64, em pedaços,
 * já que btoa não aceita diretamente arrays grandes.
 */
function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Baixa a imagem apontada por srcUrl e retorna uma data URL base64.
 */
async function imageUrlToDataUrl(srcUrl) {
  const response = await fetch(srcUrl);
  if (!response.ok) {
    throw new Error(`Falha ao baixar imagem (status ${response.status})`);
  }
  const contentType = response.headers.get("content-type") || "image/jpeg";
  const buffer = await response.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  return `data:${contentType};base64,${base64}`;
}

/**
 * Envia a imagem para a Edge Function do Supabase, que consulta a OpenAI Vision
 * e retorna uma descrição em português.
 */
async function describeImage(dataUrl) {
  const response = await callSupabaseFunction("describe-image", { imageDataUrl: dataUrl });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Erro na função describe-image (status ${response.status}): ${errorBody}`);
  }

  const data = await response.json();
  return data.description || "Não foi possível gerar uma descrição para esta imagem.";
}

/**
 * Envia uma mensagem ao content script da aba. Retorna null quando a aba não tem
 * content script (páginas internas do navegador ou abas abertas antes da instalação).
 */
async function sendToTab(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (error) {
    console.warn("AcessiWeb: a aba não respondeu.", error.message);
    return null;
  }
}

function speakInTab(tabId, text) {
  return sendToTab(tabId, { action: "speakText", text });
}

/**
 * Descreve a imagem de srcUrl e fala a descrição na aba.
 * Usada pelo menu de contexto e pelo atalho de teclado.
 */
async function describeAndSpeak(tabId, srcUrl) {
  speakInTab(tabId, "Descrevendo imagem, aguarde.");

  try {
    const dataUrl = await imageUrlToDataUrl(srcUrl);
    const description = await describeImage(dataUrl);
    speakInTab(tabId, description);
  } catch (error) {
    console.error("AcessiWeb: erro ao descrever imagem:", error);
    speakInTab(tabId, "Não foi possível descrever a imagem. Verifique a conexão e tente novamente.");
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== DESCRIBE_IMAGE_MENU_ID || !tab?.id || !info.srcUrl) return;
  describeAndSpeak(tab.id, info.srcUrl);
});

// ─── Atalhos de teclado ───────────────────────────────────────────────────────
// Declarados em "commands" no manifest.json. A pessoa pode trocar as teclas em
// chrome://extensions/shortcuts.

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (!tab?.id) {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  }
  if (!tab?.id) return;
  const tabId = tab.id;

  switch (command) {
    case "read-selection":
      sendToTab(tabId, { action: "readSelectionOrFocus" });
      break;

    case "stop-speech":
      sendToTab(tabId, { action: "stopSpeech" });
      break;

    case "read-page":
      sendToTab(tabId, { action: "readPage" });
      break;

    case "describe-image": {
      const resp = await sendToTab(tabId, { action: "getImageToDescribe" });
      if (!resp) return;
      if (resp.srcUrl) {
        describeAndSpeak(tabId, resp.srcUrl);
      } else {
        speakInTab(tabId, "Não encontrei nenhuma imagem para descrever nesta parte da página.");
      }
      break;
    }

    case "toggle-focus-read": {
      const { focusReadActive } = await chrome.storage.local.get("focusReadActive");
      const isActive = !focusReadActive;
      const resp = await sendToTab(tabId, { action: isActive ? "enableFocusRead" : "disableFocusRead" });
      if (!resp) return;
      await chrome.storage.local.set({ focusReadActive: isActive });
      speakInTab(tabId, isActive ? "Leitura ao navegar com Tab ligada." : "Leitura ao navegar com Tab desligada.");
      break;
    }

    case "toggle-contrast": {
      const resp = await sendToTab(tabId, { action: "toggleContrast" });
      if (!resp) return;
      await chrome.storage.local.set({ contrastActive: resp.contrastActive });
      speakInTab(tabId, resp.contrastActive ? "Alto contraste ligado." : "Alto contraste desligado.");
      break;
    }

    case "increase-font":
    case "decrease-font": {
      const action = command === "increase-font" ? "increaseFont" : "decreaseFont";
      const resp = await sendToTab(tabId, { action });
      if (resp?.fontScale !== undefined) {
        await chrome.storage.local.set({ fontScale: resp.fontScale });
      }
      break;
    }
  }
});
