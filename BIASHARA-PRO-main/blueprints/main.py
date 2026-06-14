from flask import Blueprint, render_template, redirect, url_for
from flask_login import login_required, current_user

main_bp = Blueprint('main', __name__)

@main_bp.route('/')
def index():
    if current_user.is_authenticated:
        return redirect(url_for('reports.dashboard'))
    return render_template('landing.html')

@main_bp.route('/help')
@login_required
def help():
    return render_template('help.html', user=current_user)

@main_bp.route('/terms')
def terms():
    return render_template('terms.html')

@main_bp.route('/privacy')
def privacy():
    return render_template('privacy.html')

@main_bp.route('/faq')
def faq():
    return render_template('faq.html')
