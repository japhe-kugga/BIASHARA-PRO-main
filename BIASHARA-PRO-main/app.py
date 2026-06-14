from flask import Flask, render_template, jsonify, request, redirect, url_for, flash, send_file
import shutil
from flask_login import LoginManager, login_user, logout_user, login_required, current_user
from flask_wtf.csrf import CSRFProtect, CSRFError
from flask_migrate import Migrate
from flask_session import Session
import os
import logging
from logging.handlers import RotatingFileHandler
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import func, inspect
from datetime import datetime, timedelta
from models import db, Product, Sale, SaleItem, Expense, Customer, Debt, DebtPayment, Setting, User, Supplier, Batch, PurchaseOrder, PurchaseOrderItem, StockAdjustment, Store, DailyClose
from config import get_config
from security import SecurityMiddleware, limiter, sanitize_input, validate_sql_input, require_admin, validate_phone, validate_email, validate_password_strength, generate_nonce

# Get configuration
config = get_config()

# Create Flask app with configuration
app = Flask(__name__)
app.config.from_object(config)

# Initialize database
db.init_app(app)

# Setup logging with absolute path and rotation
_LOG_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'logs')
os.makedirs(_LOG_DIR, exist_ok=True)

_log_level = logging.DEBUG if app.debug else logging.INFO
_formatter = logging.Formatter('%(asctime)s - %(name)s - %(levelname)s - %(message)s')

_file_handler = RotatingFileHandler(
    os.path.join(_LOG_DIR, 'app.log'),
    maxBytes=10 * 1024 * 1024,  # 10 MB per file
    backupCount=5
)
_file_handler.setFormatter(_formatter)
_file_handler.setLevel(_log_level)

_stream_handler = logging.StreamHandler()
_stream_handler.setFormatter(_formatter)
_stream_handler.setLevel(_log_level)

logging.basicConfig(level=_log_level, handlers=[_file_handler, _stream_handler])
logger = logging.getLogger(__name__)


def initialize_database():
    """Create any missing tables without crashing if the schema is partially initialized."""
    with app.app_context():
        try:
            inspector = inspect(db.engine)
            existing_tables = set(inspector.get_table_names())

            for table in db.metadata.sorted_tables:
                if table.name in existing_tables:
                    continue

                try:
                    table.create(bind=db.engine)
                    existing_tables.add(table.name)
                except Exception as exc:
                    message = str(exc).lower()
                    if 'already exists' in message or 'exists' in message:
                        existing_tables.add(table.name)
                        continue
                    raise
        except Exception as exc:
            db.session.rollback()
            logger.exception("Database initialization failed: %s", exc)
            raise


initialize_database()

# Initialize Flask-Migrate (manages schema changes safely)
migrate = Migrate(app, db)

# Initialize Flask-Limiter
limiter.init_app(app)

# Initialize security middleware
security = SecurityMiddleware(app)

# Login Manager Setup
login_manager = LoginManager()
login_manager.init_app(app)
login_manager.login_view = 'auth.login'

# Initialize CSRF Protection
csrf = CSRFProtect(app)

# Initialize Session
Session(app)

# --- Register Blueprints ---
from blueprints.auth import auth_bp
from blueprints.inventory import inventory_bp
from blueprints.sales import sales_bp
from blueprints.reports import reports_bp
from blueprints.main import main_bp
from blueprints.admin import admin_bp

app.register_blueprint(auth_bp)
app.register_blueprint(inventory_bp)
app.register_blueprint(sales_bp)
app.register_blueprint(reports_bp)
app.register_blueprint(main_bp)
app.register_blueprint(admin_bp)

@login_manager.user_loader
def load_user(user_id):
    if not user_id:
        return None

    try:
        return db.session.get(User, int(user_id))
    except Exception as exc:
        db.session.rollback()
        logger.warning("Unable to load user %s: %s", user_id, exc)
        return None

@app.before_request
def generate_request_nonce():
    """Ensure g.nonce is populated for CSP headers and templates."""
    from security import generate_nonce
    generate_nonce()

@app.context_processor
def inject_globals():
    from security import generate_nonce
    return {'nonce': generate_nonce}

@app.context_processor
def inject_settings():
    """Inject system settings into all templates."""
    try:
        if current_user.is_authenticated:
             # Find store specific name
             setting = Setting.query.filter_by(store_id=current_user.store_id, key='store_name').first()
             store_name = setting.value if setting else (current_user.store.name if current_user.store else 'BIASHARA POS')
             
             settings = Setting.query.filter_by(store_id=current_user.store_id).all()
             settings_dict = {s.key: s.value for s in settings}
             return {
                'app_name': store_name,
                'settings': settings_dict
             }
        return {'app_name': 'BIASHARA POS', 'settings': {}}
    except Exception as e:
        logger.error(f"Error injecting settings: {e}")
        return {'app_name': 'BIASHARA POS', 'settings': {}}

@app.after_request
def add_header(response):
    # Do not apply no-cache to static files or they won't work offline
    if request.path.startswith('/static/'):
        return response
        
    # Apply no-cache to everything else (HTML pages and APIs) to prevent back-button access after logout
    if 'Cache-Control' not in response.headers:
        response.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        response.headers['Pragma'] = 'no-cache'
        response.headers['Expires'] = '-1'
    return response

@app.errorhandler(CSRFError)
def handle_csrf_error(e):
    if request.path.startswith('/api/'):
        return jsonify({'error': 'CSRF token missing or invalid'}), 400
    return render_template('error.html', error_code=400, error_message=e.description), 400

if __name__ == '__main__':
    app.run(host=config.HOST, port=config.PORT, debug=config.DEBUG)
