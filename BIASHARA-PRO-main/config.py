import os
import platform
from cachelib import FileSystemCache
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

class Config:
    """Base configuration with cross-platform compatibility"""

    # Detect platform
    PLATFORM = platform.system().lower()
    ENV_NAME = os.environ.get('FLASK_ENV', 'development').lower()

    # Security: SECRET_KEY must be set via environment variable
    # No fallback for production security
    SECRET_KEY = os.environ.get('SECRET_KEY')
    if not SECRET_KEY:
        # Only allow auto-generation in development
        if ENV_NAME == 'development':
            import secrets
            SECRET_KEY = secrets.token_hex(32)
            print("WARNING: Using auto-generated SECRET_KEY for development. Set SECRET_KEY env var for production!")
        else:
            raise ValueError("SECRET_KEY environment variable must be set! Generate one with: python -c 'import secrets; print(secrets.token_hex(32))'")
    
    APP_NAME = os.environ.get('APP_NAME', 'BIASHARA POS System')
    STORE_NAME = os.environ.get('STORE_NAME', 'Your Store Name')

    # Database - Cross-platform path handling
    DATABASE_URL = os.environ.get('DATABASE_URL')
    if DATABASE_URL:
        # SQLAlchemy 1.4+ requires 'postgresql://' instead of 'postgres://'
        if DATABASE_URL.startswith("postgres://"):
            DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

        if DATABASE_URL.startswith("sqlite:///"):
            db_path = DATABASE_URL[len("sqlite:///"):]
            if db_path and not os.path.isabs(db_path):
                project_root = os.path.dirname(os.path.abspath(__file__))
                db_path = os.path.join(project_root, db_path)
            db_path = db_path.replace('\\', '/')
            SQLALCHEMY_DATABASE_URI = f"sqlite:///{db_path}"
        else:
            SQLALCHEMY_DATABASE_URI = DATABASE_URL
    else:
        # Default SQLite database with cross-platform path
        db_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'instance')
        os.makedirs(db_dir, exist_ok=True)
        db_path = os.path.join(db_dir, 'biashara.db')
        SQLALCHEMY_DATABASE_URI = f'sqlite:///{db_path}'

    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # Redis for rate limiting and caching
    REDIS_URL = os.environ.get('REDIS_URL', 'memory://')

    # Session settings
    SESSION_TYPE = 'redis' if REDIS_URL.startswith('redis://') else 'cachelib'
    if SESSION_TYPE == 'redis':
        import redis
        SESSION_REDIS = redis.from_url(REDIS_URL)
    else:
        _session_file_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'session_data')
        os.makedirs(_session_file_dir, exist_ok=True)
        SESSION_CACHELIB = FileSystemCache(cache_dir=_session_file_dir, threshold=500)
    
    SESSION_COOKIE_SECURE = os.environ.get('SESSION_COOKIE_SECURE', 'False').lower() == 'true'
    SESSION_COOKIE_HTTPONLY = os.environ.get('SESSION_COOKIE_HTTPONLY', 'True').lower() == 'true'
    SESSION_COOKIE_SAMESITE = os.environ.get('SESSION_COOKIE_SAMESITE', 'Lax')

    # Server settings
    HOST = os.environ.get('HOST', '127.0.0.1' if PLATFORM == 'windows' else '0.0.0.0')
    PORT = int(os.environ.get('PORT', 5000))

    # Adjust workers based on platform
    if PLATFORM == 'windows':
        WORKERS = 1  # Windows doesn't support multiple workers well with SQLite
    else:
        WORKERS = int(os.environ.get('WORKERS', min(4, os.cpu_count() or 1)))

    # Debug mode
    DEBUG = os.environ.get('FLASK_DEBUG', 'False').lower() == 'true'

    # File upload settings
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16MB max file size

    # Cross-platform upload folder
    UPLOAD_FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'uploads')

    # Cross-platform logs folder
    LOGS_FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'logs')

    # Create necessary directories
    for folder in [UPLOAD_FOLDER, LOGS_FOLDER, os.path.dirname(SQLALCHEMY_DATABASE_URI.replace('sqlite:///', ''))]:
        os.makedirs(folder, exist_ok=True)


class DevelopmentConfig(Config):
    """Development configuration"""
    DEBUG = True
    SESSION_COOKIE_SECURE = False


class ProductionConfig(Config):
    """Production configuration"""
    DEBUG = False
    SESSION_COOKIE_SECURE = True

    # Ensure secret key is set in production
    @property
    def SECRET_KEY(self):
        secret = os.environ.get('SECRET_KEY')
        if not secret:
            raise ValueError("SECRET_KEY environment variable must be set in production!")
        return secret

    # Ensure database URL is set in production
    @property
    def SQLALCHEMY_DATABASE_URI(self):
        db_url = os.environ.get('DATABASE_URL')
        if not db_url:
            raise ValueError("DATABASE_URL environment variable must be set in production!")
        return db_url


# Configuration mapping
config = {
    'development': DevelopmentConfig,
    'production': ProductionConfig,
    'default': DevelopmentConfig
}

def get_config():
    """Get configuration based on FLASK_ENV"""
    env = os.environ.get('FLASK_ENV', 'development').lower()
    return config.get(env, config['default'])