/**
 * AcessiWeb - Popup Script
 * Gerencia a interface do popup e envia mensagens para o content script.
 */

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Envia uma mensagem para o content script da aba ativa.
 * @param {object} message - Objeto com a ação e parâmetros.
 * @returns {Promise<any>} - Resposta do content script.
 */
async function sendToPage(message) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) {
    console.error("Nenhuma aba ativa encontrada.");
    return null;
  }

  // Injeta o content script se ainda não foi carregado (ex: páginas especiais)
  try {
    const response = await chrome.tabs.sendMessage(tab.id, message);
    return response;
  } catch (error) {
    // Content script pode não estar injetado em chrome:// ou edge:// pages
    console.warn("Erro ao enviar mensagem:", error.message);
    return null;
  }
}

/**
 * Salva configurações no storage local do Chrome.
 * @param {object} settings
 */
function saveSettings(settings) {
  chrome.storage.local.set(settings);
}

/**
 * Atualiza o display de escala de fonte.
 * @param {number} scale
 */
function updateFontDisplay(scale) {
  const display = document.getElementById("font-scale-display");
  if (display) {
    display.textContent = `${Math.round(scale * 100)}%`;
  }
}

// ─── Inicialização ────────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", async () => {

  // Recupera estado atual da página
  const state = await sendToPage({ action: "getState" });

  // ─── Text-to-Speech ─────────────────────────────────────────────────────────

  const btnRead = document.getElementById("btn-read");
  const btnStop = document.getElementById("btn-stop");
  const toggleHover = document.getElementById("toggle-hover");

  btnRead.addEventListener("click", async () => {
    btnRead.textContent = "⏳ Lendo...";
    btnRead.disabled = true;

    const resp = await sendToPage({ action: "readSelected" });

    setTimeout(() => {
      btnRead.textContent = "▶ Ouvir seleção";
      btnRead.disabled = false;
    }, 1500);
  });

  btnStop.addEventListener("click", () => {
    sendToPage({ action: "stopSpeech" });
  });

  // Toggle: Leitura ao passar o mouse
  chrome.storage.local.get(["hoverReadActive"], (data) => {
    const isActive = data.hoverReadActive || false;
    toggleHover.checked = isActive;
    toggleHover.setAttribute("aria-checked", String(isActive));
  });

  toggleHover.addEventListener("change", async () => {
    const isActive = toggleHover.checked;
    toggleHover.setAttribute("aria-checked", String(isActive));

    const action = isActive ? "enableHoverRead" : "disableHoverRead";
    await sendToPage({ action });
    saveSettings({ hoverReadActive: isActive });
  });

  // ─── Alto Contraste ──────────────────────────────────────────────────────────

  const toggleContrast = document.getElementById("toggle-contrast");

  // Restaura estado salvo
  chrome.storage.local.get(["contrastActive"], (data) => {
    const isActive = data.contrastActive || (state && state.contrastActive) || false;
    toggleContrast.checked = isActive;
    toggleContrast.setAttribute("aria-checked", String(isActive));
  });

  toggleContrast.addEventListener("change", async () => {
    const resp = await sendToPage({ action: "toggleContrast" });
    const isActive = resp ? resp.contrastActive : toggleContrast.checked;

    toggleContrast.checked = isActive;
    toggleContrast.setAttribute("aria-checked", String(isActive));
    saveSettings({ contrastActive: isActive });
  });

  // ─── Tamanho de Fonte ────────────────────────────────────────────────────────

  const btnFontInc = document.getElementById("btn-font-inc");
  const btnFontDec = document.getElementById("btn-font-dec");
  const btnFontReset = document.getElementById("btn-font-reset");

  // Restaura escala de fonte salva
  chrome.storage.local.get(["fontScale"], (data) => {
    const scale = data.fontScale || (state && state.fontScale) || 1.0;
    updateFontDisplay(scale);
  });

  btnFontInc.addEventListener("click", async () => {
    const resp = await sendToPage({ action: "increaseFont" });
    if (resp && resp.fontScale !== undefined) {
      updateFontDisplay(resp.fontScale);
      saveSettings({ fontScale: resp.fontScale });
    }
  });

  btnFontDec.addEventListener("click", async () => {
    const resp = await sendToPage({ action: "decreaseFont" });
    if (resp && resp.fontScale !== undefined) {
      updateFontDisplay(resp.fontScale);
      saveSettings({ fontScale: resp.fontScale });
    }
  });

  btnFontReset.addEventListener("click", async () => {
    const resp = await sendToPage({ action: "resetFont" });
    if (resp && resp.fontScale !== undefined) {
      updateFontDisplay(resp.fontScale);
      saveSettings({ fontScale: resp.fontScale });
    }
  });

  // ─── Limpeza de configurações antigas ───────────────────────────────────────

  // Remove chaves e opções de voz que ficavam salvas no navegador
  chrome.storage.local.remove(["openaiApiKey", "elevenLabsApiKey", "elevenLabsVoiceId", "useElevenLabs"]);

});
