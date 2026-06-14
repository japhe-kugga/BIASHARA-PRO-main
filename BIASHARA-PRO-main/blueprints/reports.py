from flask import Blueprint, render_template, jsonify, request, Response
import io
import csv
from flask_login import login_required, current_user
import logging
from datetime import datetime, timedelta, timezone


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)
from sqlalchemy import func
from models import db, Sale, SaleItem, Expense, Product, log_action, Customer, Debt, DebtPayment, Setting

from security import require_admin
logger = logging.getLogger(__name__)

reports_bp = Blueprint('reports', __name__)

@reports_bp.route('/dashboard')
@login_required
def dashboard():
    if current_user.role != 'admin':
        return render_template('sales.html', user=current_user) # Redirect logic might be better as actual redirect
    return render_template('dashboard.html', user=current_user)

@reports_bp.route('/reports')
@login_required
def reports():
    if current_user.role != 'admin':
        return render_template('dashboard.html', user=current_user)
    return render_template('reports.html', user=current_user)

@reports_bp.route('/daily_report')
@login_required
def daily_report():
    return render_template('daily_report.html', user=current_user)

# --- Reports API ---

@reports_bp.route('/api/reports/profit_loss', methods=['GET'])
@login_required
def get_profit_loss_report():
    thirty_days_ago = utcnow() - timedelta(days=30)
    
    sales_stats = db.session.query(
        func.date(Sale.created_at).label('date'),
        func.sum(Sale.total_amount).label('revenue'),
        func.sum(Sale.profit).label('profit')
    ).filter(Sale.store_id == current_user.store_id, Sale.created_at >= thirty_days_ago)\
     .group_by(func.date(Sale.created_at)).all()

    expense_stats = db.session.query(
        func.date(Expense.date).label('date'),
        func.sum(Expense.amount).label('total_expense')
    ).filter(Expense.store_id == current_user.store_id, Expense.date >= thirty_days_ago)\
     .group_by(func.date(Expense.date)).all()
    
    daily_map = {}
    for s in sales_stats:
        d = str(s.date)
        daily_map.setdefault(d, {'date': d, 'revenue': 0, 'gross_profit': 0, 'expense': 0, 'net_profit': 0})
        daily_map[d]['revenue'] = s.revenue or 0
        daily_map[d]['gross_profit'] = s.profit or 0
        
    for e in expense_stats:
        d = str(e.date)
        daily_map.setdefault(d, {'date': d, 'revenue': 0, 'gross_profit': 0, 'expense': 0, 'net_profit': 0})
        daily_map[d]['expense'] = e.total_expense or 0
        
    daily_data = []
    for d in sorted(daily_map.keys()):
        row = daily_map[d]
        row['net_profit'] = row['gross_profit'] - row['expense']
        daily_data.append(row)
    
    product_stats = db.session.query(
        Product.name,
        func.sum(SaleItem.quantity).label('units_sold'),
        func.sum(SaleItem.subtotal).label('revenue'),
        func.sum(SaleItem.profit).label('profit')
    ).join(Product, SaleItem.product_id == Product.id)\
     .filter(Product.store_id == current_user.store_id)\
     .group_by(Product.name)\
     .order_by(func.sum(SaleItem.profit).desc()).limit(10).all()
     
    product_data = [{
        'name': r.name, 
        'units_sold': r.units_sold, 
        'revenue': r.revenue, 
        'profit': r.profit
    } for r in product_stats]
    
    return jsonify({
        'daily_breakdown': daily_data,
        'product_performance': product_data
    })

@reports_bp.route('/api/reports/daily_summary', methods=['GET'])
@login_required
def get_daily_summary():
    date_str = request.args.get('date', utcnow().strftime('%Y-%m-%d'))
    try:
        dt = datetime.strptime(date_str, '%Y-%m-%d')
    except:
        dt = utcnow()
    
    start_date = dt.replace(hour=0, minute=0, second=0, microsecond=0)
    end_date = start_date + timedelta(days=1)
    
    sales = Sale.query.filter(Sale.store_id == current_user.store_id, Sale.created_at >= start_date, Sale.created_at < end_date).all()
    cash_sales = sum(s.total_amount for s in sales if s.payment_type == 'cash')
    credit_sales = sum(s.total_amount for s in sales if s.payment_type == 'credit')
    total_gross_profit = sum(s.profit for s in sales)

    expenses = Expense.query.filter(Expense.store_id == current_user.store_id, Expense.date >= start_date, Expense.date < end_date).all()
    total_expenses = sum(e.amount for e in expenses)

    debts = Debt.query.join(Customer).filter(Customer.store_id == current_user.store_id, Debt.date >= start_date, Debt.date < end_date).all()
    total_new_debts = sum(d.amount for d in debts)

    repayments = DebtPayment.query.join(Debt).join(Customer).filter(Customer.store_id == current_user.store_id, DebtPayment.date >= start_date, DebtPayment.date < end_date).all()
    total_repayments = sum(r.amount for r in repayments)

    net_cash_flow = cash_sales + total_repayments - total_expenses
    net_profit = total_gross_profit - total_expenses
    
    sales_list = [{
        'time': s.created_at.strftime('%H:%M'),
        'amount': s.total_amount,
        'discount': s.discount,
        'payment': s.payment_type,
        'seller': s.user.username if s.user else 'Unknown',
        'items': ', '.join([i.product.name for i in s.items]) if s.items else '-',
        'type': 'sale'
    } for s in sales]

    expenses_list = [{
        'time': e.date.strftime('%H:%M'),
        'description': e.description,
        'amount': e.amount,
        'category': e.category,
        'staff': e.user.username if e.user else 'System',
        'type': 'expense'
    } for e in expenses]

    return jsonify({
        'date': date_str,
        'cash_sales': cash_sales,
        'credit_sales': credit_sales,
        'total_sales': cash_sales + credit_sales,
        'gross_profit': total_gross_profit,
        'expenses': total_expenses,
        'new_debts': total_new_debts,
        'debt_repayments': total_repayments,
        'net_profit': net_profit,
        'net_cash_flow': net_cash_flow,
        'sales_count': len(sales),
        'expenses_count': len(expenses),
        'sales_list': sales_list,
        'expenses_list': expenses_list
    })

@reports_bp.route('/api/analytics', methods=['GET'])
@login_required
def get_analytics():
    top_selling = db.session.query(
        Product.name, 
        func.sum(SaleItem.quantity).label('total_qty')
    ).join(SaleItem)\
     .filter(Product.store_id == current_user.store_id)\
     .group_by(Product.name).order_by(func.sum(SaleItem.quantity).desc()).limit(5).all()

    end_date = utcnow()
    start_date = end_date - timedelta(days=7)
    
    daily_sales = db.session.query(
        func.date(Sale.created_at).label('date'),
        func.sum(Sale.total_amount).label('total')
    ).filter(Sale.store_id == current_user.store_id, Sale.created_at >= start_date)\
     .group_by(func.date(Sale.created_at)).all()

    low_stock = Product.query.filter(Product.store_id == current_user.store_id, Product.stock <= Product.low_stock_threshold).count()

    return jsonify({
        'top_selling': [{'name': r[0], 'quantity': r[1]} for r in top_selling],
        'daily_sales': [{'date': r[0], 'total': r[1]} for r in daily_sales],
        'low_stock_count': low_stock
    })

@reports_bp.route('/api/reports/sales/export', methods=['GET'])
@login_required
def export_sales():
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403
        
    try:
        # Get date range from args or default to last 30 days
        days = int(request.args.get('days', 30))
        start_date = utcnow() - timedelta(days=days)
        
        sales = Sale.query.filter(Sale.store_id == current_user.store_id, Sale.created_at >= start_date).all()
        
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(['ID', 'Date', 'Amount', 'Profit', 'Discount', 'Payment Type', 'Customer', 'User'])
        
        for s in sales:
            writer.writerow([
                s.id, 
                s.created_at.strftime('%Y-%m-%d %H:%M'), 
                s.total_amount, 
                s.profit, 
                s.discount, 
                s.payment_type, 
                s.customer.name if s.customer else 'Guest', 
                s.user.username if s.user else 'Unknown'
            ])
        
        output.seek(0)
        return Response(
            output.getvalue(),
            mimetype="text/csv",
            headers={"Content-disposition": f"attachment; filename=sales_export_{days}days.csv"}
        )
    except Exception as e:
        logger.error(f"Sales export error: {str(e)}")
        return jsonify({'error': 'Export failed'}), 500

# Placeholder for delete_sale function as requested by the user's edit,
# assuming it would be a new route or part of an existing one.
# The provided snippet was syntactically incorrect and misplaced in the original request.
# This is a corrected and properly placed example of how log_action would be used.
@reports_bp.route('/api/sales/<int:id>', methods=['DELETE'])
@login_required
def delete_sale(id):
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403
    
    sale = Sale.query.filter_by(id=id, store_id=current_user.store_id).first()
    if not sale:
        return jsonify({'error': 'Sale not found'}), 404

    try:
        log_action(current_user.store_id, current_user.id, 'DELETE_SALE', 'Sale', id, f"Amount: {sale.total_amount}, Items: {len(sale.items)}")
        db.session.delete(sale)
        db.session.commit()
        return jsonify({'message': 'Sale deleted successfully'})
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting sale {id}: {str(e)}")
        return jsonify({'error': 'Failed to delete sale'}), 500

@reports_bp.route('/api/reports/category_profit', methods=['GET'])
@login_required
@require_admin
def get_category_profit():
    # Analyze profit per category
    category_stats = db.session.query(
        Product.category,
        func.sum(SaleItem.quantity).label('units_sold'),
        func.sum(SaleItem.subtotal).label('revenue'),
        func.sum(SaleItem.profit).label('profit')
    ).join(Product, SaleItem.product_id == Product.id)\
     .filter(Product.store_id == current_user.store_id)\
     .group_by(Product.category)\
     .order_by(func.sum(SaleItem.profit).desc()).all()
     
    data = [{
        'category': r.category or 'Uncategorized',
        'units_sold': r.units_sold,
        'revenue': r.revenue,
        'profit': r.profit
    } for r in category_stats]
    
    return jsonify(data)
