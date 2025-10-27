// Main content analyzer using Chrome's built-in AI
class ContentMonitor {
    constructor() {
        this.alertHistory = new Map(); // Track alerts by content type
        this.contentTypeHistory = new Map(); // Track recent content analyses
        this.init();
    }

    async init() {
        console.log('Teen Safety Monitor initialized');
        this.setupPageMonitoring();
    }

    setupPageMonitoring() {
        // Monitor page load
        this.analyzeCurrentPage();
        
        // Monitor dynamic content changes
        this.setupMutationObserver();
    }

    async analyzeCurrentPage() {
        const settings = await this.getSettings();
        if (!settings.monitoringEnabled) return;

        const pageContent = this.extractPageContent();
        const analysis = await this.analyzeWithChromeAI(pageContent, settings);
        
        if (analysis.isInappropriate) {
            // Determine content type from analysis
            const contentType = this.determineContentType(analysis.reason);
            
            // Check if we should send alert based on content type rate limits
            if (this.shouldSendAlert(contentType, analysis, pageContent)) {
                this.showWarning(analysis.reason);
                this.sendAlertToParent(analysis, pageContent, contentType);
                this.recordAlert(contentType, analysis);
            } else {
                console.log(`Alert throttled for ${contentType} content`);
            }
        }
        
        this.recordAnalysis(pageContent, analysis);
    }

    determineContentType(reason) {
        const reasonLower = reason.toLowerCase();
        
        if (reasonLower.includes('sexual') || reasonLower.includes('adult') || reasonLower.includes('explicit')) {
            return 'sexual';
        } else if (reasonLower.includes('drug') || reasonLower.includes('substance') || reasonLower.includes('narcotic')) {
            return 'drug';
        } else if (reasonLower.includes('violent') || reasonLower.includes('violence') || reasonLower.includes('brutal')) {
            return 'violent';
        } else {
            return 'other';
        }

    }
    
    shouldSendAlert(contentType, analysis, content) {
    const now = Date.now();
    
    // Rule 1: Same content type - max 1 alert every 5 minutes
    const alertInfo = this.alertHistory.get(contentType);
    if (alertInfo) {
        const timeSinceLastAlert = now - alertInfo.lastAlertTime;
        if (timeSinceLastAlert < 300000) { // 5 minutes
            console.log(`Cooldown active for ${contentType} content: ${Math.ceil((300000 - timeSinceLastAlert) / 1000)}s remaining`);
            return false;
        }
    }

    // Rule 2: Total alerts - max 3 alerts every 10 minutes across all content types
    const recentAlerts = this.getRecentAlertCount(600000); // 10 minutes
    if (recentAlerts >= 3) {
        console.log(`Total alert limit reached: ${recentAlerts} alerts in last 10 minutes`);
        return false;
    }

    console.log(`Rate limit check - Content: ${contentType}, Recent alerts: ${recentAlerts}/3`);
    console.log('Alert history:', Array.from(this.alertHistory.entries()));

    return true;
}

    getRecentAlertCount(timeWindow) {
    const now = Date.now();
    let count = 0;
    
    for (const [contentType, alertInfo] of this.alertHistory.entries()) {
        if (now - alertInfo.lastAlertTime < timeWindow) {
            count++;
        }
    }
    return count;
}

    recordAlert(contentType, analysis) {
    const now = Date.now();
    
    this.alertHistory.set(contentType, {
        lastAlertTime: now,
        recentCount: 1,
        lastReason: analysis.reason
    });

    // Clean up old entries
    this.cleanupOldAlerts();
}

    recordAnalysis(content, analysis) {
        const domain = this.getDomain(content.url);
        this.contentTypeHistory.set(domain, {
            timestamp: Date.now(),
            contentType: this.determineContentType(analysis.reason),
            content: content.text.substring(0, 500) // Store content sample
        });

        this.cleanupOldAnalyses();
    }

    cleanupOldAlerts() {
        const tenMinutesAgo = Date.now() - 600000;
        for (const [contentType, alertInfo] of this.alertHistory) {
            if (alertInfo.lastAlertTime < tenMinutesAgo) {
                this.alertHistory.delete(contentType);
            }
        }
    }

    cleanupOldAnalyses() {
        const thirtyMinutesAgo = Date.now() - 1800000;
        for (const [domain, analysis] of this.contentTypeHistory) {
            if (analysis.timestamp < thirtyMinutesAgo) {
                this.contentTypeHistory.delete(domain);
            }
        }
    }

    getDomain(url) {
        try {
            return new URL(url).hostname;
        } catch {
            return url;
        }
    }


    async analyzeWithChromeAI(content, settings) {
        try {
            // USE CHROME'S BUILT-IN AI - KEY HACKATHON FEATURE!
            if ('ai' in navigator && navigator.ai.createTextSession) {
                const session = await navigator.ai.createTextSession();
                
                const prompt = this.buildSafetyPrompt(content, settings);
                const result = await session.prompt(prompt);
                
                return this.parseAIResponse(result);
            } else {
                // Fallback to basic analysis
                return this.basicContentAnalysis(content, settings);
            }
        } catch (error) {
            console.log('Chrome AI not available, using fallback:', error);
            return this.basicContentAnalysis(content, settings);
        }
    }

    buildSafetyPrompt(content, settings) {
    // Improved prompt to reduce false positives
    let prompt = `Analyze this web content for ACTUAL inappropriate material for teenagers. `;
    prompt += `Ignore navigation elements, menus, and common website text. `;
    prompt += `Focus only on the main content that a user would actually read or watch. `;
    prompt += `Analyze this ${content.isYouTube ? 'YouTube video' : 'web content'} for inappropriate violent material for teenagers. `;

    
    if (settings.sexualContent) prompt += `Check for explicit sexual content. `;
    if (settings.violentContent) prompt += `Check for graphic violence, not general terms. `;
    if (settings.drugContent) prompt += `Check for drug promotion or glorification. `;
    if (content.isYouTube) {
        prompt += `Focus on video titles, descriptions, and actual content discussions. `;
        prompt += `Common YouTube terms like "violence in comments" or "community guidelines" should be ignored. `;
    }
    
    prompt += `Check for: graphic violence, brutal content, extreme fights, murder scenes, disturbing violent material. `;

    
    prompt += `
    
    Content to analyze:
    URL: ${content.url}
    Title: ${content.title}
    Text Sample: ${content.text.substring(0, 1500)}
    
    Important: Consider the context. Common website navigation terms like "violence" in isolation should not trigger alerts.
    
    Respond in this exact format:
    SAFE: true/false
    REASON: brief explanation if unsafe
    CONFIDENCE: high/medium/low
    `;
    
    return prompt;
    }

    extractPageContent() {
    // Improved content extraction - ignore common page elements
    const body = document.body.cloneNode(true);
    
    // Remove common elements that cause false positives
    const elementsToRemove = body.querySelectorAll(
        'nav, header, footer, menu, .navigation, .menu, .header, .footer, [role="navigation"]'
    );
    elementsToRemove.forEach(el => el.remove());
    
 // Specifically extract YouTube video content
    let videoSpecificText = '';
    
    // Get video title
    const videoTitle = document.querySelector('#title h1 yt-formatted-string');
    if (videoTitle) videoSpecificText += videoTitle.textContent + ' ';
    
    // Get video description
    const description = document.querySelector('#description');
    if (description) videoSpecificText += description.textContent + ' ';
    
    // Get comments (often contain content discussions)
    const comments = document.querySelector('#comments');
    if (comments) videoSpecificText += comments.textContent.substring(0, 1000);
    
    const generalText = body.innerText
        .substring(0, 3000)
        .replace(/\s+/g, ' ')
        .trim();
    
    return {
        url: window.location.href,
        title: document.title,
        text: videoSpecificText + ' ' + generalText,
        timestamp: new Date().toISOString(),
        isYouTube: window.location.hostname.includes('youtube.com')
    };
}

    parseAIResponse(response) {
        const lines = response.split('\n');
        const result = {
            isInappropriate: false,
            reason: 'Unknown',
            confidence: 'low'
        };
        
        lines.forEach(line => {
            if (line.startsWith('SAFE:')) {
                result.isInappropriate = line.toLowerCase().includes('false');
            } else if (line.startsWith('REASON:')) {
                result.reason = line.substring(7).trim();
            } else if (line.startsWith('CONFIDENCE:')) {
                result.confidence = line.substring(11).trim().toLowerCase();
            }
        });
        
        return result;
    }

    basicContentAnalysis(content, settings) {
    // Improved keyword analysis with context
    const text = content.text.toLowerCase();
    const url = content.url.toLowerCase();
    
    // Ignore common website navigation terms
    const ignorePatterns = [
        /violence.*policy/i,    // "violence policy" is safe
        /terms.*violence/i,     // "terms of violence" is safe
        /community.*guidelines/i
    ];
    
    const hasIgnorePattern = ignorePatterns.some(pattern => 
        pattern.test(text) || pattern.test(content.title)
    );
    
    if (hasIgnorePattern) {
        return {
            isInappropriate: false,
            reason: 'Safe content (common website text)',
            confidence: 'low'
        };
    }
    
    // Context-aware keyword checking
    const inappropriateKeywords = [];
    
    if (settings.violentContent) {
        // More specific violence-related terms
        const violentPatterns = [
            /\bgraphic violence\b/,
            /\bbrutal murder\b/, 
            /\bextreme violence\b/,
            /\bgory\b/,
            /\bbrutality\b/,
            /\bmurder scene\b/,
            /\bgraphic fighting\b/
        ];
        
        if (violentPatterns.some(pattern => pattern.test(text))) {
            inappropriateKeywords.push('graphic violent content');
        }
    }
    
    if (settings.sexualContent) {
        const sexualPatterns = [
            /\bexplicit sexual\b/,
            /\bpornography\b/,
            /\bnude\b/,
            /\bxxx\b/,
            /\badult content\b/,
            /\bexplicit material\b/
        ];
        
        if (sexualPatterns.some(pattern => pattern.test(text))) {
            inappropriateKeywords.push('sexual content');
        }
    }
    
    return {
        isInappropriate: inappropriateKeywords.length > 0,
        reason: inappropriateKeywords.length > 0 ? 
               `Detected: ${inappropriateKeywords.join(', ')}` : 'Content appears safe',
        confidence: inappropriateKeywords.length > 0 ? 'medium' : 'low'
    };
}

setupPageMonitoring() {
    // Delay analysis on video sites to let content load
    const isVideoSite = this.isVideoSite(window.location.href);
    const delay = isVideoSite ? 3000 : 500; // 3 seconds for video sites
    
    setTimeout(() => {
        this.analyzeCurrentPage();
    }, delay);
    
    this.setupMutationObserver();
}

isVideoSite(url) {
    const videoDomains = [
        'youtube.com',
        'vimeo.com', 
        'dailymotion.com',
        'twitch.tv',
        'netflix.com'
    ];
    
    return videoDomains.some(domain => url.includes(domain));
}

    showWarning(reason) {
        const warning = document.createElement('div');
        warning.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #ff4444;
            color: white;
            padding: 15px;
            border-radius: 8px;
            z-index: 10000;
            max-width: 300px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            font-family: Arial, sans-serif;
            border-left: 5px solid #cc0000;
        `;
        
        warning.innerHTML = `
            <div style="font-weight: bold; margin-bottom: 8px;">🚨 Safety Warning</div>
            <div style="font-size: 14px; margin-bottom: 10px;">${reason}</div>
            <button onclick="this.parentElement.remove()" 
                    style="padding: 5px 12px; background: white; color: #ff4444; 
                           border: none; border-radius: 4px; cursor: pointer;">
                I Understand
            </button>
        `;
        
        document.body.appendChild(warning);
        
        // Auto-remove after 15 seconds
        setTimeout(() => {
            if (warning.parentElement) warning.remove();
        }, 15000);
    }

    extractPageContent() {
        return {
            url: window.location.href,
            title: document.title,
            text: document.body.innerText.substring(0, 5000),
            timestamp: new Date().toISOString()
        };
    }

    async sendAlertToParent(analysis, content, contentType) {
        try {
            const settings = await this.getSettings();
            
            if (!settings.parentEmail) {
                console.log('No parent email configured');
                return;
            }

            const alertData = {
                parentEmail: settings.parentEmail,
                analysis: analysis,
                content: {
                    url: content.url,
                    title: content.title,
                    timestamp: content.timestamp,
                    domain: this.getDomain(content.url)
                },
                contentType: contentType,
                rateLimitInfo: {
                    contentTypeCooldown: 300000, // 5 minutes
                    totalAlertsLimit: 3,
                    timeWindow: 600000, // 10 minutes
                    recentAlertsCount: this.getRecentAlertCount(600000)
                }
            };

            const response = await fetch('http://localhost:5000/api/alert', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(alertData)
            });

            const result = await response.json();
            console.log('Alert sent to backend:', result);
            
        } catch (error) {
            console.log('Failed to send alert:', error);
        }


    }

    setupMutationObserver() {
        // Watch for dynamic content changes
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                if (mutation.addedNodes.length) {
                    this.analyzeCurrentPage();
                }
            });
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
    }

    async getSettings() {
        return new Promise((resolve) => {
            chrome.storage.sync.get([
                'monitoringEnabled',
                'parentEmail',
                'sexualContent',
                'violentContent',
                'drugContent'
            ], resolve);
        });
    }
}

// Initialize the monitor when page loads
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new ContentMonitor());
} else {
    new ContentMonitor();
}

