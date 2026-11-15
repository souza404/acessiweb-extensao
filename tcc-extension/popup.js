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

  try {
    const response = await chrome.tabs.sendMessage(tab.id, message);
    return response;
  } catch (error) {
    // Sem content script: páginas chrome:// ou abas abertas antes de a extensão ser recarregada
    console.warn("Erro ao enviar mensagem:", error.message);
    showPageNotice();
    return null;
  }
}

/**
 * Mostra o aviso de que a extensão não consegue agir na aba atual.
 */
function showPageNotice() {
  const notice = document.getElementById("page-notice");
  if (notice) notice.hidden = false;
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

/**
 * Marca um interruptor como ligado/desligado e atualiza o texto de estado,
 * para que o estado não seja indicado apenas pela cor.
 * @param {HTMLInputElement} input
 * @param {boolean} isOn
 */
function setToggleState(input, isOn) {
  input.checked = isOn;
  const stateLabel = document.querySelector(`.toggle-state[data-for="${input.id}"]`);
  if (stateLabel) {
    stateLabel.textContent = isOn ? "Ligado" : "Desligado";
    stateLabel.classList.toggle("is-on", isOn);
  }
}

/**
 * Anuncia uma mensagem curta para leitores de tela.
 * @param {string} message
 */
function announce(message) {
  const status = document.getElementById("status");
  if (!status) return;
  status.textContent = "";
  setTimeout(() => {
    status.textContent = message;
  }, 50);
}

const SPRITE = "icons/lucide-sprite.svg";

// ─── Inicialização ────────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", async () => {

  // Recupera estado atual da página
  const state = await sendToPage({ action: "getState" });

  // ─── Text-to-Speech ─────────────────────────────────────────────────────────

  const btnRead = document.getElementById("btn-read");
  const btnStop = document.getElementById("btn-stop");
  const toggleHover = document.getElementById("toggle-hover");

  const btnReadIcon = document.getElementById("btn-read-icon");
  const btnReadLabel = document.getElementById("btn-read-label");

  btnRead.addEventListener("click", async () => {
    btnReadLabel.textContent = "Lendo...";
    btnReadIcon.setAttribute("href", `${SPRITE}#icon-loader-circle`);
    btnReadIcon.parentElement.classList.add("spin");
    btnRead.disabled = true;

    await sendToPage({ action: "readSelected" });

    setTimeout(() => {
      btnReadLabel.textContent = "Ouvir seleção";
      btnReadIcon.setAttribute("href", `${SPRITE}#icon-play`);
      btnReadIcon.parentElement.classList.remove("spin");
      btnRead.disabled = false;
    }, 1500);
  });

  btnStop.addEventListener("click", () => {
    sendToPage({ action: "stopSpeech" });
    announce("Leitura parada");
  });

  // Toggle: Leitura ao passar o mouse
  chrome.storage.local.get(["hoverReadActive"], (data) => {
    setToggleState(toggleHover, data.hoverReadActive || false);
  });

  toggleHover.addEventListener("change", async () => {
    const isActive = toggleHover.checked;
    setToggleState(toggleHover, isActive);

    const action = isActive ? "enableHoverRead" : "disableHoverRead";
    await sendToPage({ action });
    saveSettings({ hoverReadActive: isActive });
  });

  // Toggle: Leitura ao navegar com Tab
  const toggleFocus = document.getElementById("toggle-focus");

  chrome.storage.local.get(["focusReadActive"], (data) => {
    setToggleState(toggleFocus, data.focusReadActive || false);
  });

  toggleFocus.addEventListener("change", async () => {
    const isActive = toggleFocus.checked;
    setToggleState(toggleFocus, isActive);

    await sendToPage({ action: isActive ? "enableFocusRead" : "disableFocusRead" });
    saveSettings({ focusReadActive: isActive });
  });

  // Leitura da página inteira
  document.getElementById("btn-read-page").addEventListener("click", () => {
    sendToPage({ action: "readPage" });
    announce("Lendo a página");
  });

  // ─── Alto Contraste ──────────────────────────────────────────────────────────

  const toggleContrast = document.getElementById("toggle-contrast");

  // Restaura estado salvo
  chrome.storage.local.get(["contrastActive"], (data) => {
    const isActive = data.contrastActive || (state && state.contrastActive) || false;
    setToggleState(toggleContrast, isActive);
  });

  toggleContrast.addEventListener("change", async () => {
    const resp = await sendToPage({ action: "toggleContrast" });
    const isActive = resp ? resp.contrastActive : toggleContrast.checked;

    setToggleState(toggleContrast, isActive);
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

  // ─── Atalhos de teclado ──────────────────────────────────────────────────────

  // Mostra os atalhos como estão configurados no navegador (a pessoa pode ter trocado)
  const shortcutList = document.getElementById("shortcut-list");
  const commands = await chrome.commands.getAll();
  // Os que têm tecla definida aparecem primeiro
  commands.sort((a, b) => Boolean(b.shortcut) - Boolean(a.shortcut));

  for (const command of commands) {
    if (!command.description) continue; // ignora o comando interno de abrir o popup

    const term = document.createElement("dt");
    term.textContent = command.description;

    const value = document.createElement("dd");
    if (command.shortcut) {
      const key = document.createElement("kbd");
      key.textContent = command.shortcut;
      value.appendChild(key);
    } else {
      value.textContent = "Sem atalho";
      value.classList.add("shortcut-none");
    }

    shortcutList.append(term, value);
  }

  document.getElementById("btn-shortcuts").addEventListener("click", () => {
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  });

  // ─── Limpeza de configurações antigas ───────────────────────────────────────

  // Remove chaves e opções de voz que ficavam salvas no navegador
  chrome.storage.local.remove(["openaiApiKey", "elevenLabsApiKey", "elevenLabsVoiceId", "useElevenLabs"]);

});
