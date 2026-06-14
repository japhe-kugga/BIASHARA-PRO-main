from flask import Blueprint, render_template, redirect, url_for, flash, request, jsonify, current_app
from flask_login import login_user, logout_user, login_required, current_user
import os
import secrets
import requests
import logging
from urllib.parse import urlencode
from datetime import datetime
from models import db, User, Store, Setting
from security import rate_limit, sanitize_input

logger = logging.getLogger(__name__)

auth_bp = Blueprint('auth', __name__)

@auth_bp.route('/register', methods=['POST'])
def register():
    try:
        data = request.form
        # Extract fields
        username = sanitize_input(data.get('username'))
        password = data.get('password')
        business_name = sanitize_input(data.get('business_name'))
        email = data.get('email', '').strip()  # Optional email
        
        if not username or not password or not business_name:
            flash('Jaza Business Name, Username na Password')
            return redirect(url_for('auth.login')) 

        # Check username uniqueness
        if User.query.filter_by(username=username).first():
            flash('Username tayari imetumika. Chagua username nyingine')
            return redirect(url_for('auth.login'))
        
        # Check email uniqueness (if provided)
        if email and User.query.filter_by(email=email).first():
            flash('Email tayari imetumika. Tumia email nyingine')
            return redirect(url_for('auth.login'))
            
        # 1. Create Store
        new_store = Store(name=business_name, subscription_status='trial')
        db.session.add(new_store)
        db.session.flush() # get ID
        
        # 2. Create Admin User for Store
        new_user = User(
            username=username, 
            email=email if email else None,
            role='admin', 
            store_id=new_store.id,
            is_active=True
        )
        new_user.set_password(password)
        db.session.add(new_user)
        
        # 3. Create Default Settings
        db.session.add(Setting(key='store_name', value=business_name, store_id=new_store.id))
        
        db.session.commit()
        logger.info(f"New store registered: {business_name} (User: {username})")
        
        # Login immediately
        login_user(new_user)
        return redirect(url_for('reports.dashboard'))

    except Exception as e:
        db.session.rollback()
        logger.error(f"Registration error: {e}")
        flash(f'Usajili umeshindikana: {str(e)}')
        return redirect(url_for('auth.login'))

@auth_bp.route('/setup', methods=['GET', 'POST'])
def setup():
    # Deprecated for SaaS, but kept for legacy/fallback
    if User.query.filter_by(role='admin').first():
        return redirect(url_for('auth.login'))
    return render_template('setup.html')

@auth_bp.route('/login', methods=['GET', 'POST'])
@rate_limit
def login():
    if request.method == 'POST':
        username = sanitize_input(request.form.get('username', ''))
        password = request.form.get('password', '')

        if not username or not password:
            flash('Username and password are required')
            return render_template('login.html')

        try:
            user = User.query.filter_by(username=username).first()

            if user and user.check_password(password):
                if not user.is_active:
                    flash('Account is disabled')
                    return render_template('login.html')

                login_user(user)
                
                # Check subscription (Simplified)
                if user.store and user.store.subscription_status == 'expired':
                    flash('Subscription expired. Please contact support.')

                logger.info(f"User {username} (Store: {user.store_id}) logged in")

                if user.role == 'admin':
                    return redirect(url_for('reports.dashboard'))
                else:
                    return redirect(url_for('sales.manage_sales')) # Assuming manage_sales is the main sales route
            else:
                flash('Invalid username or password')

        except Exception as e:
            logger.error(f"Login error: {str(e)}")
            flash('An error occurred. Please try again.')

    return render_template('login.html')

@auth_bp.route('/auth/google')
def google_login():
    """Initiate Google OAuth login"""
    google_client_id = os.environ.get('GOOGLE_CLIENT_ID')
    
    if not google_client_id:
        return redirect(url_for('auth.login'))
        
    params = {
        'client_id': google_client_id,
        'redirect_uri': url_for('auth.google_callback', _external=True),
        'response_type': 'code',
        'scope': 'openid email profile',
        'access_type': 'offline',
        'prompt': 'select_account'
    }
    return redirect(f'https://accounts.google.com/o/oauth2/v2/auth?{urlencode(params)}')

@auth_bp.route('/auth/google/callback')
def google_callback():
    """Handle Google OAuth callback"""
    code = request.args.get('code')
    error = request.args.get('error')
    
    if error:
        flash(f'Google login failed: {error}', 'error')
        return redirect(url_for('auth.login'))
        
    if not code:
        flash('Authorization code missing', 'error')
        return redirect(url_for('auth.login'))
        
    google_client_id = os.environ.get('GOOGLE_CLIENT_ID')
    google_client_secret = os.environ.get('GOOGLE_CLIENT_SECRET')
    
    if not google_client_id or not google_client_secret:
        flash('Server configuration error: Missing Google credentials', 'error')
        return redirect(url_for('auth.login'))
        
    # Exchange code for token
    token_url = 'https://oauth2.googleapis.com/token'
    token_data = {
        'code': code,
        'client_id': google_client_id,
        'client_secret': google_client_secret,
        'redirect_uri': url_for('auth.google_callback', _external=True),
        'grant_type': 'authorization_code'
    }
    
    try:
        r = requests.post(token_url, data=token_data)
        token_json = r.json()
        
        if 'error' in token_json:
            logger.error(f"Google Token Error: {token_json}")
            flash('Failed to connect with Google. Please try again.', 'error')
            return redirect(url_for('auth.login'))
            
        access_token = token_json.get('access_token')
        
        # Get User Info
        user_info_url = 'https://www.googleapis.com/oauth2/v2/userinfo'
        r_user = requests.get(user_info_url, headers={'Authorization': f'Bearer {access_token}'})
        user_info = r_user.json()
        
        email = user_info.get('email')
        name = user_info.get('name')
        
        if not email:
            flash('Could not retrieve email from Google', 'error')
            return redirect(url_for('auth.login'))
            
        # Check if user exists
        user = User.query.filter_by(email=email).first()
        
        if user:
            # User exists, login
            login_user(user)
            flash('Successfully logged in with Google!', 'success')
            return redirect(url_for('reports.dashboard'))
        else:
            # Register new user
            username = email.split('@')[0]
            # Ensure unique username
            base_username = username
            counter = 1
            while User.query.filter_by(username=username).first():
                username = f"{base_username}{counter}"
                counter += 1
                
            # Create Store
            store_name = f"{name.split(' ')[0]}'s Store" if name else "My Store"
            new_store = Store(name=store_name, subscription_status='trial')
            db.session.add(new_store)
            db.session.flush()
            
            # Create User
            new_user = User(
                username=username,
                email=email,
                role='admin',
                store_id=new_store.id,
                is_active=True
            )
            # Set a random password for security (user should reset if they want password login)
            random_pass = secrets.token_urlsafe(16)
            new_user.set_password(random_pass)
            
            db.session.add(new_user)
            db.session.add(Setting(key='store_name', value=store_name, store_id=new_store.id))
            
            db.session.commit()
            
            login_user(new_user)
            flash(f'Account created successfully! Welcome, {name}', 'success')
            return redirect(url_for('reports.dashboard'))
            
    except Exception as e:
        logger.error(f"Google Auth Exception: {e}")
        flash('An error occurred during Google login.', 'error')
        return redirect(url_for('auth.login'))

@auth_bp.route('/logout')
@login_required
def logout():
    logout_user()
    return redirect(url_for('auth.login'))
