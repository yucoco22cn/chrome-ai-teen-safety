document.addEventListener('DOMContentLoaded', function() {
    const monitoringEnabled = document.getElementById('monitoringEnabled');
    const parentEmail = document.getElementById('parentEmail');
    const saveButton = document.getElementById('saveSettings');
    const statusDiv = document.getElementById('status');

    // Load saved settings
    chrome.storage.sync.get([
        'monitoringEnabled',
        'parentEmail',
        'sexualContent',
        'violentContent',
        'drugContent'
    ], function(settings) {
        monitoringEnabled.checked = settings.monitoringEnabled || false;
        parentEmail.value = settings.parentEmail || '';
        document.getElementById('sexualContent').checked = settings.sexualContent !== false;
        document.getElementById('violentContent').checked = settings.violentContent || false;
        document.getElementById('drugContent').checked = settings.drugContent || false;
        updateStatusDisplay();
    });

    // Save settings
    saveButton.addEventListener('click', function() {
        const settings = {
            monitoringEnabled: monitoringEnabled.checked,
            parentEmail: parentEmail.value,
            sexualContent: document.getElementById('sexualContent').checked,
            violentContent: document.getElementById('violentContent').checked,
            drugContent: document.getElementById('drugContent').checked
        };

        chrome.storage.sync.set(settings, function() {
            statusDiv.textContent = 'Settings saved! Monitoring: ' + 
                (monitoringEnabled.checked ? 'ACTIVE' : 'INACTIVE');
            statusDiv.className = 'status ' + (monitoringEnabled.checked ? 'active' : 'inactive');
            
            updateStatusDisplay();
        });
    });

    function updateStatusDisplay() {
        if (monitoringEnabled.checked) {
            statusDiv.textContent = 'Monitoring: ACTIVE ✓';
            statusDiv.className = 'status active';
        } else {
            statusDiv.textContent = 'Monitoring: INACTIVE';
            statusDiv.className = 'status inactive';
        }
    }
});

function updateAlertStatus() {
    chrome.storage.sync.get(['parentEmail'], function(settings) {
        if (settings.parentEmail) {
            fetch(`http://localhost:5000/api/alert-status?parentEmail=${encodeURIComponent(settings.parentEmail)}`)
                .then(response => response.json())
                .then(data => {
                    const statusDiv = document.getElementById('alertStatus');
                    if (statusDiv) {
                        let statusHTML = `
                            <strong>Alert Status (Last 10min):</strong><br>
                            Total Alerts: ${data.total_alerts_in_last_10min}/3<br>
                            Alerts Remaining: ${data.alerts_remaining}<br>
                            <br><strong>Content Type Cooldowns:</strong>
                        `;
                        
                        if (data.content_type_status) {
                            for (const [contentType, status] of Object.entries(data.content_type_status)) {
                                const canSend = status.can_send_alert ? '✅ Ready' : `⏳ ${Math.ceil(status.cooldown_remaining_seconds / 60)}min`;
                                statusHTML += `<br>${contentType}: ${canSend}`;
                            }
                        }
                        
                        statusDiv.innerHTML = statusHTML;
                    }
                })
                .catch(error => {
                    console.log('Could not fetch alert status:', error);
                });
        }
    });
}

// Call when settings are saved
document.getElementById('saveSettings').addEventListener('click', function() {
    // ... existing save code ...
    setTimeout(updateAlertStatus, 1000); // Update status after save
});