import multiprocessing
import os

# Server socket
bind = f"{os.environ.get('HOST', '0.0.0.0')}:{os.environ.get('PORT', '5000')}"

# Worker processes
workers = int(os.environ.get('WORKERS', multiprocessing.cpu_count() * 2 + 1))
worker_class = "sync"
timeout = 120
keepalive = 2

# Logging
accesslog = "/app/logs/access.log" if os.path.exists("/app/logs") else "-"
errorlog = "/app/logs/error.log" if os.path.exists("/app/logs") else "-"
loglevel = "info"

# Process naming
proc_name = "biashara_pos"

# Max requests to prevent memory leaks
max_requests = 1000
max_requests_jitter = 50

# Reload in development (optional, usually handled by flask)
# reload = os.environ.get('FLASK_ENV') == 'development'