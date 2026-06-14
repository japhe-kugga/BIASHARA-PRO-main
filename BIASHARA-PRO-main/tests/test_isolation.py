"""
BIASHARA POS — Tenant Isolation Integration Tests (Expanded)
Ensures that data from one store is never leaked to another across all entities.
"""
import pytest
import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

# Force test environment
os.environ['FLASK_ENV'] = 'development'
os.environ['SECRET_KEY'] = 'test-secret-isolation-v2'

from app import app as flask_app, db
from models import User, Store, Product, Sale, Expense, Customer, Supplier, Debt, Setting, Batch

@pytest.fixture(scope='function')
def app():
    flask_app.config.update({
        'TESTING': True,
        'WTF_CSRF_ENABLED': False,
        'SQLALCHEMY_DATABASE_URI': 'sqlite:///:memory:',
        'RATELIMIT_ENABLED': False,
    })
    with flask_app.app_context():
        db.create_all()
        yield flask_app
        db.session.remove()
        db.drop_all()

@pytest.fixture(scope='function')
def client(app):
    return app.test_client()

def create_store_user(name, username):
    store = Store(name=name, subscription_status='trial')
    db.session.add(store)
    db.session.flush()
    user = User(username=username, role='admin', store_id=store.id, is_active=True)
    user.set_password('Password123!')
    db.session.add(user)
    db.session.commit()
    return user, store

class TestTenantIsolation:
    
    def setup_stores(self, db_session):
        self.user_a, self.store_a = create_store_user('Store Alpha', 'user_a')
        self.user_b, self.store_b = create_store_user('Store Beta', 'user_b')

    def login(self, client, username):
        return client.post('/login', data={'username': username, 'password': 'Password123!'}, follow_redirects=True)

    def test_product_isolation(self, client, app):
        with app.app_context():
            self.setup_stores(db.session)
            p1 = Product(name='Alpha Item', buy_price=10, sell_price=20, stock=100, store_id=self.store_a.id)
            db.session.add(p1)
            p2 = Product(name='Beta Item', buy_price=10, sell_price=20, stock=100, store_id=self.store_b.id)
            db.session.add(p2)
            db.session.commit()

        self.login(client, 'user_a')
        res = client.get('/api/products')
        data = res.get_json()
        items = data['items'] if isinstance(data, dict) and 'items' in data else data
        names = [i['name'] for i in items]
        assert 'Alpha Item' in names
        assert 'Beta Item' not in names
        client.get('/logout')

        self.login(client, 'user_b')
        res = client.get('/api/products')
        data = res.get_json()
        items = data['items'] if isinstance(data, dict) and 'items' in data else data
        names = [i['name'] for i in items]
        assert 'Beta Item' in names
        assert 'Alpha Item' not in names

    def test_expense_isolation(self, client, app):
        with app.app_context():
            self.setup_stores(db.session)
            e1 = Expense(description='Alpha Rent', amount=500, category='Rent', store_id=self.store_a.id)
            db.session.add(e1)
            e2 = Expense(description='Beta Power', amount=100, category='Utilities', store_id=self.store_b.id)
            db.session.add(e2)
            db.session.commit()

        self.login(client, 'user_a')
        res = client.get('/api/reports/daily_summary')
        data = res.get_json()
        descriptions = [e['description'] for e in data['expenses_list']]
        assert 'Alpha Rent' in descriptions
        assert 'Beta Power' not in descriptions

    def test_customer_isolation(self, client, app):
        with app.app_context():
            self.setup_stores(db.session)
            c1 = Customer(name='Customer Alpha', phone='123456', store_id=self.store_a.id)
            db.session.add(c1)
            c2 = Customer(name='Customer Beta', phone='654321', store_id=self.store_b.id)
            db.session.add(c2)
            db.session.commit()

        self.login(client, 'user_a')
        res = client.get('/api/customers')
        data = res.get_json()
        names = [c['name'] for c in data]
        assert 'Customer Alpha' in names
        assert 'Customer Beta' not in names

    def test_supplier_isolation(self, client, app):
        with app.app_context():
            self.setup_stores(db.session)
            s1 = Supplier(name='Supplier Alpha', store_id=self.store_a.id)
            db.session.add(s1)
            s2 = Supplier(name='Supplier Beta', store_id=self.store_b.id)
            db.session.add(s2)
            db.session.commit()

        self.login(client, 'user_a')
        res = client.get('/api/suppliers')
        data = res.get_json()
        names = [s['name'] for s in data]
        assert 'Supplier Alpha' in names
        assert 'Supplier Beta' not in names

    def test_setting_isolation(self, client, app):
        with app.app_context():
            self.setup_stores(db.session)
            set1 = Setting(key='test_key', value='Value Alpha', store_id=self.store_a.id)
            db.session.add(set1)
            set2 = Setting(key='test_key', value='Value Beta', store_id=self.store_b.id)
            db.session.add(set2)
            db.session.commit()

        self.login(client, 'user_a')
        res = client.get('/api/settings')
        data = res.get_json()
        assert data['test_key'] == 'Value Alpha'

        self.login(client, 'user_b')
        res = client.get('/api/settings')
        data = res.get_json()
        assert data['test_key'] == 'Value Beta'

    def test_cross_store_access_forbidden(self, client, app):
        with app.app_context():
            self.setup_stores(db.session)
            p_b = Product(name='Secret Beta', buy_price=10, sell_price=20, stock=10, store_id=self.store_b.id)
            db.session.add(p_b)
            db.session.commit()
            pb_id = p_b.id

        self.login(client, 'user_a')
        # Try to modify Store B's product
        res = client.put(f'/api/products/{pb_id}', json={'name': 'Hacked'})
        assert res.status_code in (403, 404)

        # Try to delete Store B's product
        res = client.delete(f'/api/products/{pb_id}')
        assert res.status_code in (403, 404)
