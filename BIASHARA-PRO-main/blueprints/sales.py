from flask import Blueprint, render_template, request, jsonify, Response
import io
import csv
from flask_login import login_required, current_user
import logging
from datetime import datetime, timezone


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)
from models import db, Sale, SaleItem, Expense, Customer, Debt, DebtPayment, Product
from security import rate_limit, sanitize_input, validate_phone

logger = logging.getLogger(__name__)

sales_bp = Blueprint('sales', __name__)

@sales_bp.route('/sales')
@login_required
def sales():
    return render_template('sales.html', user=current_user)

@sales_bp.route('/expenses')
@login_required
def expenses():
    return render_template('expenses.html', user=current_user)

@sales_bp.route('/customers')
@login_required
def customers():
    return render_template('customers.html', user=current_user)

# --- Sales API ---

@sales_bp.route('/api/sales', methods=['POST'])
@login_required
@rate_limit
def add_sale():
    try:
        data = request.get_json()
        items = data.get('items', [])
        payment_type = data.get('payment_type', 'cash')
        customer_id = data.get('customer_id')
        discount = float(data.get('discount', 0))

        if customer_id:
            customer = Customer.query.filter_by(id=customer_id, store_id=current_user.store_id).first()
            if not customer:
                 return jsonify({'error': 'Customer not found'}), 400

        total_amount = 0
        total_profit = 0
        sale_items = []
        item_names = []
        
        for item in items:
            product = Product.query.filter_by(id=item['product_id'], store_id=current_user.store_id).first()
            if not product:
                raise Exception(f"Product {item['product_id']} not found")
                
            if product.stock < item['quantity']:
                raise Exception(f"Not enough stock for {product.name}")
                
            subtotal = product.sell_price * item['quantity']
            profit = (product.sell_price - product.buy_price) * item['quantity']
            
            product.stock -= item['quantity']
            
            sale_item = SaleItem(
                product_id=product.id,
                quantity=item['quantity'],
                sell_price=product.sell_price,
                subtotal=subtotal,
                profit=profit
            )
            sale_items.append(sale_item)
            item_names.append(product.name)
            total_amount += subtotal
            total_profit += profit
            
        offline_timestamp = data.get('offline_timestamp')
        created_at = utcnow()
        if offline_timestamp:
            try:
                created_at = datetime.fromisoformat(offline_timestamp.replace('Z', '+00:00'))
            except ValueError:
                pass

        new_sale = Sale(
            store_id=current_user.store_id,
            total_amount=total_amount - discount, 
            profit=total_profit - discount, 
            discount=discount,
            payment_type=payment_type,
            customer_id=customer_id if payment_type == 'credit' else None,
            user_id=current_user.id,
            items=sale_items,
            created_at=created_at
        )
        db.session.add(new_sale)
        db.session.flush()
        
        if payment_type == 'credit':
            new_debt = Debt(
                customer_id=customer_id,
                sale_id=new_sale.id,
                amount=new_sale.total_amount,
                description=f"Credit sale: {', '.join(item_names)}",
                status='Unpaid'
            )
            db.session.add(new_debt)
        
        db.session.commit()
        return jsonify(new_sale.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 400

# --- Expenses API ---

@sales_bp.route('/api/expenses', methods=['GET', 'POST'])
@login_required
def manage_expenses():
    if request.method == 'POST':
        data = request.json
        new_expense = Expense(
            store_id=current_user.store_id,
            description=data['description'],
            amount=float(data['amount']),
            category=data['category'],
            user_id=current_user.id,
            date=utcnow()
        )
        db.session.add(new_expense)
        db.session.commit()
        return jsonify(new_expense.to_dict()), 201
    
    expenses = Expense.query.filter_by(store_id=current_user.store_id).order_by(Expense.date.desc()).all()
    return jsonify([e.to_dict() for e in expenses])

@sales_bp.route('/api/expenses/<int:id>', methods=['DELETE'])
@login_required
def delete_expense(id):
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403
    expense = Expense.query.filter_by(id=id, store_id=current_user.store_id).first_or_404()
    db.session.delete(expense)
    db.session.commit()
    return jsonify({'message': 'Deleted'})

# --- Customers API ---

@sales_bp.route('/api/customers', methods=['GET', 'POST'])
@login_required
def manage_customers():
    if request.method == 'POST':
        data = request.json
        try:
            name = sanitize_input(data.get('name'))
            if not name: raise ValueError("Name required")
            
            existing = Customer.query.filter_by(store_id=current_user.store_id, name=name).first()
            if existing: return jsonify({'error': 'Customer exists'}), 400

            new_customer = Customer(
                store_id=current_user.store_id,
                name=name,
                phone=validate_phone(data.get('phone'))
            )
            db.session.add(new_customer)
            db.session.commit()
            return jsonify(new_customer.to_dict()), 201
        except Exception as e:
            return jsonify({'error': str(e)}), 400
    
    customers = Customer.query.filter_by(store_id=current_user.store_id).all()
    return jsonify([c.to_dict() for c in customers])

@sales_bp.route('/api/customers/<int:id>', methods=['PUT', 'DELETE'])
@login_required
def update_delete_customer(id):
    customer = Customer.query.filter_by(id=id, store_id=current_user.store_id).first_or_404()
    
    if request.method == 'PUT':
        data = request.json
        if 'name' in data: customer.name = sanitize_input(data['name'])
        if 'phone' in data: customer.phone = validate_phone(data['phone'])
        db.session.commit()
        return jsonify(customer.to_dict())

    if request.method == 'DELETE':
        active_debts = [d for d in customer.debts if d.status == 'Unpaid']
        if active_debts: return jsonify({'error': 'Cannot delete customer with active debts'}), 400
        
        for sale in customer.sales: sale.customer_id = None
        for debt in customer.debts:
            for payment in debt.payments: db.session.delete(payment)
            db.session.delete(debt)
            
        db.session.delete(customer)
        db.session.commit()
        return jsonify({'message': 'Deleted'})

# --- Debts API ---

@sales_bp.route('/api/debts', methods=['POST'])
@login_required
def add_debt():
    data = request.json
    customer = Customer.query.filter_by(id=data['customer_id'], store_id=current_user.store_id).first_or_404()
    
    new_debt = Debt(
        customer_id=customer.id,
        amount=float(data['amount']),
        description=data.get('description', 'Credit Sale'),
        status='Unpaid'
    )
    db.session.add(new_debt)
    db.session.commit()
    return jsonify(new_debt.to_dict()), 201

@sales_bp.route('/api/debts/<int:id>/pay', methods=['POST'])
@login_required
def pay_debt(id):
    debt = Debt.query.join(Customer).filter(Debt.id==id, Customer.store_id==current_user.store_id).first_or_404()
    data = request.json
    amount = float(data.get('amount', 0))
    if amount <= 0: return jsonify({'error': 'Invalid amount'}), 400

    payment = DebtPayment(debt_id=debt.id, amount=amount)
    db.session.add(payment)
    db.session.flush()
    
    total_paid = sum(p.amount for p in debt.payments)
    if total_paid >= debt.amount - 0.1:
        debt.status = 'Paid'
        
    db.session.commit()
    return jsonify(debt.to_dict())

@sales_bp.route('/api/customers/export', methods=['GET'])
@login_required
def export_customers():
    if current_user.role != 'admin':
        return jsonify({'error': 'Unauthorized'}), 403
    try:
        customers = Customer.query.filter_by(store_id=current_user.store_id).all()
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(['ID', 'Name', 'Phone', 'Balance'])
        for c in customers:
            writer.writerow([c.id, c.name, c.phone, c.balance])
        output.seek(0)
        return Response(
            output.getvalue(),
            mimetype="text/csv",
            headers={"Content-disposition": "attachment; filename=customers_export.csv"}
        )
    except Exception as e:
        logger.error(f"Customer export error: {str(e)}")
        return jsonify({'error': 'Export failed'}), 500
