/**
 * LexDetectors MV3 Service Worker
 * - Sağ tık menüsü ("LexDetectors ile Tara") kaydı ve aktif sekmeye iletim
 */
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'lexdetectors-scan-selection',
      title: 'LexDetectors ile Tara',
      contexts: ['selection'],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== 'lexdetectors-scan-selection' || !tab?.id) return;
  chrome.tabs.sendMessage(
    tab.id,
    {
      type: 'LEXDETECTORS_SCAN_SELECTION',
      text: info.selectionText || '',
    },
    () => {
      // Kısıtlı chrome:// sayfalarında sessizce geç
      void chrome.runtime.lastError;
    }
  );
});
