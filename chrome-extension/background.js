// Background service worker
chrome.runtime.onInstalled.addListener(() => {
    console.log('Teen Safety Monitor installed');
    
    // Set default settings
    chrome.storage.sync.set({
        monitoringEnabled: true,
        sexualContent: true,
        violentContent: false,
        drugContent: false,
        parentEmail: ''
    });
});

// Listen for tab updates
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' && tab.url) {
        // Content script will handle the analysis
        console.log('Tab updated:', tab.url);
    }
});
