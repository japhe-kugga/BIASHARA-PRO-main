from flask import Blueprint, jsonify, request, render_template, redirect, url_for
from flask_login import login_required, current_user
import logging
from models import db, User, Setting, AuditLog, log_action
from security import sanitize_input

logger = logging.getLogger(__name__)

admin_bp = Blueprint('admin', __name__)

@admin_bp.route('/settings')
@login_required
def settings():
    if current_user.role != 'admin':
        return redirect(url_for('reports.dashboard'))
    return render_template('settings.html', user=current_user)

@admin_bp.route('/api/users', methods=['GET', 'POST'])
@login_required
def manage_users():
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403

    if request.method == 'POST':
        data = request.json
        username = data.get('username')
        if User.query.filter_by(username=username).first():
            return jsonify({'error': 'Username taken'}), 400
            
        new_user = User(
            username=username, 
            email=data.get('email'), 
            role=data.get('role', 'staff'),
            store_id=current_user.store_id
        )
        new_user.set_password(data.get('password'))
        db.session.add(new_user)
        db.session.commit()
        log_action(current_user.store_id, current_user.id, 'CREATE_USER', 'User', new_user.id, f"Created user: {username}")
        return jsonify({'message': 'User created', 'id': new_user.id}), 201

    users = User.query.filter_by(store_id=current_user.store_id).all()
    return jsonify([u.to_dict() for u in users])

@admin_bp.route('/api/users/<int:id>', methods=['DELETE'])
@login_required
def delete_user(id):
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403
    user = User.query.filter_by(id=id, store_id=current_user.store_id).first_or_404()
    if id == current_user.id:
        return jsonify({'error': 'Cannot delete self'}), 400
    
    log_action(current_user.store_id, current_user.id, 'DELETE_USER', 'User', id, f"Deleted user: {user.username}")
    db.session.delete(user)
    db.session.commit()
    return jsonify({'message': 'User deleted'})

@admin_bp.route('/api/settings', methods=['GET', 'POST'])
@login_required
def manage_settings():
    if request.method == 'POST':
        if current_user.role != 'admin':
            return jsonify({'error': 'Unauthorized'}), 403
        data = request.json
        for key, value in data.items():
            setting = Setting.query.filter_by(store_id=current_user.store_id, key=key).first()
            if setting:
                setting.value = value
            else:
                new_setting = Setting(store_id=current_user.store_id, key=key, value=value)
                db.session.add(new_setting)
        db.session.commit()
        log_action(current_user.store_id, current_user.id, 'UPDATE_SETTINGS', details=f"Keys: {', '.join(data.keys())}")
        return jsonify({'message': 'Settings saved'})
    
    settings = Setting.query.filter_by(store_id=current_user.store_id).all()
    settings_dict = {s.key: s.value for s in settings}
    return jsonify(settings_dict)

@admin_bp.route('/health')
def health_check():
    try:
        db.session.execute(db.text('SELECT 1'))
        return jsonify({'status': 'healthy'})
    except Exception as e:
        return jsonify({'status': 'unhealthy'}), 500

@admin_bp.route('/api/audit-logs', methods=['GET'])
@login_required
def get_audit_logs():
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403
    logs = AuditLog.query.filter_by(store_id=current_user.store_id).order_by(AuditLog.created_at.desc()).limit(100).all()
    return jsonify([l.to_dict() for l in logs])
