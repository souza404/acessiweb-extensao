/**
 * AcessiWeb - Background Service Worker (Manifest V3)
 * Gerencia estado persistente, comunicação entre popup e content scripts,
 * e a descrição de imagens sob demanda (OpenAI Vision via Supabase Edge Function).
 */

importScripts("config.js");

const DESCRIBE_IMAGE_MENU_ID = "acessiweb-describe-image";

// Inicializa configurações padrão na primeira instalação
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({
    contrastActive: false,
    fontScale: 1.0,
    hoverReadActive: false,
  });

  chrome.contextMenus.create({
    id: DESCRIBE_IMAGE_MENU_ID,
    title: "🖼️ Descrever imagem com AcessiWeb (IA)",
    contexts: ["image"],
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

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== DESCRIBE_IMAGE_MENU_ID || !tab?.id || !info.srcUrl) return;

  chrome.tabs.sendMessage(tab.id, { action: "speakText", text: "Descrevendo imagem, aguarde." });

  try {
    const dataUrl = await imageUrlToDataUrl(info.srcUrl);
    const description = await describeImage(dataUrl);

    chrome.tabs.sendMessage(tab.id, { action: "speakText", text: description });
  } catch (error) {
    console.error("AcessiWeb: erro ao descrever imagem:", error);
    chrome.tabs.sendMessage(tab.id, {
      action: "speakText",
      text: "Não foi possível descrever a imagem. Verifique a conexão e tente novamente.",
    });
  }
});
