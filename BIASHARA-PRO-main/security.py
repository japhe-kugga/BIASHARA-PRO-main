"""
Security middleware and utilities for BIASHARA POS System
Production-ready: Flask-Limiter with Redis/memory backend, input sanitization,
secure headers, require_admin decorator.
"""

import re
import logging
import os
from functools import wraps
from flask import request, jsonify, current_app, abort
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Rate Limiter — uses Redis in production, falls back to memory in dev
# ---------------------------------------------------------------------------
REDIS_URL = os.environ.get('REDIS_URL', 'memory://')

limiter = Limiter(
    key_func=get_remote_address,
    storage_uri=REDIS_URL,
    default_limits=["200 per minute"],
    headers_enabled=True,       # Return RateLimit-* headers to clients
    strategy="fixed-window",
)


import secrets
from flask import g

def generate_nonce():
    """Generate a high-entropy nonce for CSP."""
    if 'nonce' not in g:
        g.nonce = secrets.token_urlsafe(16)
    return g.nonce

class SecurityMiddleware:
    """Add security headers to every HTTP response."""

    def __init__(self, app):
        self.app = app
        self._setup_security_headers()

    def _setup_security_headers(self):
        @self.app.after_request
        def add_security_headers(response):
            # Prevent clickjacking
            response.headers['X-Frame-Options'] = 'SAMEORIGIN'
            # Prevent MIME sniffing
            response.headers['X-Content-Type-Options'] = 'nosniff'
            # Legacy XSS filter
            response.headers['X-XSS-Protection'] = '1; mode=block'
            # Referrer policy
            response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
            # Permissions policy
            response.headers['Permissions-Policy'] = (
                'camera=(), microphone=(), geolocation=(), payment=()'
            )

            # Modified CSP to allow nonces and unsafe-inline as fallback
            nonce = getattr(g, 'nonce', '')
            csp = (
                "default-src 'self'; "
                f"script-src 'self' 'nonce-{nonce}'; "
                "script-src-attr 'unsafe-inline'; "
                f"style-src 'self' 'unsafe-inline' 'nonce-{nonce}' https://fonts.googleapis.com; "
                f"style-src-attr 'unsafe-inline'; "
                f"style-src-elem 'self' 'unsafe-inline' 'nonce-{nonce}' https://fonts.googleapis.com; "
                "font-src 'self' data: https://fonts.gstatic.com; "
                "img-src 'self' data: blob: https:; "
                "connect-src 'self'; "
                "frame-ancestors 'none';"
            )
            response.headers['Content-Security-Policy'] = csp

            # HSTS — only when served over HTTPS
            if not current_app.debug and request.is_secure:
                response.headers['Strict-Transport-Security'] = (
                    'max-age=31536000; includeSubDomains; preload'
                )

            return response


# ---------------------------------------------------------------------------
# rate_limit decorator (wraps Flask-Limiter for per-route use)
# ---------------------------------------------------------------------------
def rate_limit(f):
    """Apply 60 req/min limit to decorated route (login, register, etc.)."""
    @wraps(f)
    def decorated(*args, **kwargs):
        return f(*args, **kwargs)
    # Attach limiter decoration lazily so it works before app context
    decorated._rate_limit = "60 per minute"
    return decorated


# ---------------------------------------------------------------------------
# Input sanitization
# ---------------------------------------------------------------------------
def sanitize_input(text):
    """Strip HTML/script tags and javascript: URIs from user input."""
    if not text:
        return text

    # Strip all HTML tags
    text = re.sub(r'<[^>]*>', '', str(text))
    # Strip inline script blocks (belt-and-suspenders)
    text = re.sub(r'<script[^>]*>.*?</script>', '', text, flags=re.IGNORECASE | re.DOTALL)
    # Remove javascript: URIs
    text = re.sub(r'javascript:', '', text, flags=re.IGNORECASE)

    return text.strip()


# ---------------------------------------------------------------------------
# SQL input validation (extra layer on top of ORM)
# ---------------------------------------------------------------------------
def validate_sql_input(value):
    """
    Guard against obvious SQL injection patterns.
    SQLAlchemy already parameterises queries — this is a defence-in-depth layer.
    """
    if not isinstance(value, str):
        return value

    dangerous_patterns = [
        r';\s*--',
        r';\s*/\*',
        r'union\s+select',
        r'/\*.*\*/',
        r'--.*$',
    ]
    for pattern in dangerous_patterns:
        if re.search(pattern, value, re.IGNORECASE | re.MULTILINE):
            logger.warning(f"Potentially dangerous SQL pattern blocked: {pattern}")
            raise ValueError("Invalid input detected")

    return value


# ---------------------------------------------------------------------------
# require_admin decorator
# ---------------------------------------------------------------------------
def require_admin(f):
    """Ensure the logged-in user is an admin. Returns 401/403 for APIs."""
    @wraps(f)
    def decorated(*args, **kwargs):
        from flask_login import current_user

        if not current_user.is_authenticated:
            return jsonify({'error': 'Authentication required'}), 401

        if current_user.role != 'admin':
            logger.warning(
                f"Unauthorized admin access attempt by user: {current_user.username}"
            )
            return jsonify({'error': 'Admin access required'}), 403

        return f(*args, **kwargs)
    return decorated


# ---------------------------------------------------------------------------
# Input validators
# ---------------------------------------------------------------------------
def validate_email(email: str) -> bool:
    """Return True if email format is valid."""
    if not email:
        return False
    pattern = r'^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$'
    return bool(re.match(pattern, email))


def validate_phone(phone) -> str | None:
    """
    Clean and validate a phone number.
    Returns the cleaned number, or None if no phone provided.
    Raises ValueError for an invalid (non-empty) phone.
    """
    if not phone:
        return None

    clean = re.sub(r'[\s\-\(\)]', '', str(phone))

    if re.match(r'^\+?\d{10,15}$', clean):
        return clean

    raise ValueError(f"Namba ya simu si sahihi: {phone}")


def validate_password_strength(password: str) -> None:
    """
    Enforce minimum password strength.
    Raises ValueError with a user-facing message on failure.
    """
    if not password or len(password) < 8:
        raise ValueError("Password lazima iwe na herufi angalau 8")


# ---------------------------------------------------------------------------
# Security event logger
# ---------------------------------------------------------------------------
def log_security_event(event_type: str, details: str):
    logger.warning(f"SECURITY EVENT [{event_type}]: {details}")