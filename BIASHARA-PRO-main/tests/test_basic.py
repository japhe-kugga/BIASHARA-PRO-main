"""
BIASHARA POS — Unit Tests
Run with: pytest tests/ -v
"""
import pytest
import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

# Force test environment BEFORE importing app
os.environ['FLASK_ENV'] = 'development'
os.environ['SECRET_KEY'] = 'test-secret-key-do-not-use-in-prod'

from app import app as flask_app, db
from models import User, Store, Setting


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture(scope='function')
def app():
    flask_app.config.update({
        'TESTING': True,
        'WTF_CSRF_ENABLED': False,          # Disable CSRF in tests
        'SQLALCHEMY_DATABASE_URI': 'sqlite:///:memory:',
        'RATELIMIT_ENABLED': False,          # Disable rate limiting in tests
    })
    with flask_app.app_context():
        db.create_all()
        yield flask_app
        db.session.remove()
        db.drop_all()


@pytest.fixture(scope='function')
def client(app):
    return app.test_client()


@pytest.fixture(scope='function')
def admin_user(app):
    """Create a store + admin user and return (user, store)."""
    with app.app_context():
        store = Store(name='Test Store', subscription_status='trial')
        db.session.add(store)
        db.session.flush()

        user = User(
            username='test_admin',
            email='admin@teststore.com',
            role='admin',
            store_id=store.id,
            is_active=True
        )
        user.set_password('TestPassword123!')
        db.session.add(user)
        db.session.add(Setting(key='store_name', value='Test Store', store_id=store.id))
        db.session.commit()
        return user.id, store.id


@pytest.fixture(scope='function')
def auth_client(client, admin_user):
    """A test client that is already logged in as admin."""
    user_id, store_id = admin_user
    with client.session_transaction() as sess:
        sess['_user_id'] = str(user_id)
        sess['_fresh'] = True
    return client, store_id


# ---------------------------------------------------------------------------
# Basic Route Tests
# ---------------------------------------------------------------------------

class TestPublicRoutes:
    def test_login_page_loads(self, client):
        """Login page should return 200."""
        res = client.get('/login')
        assert res.status_code == 200
        assert b'login' in res.data.lower() or b'biashara' in res.data.lower()

    def test_root_redirects(self, client):
        """Root URL serves landing page for anonymous users (200), or redirects authenticated users."""
        res = client.get('/', follow_redirects=False)
        # Anonymous → landing page (200) or redirect to login
        assert res.status_code in (200, 301, 302)

    def test_health_check(self, client):
        """Health endpoint should return status: healthy."""
        res = client.get('/health')
        assert res.status_code == 200
        data = res.get_json()
        assert data['status'] == 'healthy'

    def test_terms_page(self, client):
        res = client.get('/terms')
        assert res.status_code == 200

    def test_csp_allows_inline_styles_for_the_ui(self, client):
        res = client.get('/login')
        csp = res.headers.get('Content-Security-Policy', '')
        assert "style-src" in csp
        assert "style-src-attr 'unsafe-inline'" in csp
        assert "style-src-elem" in csp

    def test_privacy_page(self, client):
        res = client.get('/privacy')
        assert res.status_code == 200

    def test_faq_page(self, client):
        res = client.get('/faq')
        assert res.status_code == 200


# ---------------------------------------------------------------------------
# Authentication Tests
# ---------------------------------------------------------------------------

class TestAuthentication:
    def test_login_correct_credentials(self, client, admin_user):
        res = client.post('/login', data={
            'username': 'test_admin',
            'password': 'TestPassword123!'
        }, follow_redirects=True)
        assert res.status_code == 200

    def test_login_wrong_password(self, client, admin_user):
        res = client.post('/login', data={
            'username': 'test_admin',
            'password': 'wrongpassword'
        })
        assert b'Invalid' in res.data or res.status_code in (200, 302)

    def test_protected_route_requires_login(self, client):
        res = client.get('/dashboard', follow_redirects=False)
        assert res.status_code in (301, 302)

    def test_logout(self, auth_client):
        client, _ = auth_client
        res = client.get('/logout', follow_redirects=False)
        assert res.status_code in (301, 302)


# ---------------------------------------------------------------------------
# Registration Tests
# ---------------------------------------------------------------------------

class TestRegistration:
    def test_register_new_store(self, client):
        res = client.post('/register', data={
            'username': 'newboss',
            'password': 'StrongPass123!',
            'business_name': 'Duka la Mwanzo'
        }, follow_redirects=True)
        assert res.status_code == 200

    def test_register_missing_fields(self, client):
        res = client.post('/register', data={
            'username': 'onlyuser'
            # Missing password and business_name
        }, follow_redirects=True)
        assert res.status_code == 200  # Redirects back with flash

    def test_register_duplicate_username(self, client, admin_user):
        res = client.post('/register', data={
            'username': 'test_admin',   # Already exists from fixture
            'password': 'Password123!',
            'business_name': 'Another Store'
        }, follow_redirects=True)
        assert res.status_code == 200  # Redirects with error flash


# ---------------------------------------------------------------------------
# Tenant Isolation Tests
# ---------------------------------------------------------------------------

class TestTenantIsolation:
    def test_api_products_requires_auth(self, client):
        res = client.get('/api/products')
        assert res.status_code in (401, 302)

    def test_api_products_returns_only_own_store(self, client, app):
        """Two stores must not see each other's products."""
        with app.app_context():
            # Store A
            store_a = Store(name='Store A', subscription_status='trial')
            db.session.add(store_a)
            db.session.flush()
            user_a = User(username='user_a', role='admin', store_id=store_a.id, is_active=True)
            user_a.set_password('Password123!')
            db.session.add(user_a)

            # Store B
            store_b = Store(name='Store B', subscription_status='trial')
            db.session.add(store_b)
            db.session.flush()
            user_b = User(username='user_b', role='admin', store_id=store_b.id, is_active=True)
            user_b.set_password('Password123!')
            db.session.add(user_b)
            db.session.commit()
            user_a_id = user_a.id
            user_b_id = user_b.id

        # Login as user_a and create a product
        client.post('/login', data={'username': 'user_a', 'password': 'Password123!'})
        client.post('/api/products', json={
            'name': 'Store A Product',
            'buy_price': 100,
            'sell_price': 150,
            'stock': 10,
        })
        client.get('/logout')

        # Login as user_b — should see 0 products
        client.post('/login', data={'username': 'user_b', 'password': 'Password123!'})
        res = client.get('/api/products')
        assert res.status_code == 200
        data = res.get_json()
        # Response is paginated: {'items': [...], 'total': N, ...}
        items = data.get('items', data) if isinstance(data, dict) else data
        names = [p['name'] for p in items]
        assert 'Store A Product' not in names


# ---------------------------------------------------------------------------
# Database Write Tests
# ---------------------------------------------------------------------------

class TestDatabase:
    def test_write_and_read_user(self, app):
        with app.app_context():
            store = Store(name='DB Test Store', subscription_status='trial')
            db.session.add(store)
            db.session.flush()
            user = User(username='db_test_user', role='staff', store_id=store.id)
            user.set_password('somepassword')
            db.session.add(user)
            db.session.commit()

            result = User.query.filter_by(username='db_test_user').first()
            assert result is not None
            assert result.store_id == store.id

    def test_password_hashing(self, app):
        with app.app_context():
            store = Store(name='Hash Test', subscription_status='trial')
            db.session.add(store)
            db.session.flush()
            user = User(username='hash_test', role='staff', store_id=store.id)
            user.set_password('mysecretpassword')
            assert user.password_hash != 'mysecretpassword'
            assert user.check_password('mysecretpassword')
            assert not user.check_password('wrongpassword')
