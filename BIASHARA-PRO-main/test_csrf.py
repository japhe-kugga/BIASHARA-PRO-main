import pytest
from bs4 import BeautifulSoup

from app import app


@pytest.fixture()
def client():
    app.config.update(TESTING=True)
    with app.test_client() as client:
        yield client


def get_csrf_token(client):
    response = client.get('/login')
    assert response.status_code == 200
    soup = BeautifulSoup(response.get_data(as_text=True), 'html.parser')
    token = soup.find('input', {'name': 'csrf_token'})
    return token['value'] if token else None


def test_login_no_csrf(client):
    response = client.post('/login', data={'username': 'admin', 'password': 'password'})
    assert response.status_code in {200, 400}


def test_login_with_csrf(client):
    token = get_csrf_token(client)
    assert token is not None

    response = client.post('/login', data={
        'username': 'wrong_user',
        'password': 'wrong_password',
        'csrf_token': token,
    })
    assert response.status_code in {200, 302, 400}
