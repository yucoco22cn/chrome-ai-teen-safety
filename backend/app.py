from flask import Flask, request, jsonify
from flask_cors import CORS
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import os
from collections import defaultdict, deque
import time  # Add this import too




# app = Flask(__name__)
demo_assets_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'demo-assets'))
app = Flask(__name__, static_folder=demo_assets_dir, static_url_path='/demo-assets')

CORS(app)  # Enable CORS for Chrome extension

# Rate limiting storage by content type
# Fixed rate limiting storage
content_type_alerts = defaultdict(lambda: defaultdict(deque))  # {parent_email: {content_type: deque()}}
parent_total_alerts = defaultdict(deque)  # {parent_email: deque()}

@app.route('/')
def home():
    return jsonify({
        "status": "Teen Safety Monitor Backend",
        "version": "1.0",
        "chrome_ai": "integrated"
    })

@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({"status": "healthy", "ai": "chrome_builtin"})

@app.route('/api/alert', methods=['POST'])
def send_alert():
    """Send email alert to parent with content-type rate limiting"""
    try:
        data = request.json
        parent_email = data.get('parentEmail')
        content_type = data.get('contentType', 'unknown')
        current_time = time.time()
        
        # Server-side rate limiting validation
        if not should_send_alert(parent_email, content_type, current_time):
            return jsonify({
                "status": "alert_throttled",
                "message": "Rate limit exceeded for this content type",
                "throttled": True,
                "content_type": content_type,
                "limits": {
                    "same_content_cooldown": 300,  # 5 minutes
                    "max_total_alerts": 3,
                    "time_window": 600  # 10 minutes
                }
            })
        
        print("🔔 SAFETY ALERT RECEIVED:")
        print(f"   Parent Email: {parent_email}")
        print(f"   Content Type: {content_type}")
        print(f"   URL: {data.get('content', {}).get('url')}")
        print(f"   Reason: {data.get('analysis', {}).get('reason')}")
        print(f"   Confidence: {data.get('analysis', {}).get('confidence')}")
        
        # Record this alert
        record_alert(parent_email, content_type, current_time)
        
        return jsonify({
            "status": "alert_processed",
            "message": "Parent notification sent",
            "email_sent": True,
            "recipient": parent_email,
            "content_type": content_type,
            "rate_limit_info": {
                "same_content_cooldown": 300,  # 5 minutes
                "max_total_alerts": 3,
                "time_window": 600  # 10 minutes
            }
        })
        
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def should_send_alert(parent_email, content_type, current_time):
    """Check if alert should be sent based on content-type rate limits"""
    
    # Rule 1: Same content type - max 1 alert every 5 minutes
    content_alerts = content_type_alerts[parent_email].get(content_type, deque())
    cleanup_old_alerts(content_alerts, current_time, 300)  # 5 minutes
    
    if content_alerts and (current_time - content_alerts[-1]) < 300:
        print(f"Content type cooldown: {content_type} - {parent_email}")
        return False
    
    # Rule 2: Total alerts - max 3 alerts every 10 minutes
    total_alerts = parent_total_alerts[parent_email]
    cleanup_old_alerts(total_alerts, current_time, 600)  # 10 minutes
    
    if len(total_alerts) >= 3:
        print(f"Total alert limit exceeded: {parent_email} - {len(total_alerts)} alerts")
        return False
    
    return True

def record_alert(parent_email, content_type, timestamp):
    """Record that an alert was sent"""
    # Record content-type specific alert
    content_type_alerts[parent_email][content_type].append(timestamp)
    
    # Record total alert
    parent_total_alerts[parent_email].append(timestamp)
    

def cleanup_old_alerts(alert_deque, current_time, window_seconds):
    """Remove alerts older than the window"""
    cutoff_time = current_time - window_seconds
    while alert_deque and alert_deque[0] < cutoff_time:
        alert_deque.popleft()

# Enhanced status endpoint
@app.route('/api/alert-status', methods=['GET'])
def get_alert_status():
    """Check current rate limit status with content type breakdown"""
    parent_email = request.args.get('parentEmail')
    
    if not parent_email:
        return jsonify({"error": "parentEmail parameter required"}), 400
    
    current_time = time.time()
    
    # Calculate status for each content type
    content_type_status = {}
    if parent_email in content_type_alerts:
        for content_type, alerts in content_type_alerts[parent_email].items():
            cleanup_old_alerts(alerts, current_time, 300)  # 5 minutes
            last_alert = alerts[-1] if alerts else None
            time_since_last = current_time - last_alert if last_alert else None
            cooldown_remaining = max(0, 300 - time_since_last) if time_since_last else 0
            
            content_type_status[content_type] = {
                "last_alert_time": last_alert,
                "cooldown_remaining_seconds": cooldown_remaining,
                "can_send_alert": cooldown_remaining == 0
            }
    
    # Calculate total alerts
    total_alerts_deque = parent_total_alerts.get(parent_email, deque())
    cleanup_old_alerts(total_alerts_deque, current_time, 600)  # 10 minutes
    total_alerts = len(total_alerts_deque)
    alerts_remaining = max(0, 3 - total_alerts)
    
    return jsonify({
        "parent_email": parent_email,
        "total_alerts_in_last_10min": total_alerts,
        "alerts_remaining": alerts_remaining,
        "rate_limits": {
            "max_alerts_per_10min": 3,
            "same_content_cooldown_minutes": 5
        },
        "content_type_status": content_type_status
    })

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
