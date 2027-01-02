const enabledEl = document.getElementById('enabled');
const muteBtn = document.getElementById('mute');
const scanPageBtn = document.getElementById('scanPage');
const siteHostEl = document.getElementById('siteHost');

let currentHost = null;
let currentTabId = null;

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTabId = tab?.id || null;
  if (tab?.url && /^https?:\/\//i.test(tab.url)) {
    currentHost = new URL(tab.url).hostname;
    siteHostEl.textContent = currentHost;
  } else {
    siteHostEl.textContent = 'Web sayfası bekleniyor';
    muteBtn.disabled = true;
    scanPageBtn.disabled = true;
  }

  chrome.storage.local.get({ enabled: true, muted: [] }, (d) => {
    enabledEl.checked = d.enabled;
    updateMuteLabel(d.muted);
  });
}

function updateMuteLabel(mutedList) {
  if (!currentHost) return;
  const isMuted = (mutedList || []).includes(currentHost);
  muteBtn.textContent = isMuted ? 'Bu sitede sesi aç' : 'Bu sitede sustur';
}

enabledEl.addEventListener('change', () => {
  chrome.storage.local.set({ enabled: enabledEl.checked });
});

muteBtn.addEventListener('click', () => {
  if (!currentHost) return;
  chrome.storage.local.get({ muted: [] }, (d) => {
    const exists = d.muted.includes(currentHost);
    const muted = exists
      ? d.muted.filter((h) => h !== currentHost)
      : [...d.muted, currentHost];
    chrome.storage.local.set({ muted }, () => updateMuteLabel(muted));
  });
});

scanPageBtn.addEventListener('click', () => {
  if (!currentTabId) return;
  chrome.tabs.sendMessage(currentTabId, { type: 'LEXDETECTORS_SCAN_PAGE' }, () => {
    void chrome.runtime.lastError;
    window.close();
  });
});

init();
