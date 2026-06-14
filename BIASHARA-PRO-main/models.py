from flask_sqlalchemy import SQLAlchemy
from flask_login import UserMixin
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime, timezone

db = SQLAlchemy()

class Store(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    subscription_status = db.Column(db.String(20), default='trial') # trial, active, expired
    
    # Relationships
    users = db.relationship('User', backref='store', lazy=True)
    products = db.relationship('Product', backref='store', lazy=True)
    sales = db.relationship('Sale', backref='store', lazy=True)
    customers = db.relationship('Customer', backref='store', lazy=True)
    expenses = db.relationship('Expense', backref='store', lazy=True)
    suppliers = db.relationship('Supplier', backref='store', lazy=True)
    settings = db.relationship('Setting', backref='store', lazy=True)
    purchase_orders = db.relationship('PurchaseOrder', backref='store', lazy=True)
    stock_adjustments = db.relationship('StockAdjustment', backref='store', lazy=True)

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'subscription_status': self.subscription_status,
            'created_at': self.created_at.isoformat()
        }

class User(UserMixin, db.Model):
    __tablename__ = 'user'
    
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    email = db.Column(db.String(120), unique=True, nullable=True) # For account recovery
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default='staff') # admin, staff
    is_active = db.Column(db.Boolean, default=True)
    store_id = db.Column(db.Integer, db.ForeignKey('store.id'), nullable=True, index=True) # Nullable for compatibility during migration

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'email': self.email,
            'role': self.role,
            'is_active': self.is_active,
            'store_id': self.store_id
        }

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

class Product(db.Model):
    __tablename__ = 'product'
    
    id = db.Column(db.Integer, primary_key=True)
    store_id = db.Column(db.Integer, db.ForeignKey('store.id'), nullable=True, index=True) # Link to Store
    name = db.Column(db.String(100), nullable=False) # Removed unique=True constraint globally, handled per store in application logic
    category = db.Column(db.String(100), nullable=True)
    buy_price = db.Column(db.Float, nullable=False)
    sell_price = db.Column(db.Float, nullable=False)
    stock = db.Column(db.Float, default=0.0)
    unit = db.Column(db.String(20), default='pcs')  # pcs, kg, liter, mfuko
    allow_decimal = db.Column(db.Boolean, default=False)
    low_stock_threshold = db.Column(db.Float, default=5.0)
    is_deleted = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    last_updated = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    
    # Relationships
    batches = db.relationship('Batch', backref='product', lazy=True)
    sale_items = db.relationship('SaleItem', backref='product', lazy=True)
    purchase_order_items = db.relationship('PurchaseOrderItem', backref='product', lazy=True)
    stock_adjustments = db.relationship('StockAdjustment', backref='product', lazy=True)
    
    # Indexes for performance
    __table_args__ = (
        db.Index('ix_product_store_name', 'store_id', 'name'),  # For uniqueness check and filtering
        db.Index('ix_product_stock', 'store_id', 'stock'),  # For low stock queries
    )

    def to_dict(self):
        # Get last batch to find last supplier
        last_batch = Batch.query.filter_by(product_id=self.id).order_by(Batch.created_at.desc()).first()
        supplier_name = last_batch.supplier.name if last_batch and last_batch.supplier else "N/A"
        supplier_phone = last_batch.supplier.phone if last_batch and last_batch.supplier else "N/A"

        return {
            'id': self.id,
            'store_id': self.store_id,
            'name': self.name,
            'buy_price': self.buy_price,
            'sell_price': self.sell_price,
            'stock': self.stock,
            'unit': self.unit,
            'category': self.category,
            'allow_decimal': self.allow_decimal,
            'low_stock_threshold': self.low_stock_threshold,
            'is_deleted': self.is_deleted,
            'last_supplier_name': supplier_name,
            'last_supplier_phone': supplier_phone
        }

class Sale(db.Model):
    __tablename__ = 'sale'
    
    id = db.Column(db.Integer, primary_key=True)
    store_id = db.Column(db.Integer, db.ForeignKey('store.id'), nullable=True, index=True) # Link to Store
    total_amount = db.Column(db.Float, nullable=False)
    profit = db.Column(db.Float, nullable=False)
    payment_type = db.Column(db.String(20), default='cash')  # 'cash' or 'credit'
    customer_id = db.Column(db.Integer, db.ForeignKey('customer.id'), nullable=True, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=True, index=True) # Track who made the sale
    discount = db.Column(db.Float, default=0.0)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    
    items = db.relationship('SaleItem', backref='sale', lazy=True)
    customer = db.relationship('Customer', backref='sales')
    user = db.relationship('User', backref='sales')
    debt = db.relationship('Debt', backref='sale_ref', uselist=False)
    
    # Indexes for performance
    __table_args__ = (
        db.Index('ix_sale_store_date', 'store_id', 'created_at'),  # For daily reports and filtering
        db.Index('ix_sale_payment_type', 'store_id', 'payment_type'),  # For cash/credit filtering
    )

    def to_dict(self):
        return {
            'id': self.id,
            'store_id': self.store_id,
            'total_amount': self.total_amount,
            'profit': self.profit,
            'discount': self.discount,
            'payment_type': self.payment_type,
            'customer_id': self.customer_id,
            'customer_name': self.customer.name if self.customer else None,
            'user_name': self.user.username if self.user else 'Unknown',
            'created_at': self.created_at.isoformat(),
            'items': [item.to_dict() for item in self.items]
        }

class SaleItem(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    sale_id = db.Column(db.Integer, db.ForeignKey('sale.id'), nullable=False)
    product_id = db.Column(db.Integer, db.ForeignKey('product.id'), nullable=False)
    quantity = db.Column(db.Float, nullable=False)
    sell_price = db.Column(db.Float, nullable=False)
    subtotal = db.Column(db.Float, nullable=False)
    profit = db.Column(db.Float, nullable=False)

    # product relationship already defined in Product model via backref 'sale_items'
    # Wait, backref 'sale_items' is useful.
    # We might need explicit relationship here if we access item.product often.
    # The backref in Product: sale_items = db.relationship('SaleItem', backref='product', lazy=True)
    # This creates saleitem.product automatically.

    def to_dict(self):
        return {
            'product_id': self.product_id,
            'quantity': self.quantity,
            'sell_price': self.sell_price,
            'subtotal': self.subtotal,
            'profit': self.profit
        }

class Expense(db.Model):
    __tablename__ = 'expense'
    
    id = db.Column(db.Integer, primary_key=True)
    store_id = db.Column(db.Integer, db.ForeignKey('store.id'), nullable=True, index=True)
    description = db.Column(db.String(200), nullable=False)
    amount = db.Column(db.Float, nullable=False)
    category = db.Column(db.String(50), nullable=False) # Rent, Utility, Salary, Other
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=True, index=True) # Track who recorded
    date = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    
    user = db.relationship('User', backref='expenses')
    
    # Indexes for performance
    __table_args__ = (
        db.Index('ix_expense_store_date', 'store_id', 'date'),  # For daily reports
        db.Index('ix_expense_category', 'store_id', 'category'),  # For category filtering
    )

    def to_dict(self):
        return {
            'id': self.id,
            'description': self.description,
            'amount': self.amount,
            'category': self.category,
            'user_name': self.user.username if self.user else 'Unknown',
            'date': self.date.isoformat()
        }

class Customer(db.Model):
    __tablename__ = 'customer'
    
    id = db.Column(db.Integer, primary_key=True)
    store_id = db.Column(db.Integer, db.ForeignKey('store.id'), nullable=True, index=True)
    name = db.Column(db.String(100), nullable=False)
    phone = db.Column(db.String(20), nullable=True)
    debts = db.relationship('Debt', backref='customer', lazy=True)
    
    # Indexes for performance
    __table_args__ = (
        db.Index('ix_customer_store_name', 'store_id', 'name'),  # For searching and uniqueness
    )

    @property
    def balance(self):
        total_outstanding = 0
        for d in self.debts:
            if d.status == 'Unpaid':
                paid = sum(p.amount for p in d.payments)
                remaining = d.amount - paid
                if remaining > 0.1:
                    total_outstanding += remaining
        return total_outstanding

    def to_dict(self):
        # Calculate true outstanding debt (Amount - Paid) for Unpaid debts
        total_outstanding = 0
        unpaid_debts = []
        
        for d in self.debts:
            if d.status == 'Unpaid':
                paid = sum(p.amount for p in d.payments)
                remaining = d.amount - paid
                if remaining > 0.1:
                    unpaid_debts.append(d.to_dict())
        
        total_outstanding = sum(d['remaining_amount'] for d in unpaid_debts)

        return {
            'id': self.id,
            'store_id': self.store_id,
            'name': self.name,
            'phone': self.phone,
            'total_debt': total_outstanding,
            'debts': unpaid_debts
        }

class Debt(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    customer_id = db.Column(db.Integer, db.ForeignKey('customer.id'), nullable=False)
    sale_id = db.Column(db.Integer, db.ForeignKey('sale.id'), nullable=True)  # Link to credit sale
    amount = db.Column(db.Float, nullable=False)
    description = db.Column(db.String(200), nullable=True)
    date = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    status = db.Column(db.String(20), default='Unpaid')  # Unpaid, Paid
    
    # Relationships
    # sale = db.relationship('Sale', backref='debt') # Conflicts with Sale.debt? 
    # In Sale: debt = db.relationship('Debt', backref='sale_ref', uselist=False)
    # So db.backref('sale_ref') creates debt.sale_ref
    # Let's rely on that.

    def to_dict(self):
        paid_amount = sum(p.amount for p in self.payments)
        return {
            'id': self.id,
            'customer_id': self.customer_id,
            'customer_name': self.customer.name,
            'sale_id': self.sale_id,
            'amount': self.amount,
            'remaining_amount': self.amount - paid_amount,
            'description': self.description,
            'date': self.date.isoformat(),
            'status': self.status
        }

class DebtPayment(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    debt_id = db.Column(db.Integer, db.ForeignKey('debt.id'), nullable=False)
    amount = db.Column(db.Float, nullable=False)
    date = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    
    # Relationship
    debt_rel = db.relationship('Debt', backref=db.backref('payments', lazy=True))

    def to_dict(self):
        return {
            'id': self.id,
            'debt_id': self.debt_id,
            'amount': self.amount,
            'date': self.date.isoformat()
        }

class Setting(db.Model):
    __tablename__ = 'setting'
    
    id = db.Column(db.Integer, primary_key=True)
    store_id = db.Column(db.Integer, db.ForeignKey('store.id'), nullable=True, index=True)
    key = db.Column(db.String(50), nullable=False)
    value = db.Column(db.String(200), nullable=True)
    
    # Indexes for performance
    __table_args__ = (
        db.Index('ix_setting_store_key', 'store_id', 'key'),  # For settings lookup
    )

    def to_dict(self):
        return {
            'key': self.key,
            'value': self.value
        }

class Supplier(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    store_id = db.Column(db.Integer, db.ForeignKey('store.id'), nullable=True)
    name = db.Column(db.String(100), nullable=False)
    contact_person = db.Column(db.String(100), nullable=True)
    phone = db.Column(db.String(20), nullable=True)
    email = db.Column(db.String(100), nullable=True)
    address = db.Column(db.String(200), nullable=True)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'contact_person': self.contact_person,
            'phone': self.phone,
            'email': self.email,
            'address': self.address,
            'created_at': self.created_at.isoformat()
        }

class Batch(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    product_id = db.Column(db.Integer, db.ForeignKey('product.id'), nullable=False)
    supplier_id = db.Column(db.Integer, db.ForeignKey('supplier.id'), nullable=True)
    quantity = db.Column(db.Float, nullable=False)
    buy_price = db.Column(db.Float, nullable=False)
    manufacture_date = db.Column(db.DateTime, nullable=True)
    expiry_date = db.Column(db.DateTime, nullable=True)
    batch_number = db.Column(db.String(50), nullable=True)
    landing_cost = db.Column(db.Float, default=0.0) # transport, fuel, etc.
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    supplier = db.relationship('Supplier', backref='batches')
    # Product relationship via backref 'batches' in Product

    def to_dict(self):
        return {
            'id': self.id,
            'product_id': self.product_id,
            'product_name': self.product.name,
            'supplier_id': self.supplier_id,
            'supplier_name': self.supplier.name if self.supplier else None,
            'quantity': self.quantity,
            'buy_price': self.buy_price,
            'manufacture_date': self.manufacture_date.isoformat() if self.manufacture_date else None,
            'expiry_date': self.expiry_date.isoformat() if self.expiry_date else None,
            'batch_number': self.batch_number,
            'landing_cost': self.landing_cost,
            'created_at': self.created_at.isoformat()
        }

class PurchaseOrder(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    store_id = db.Column(db.Integer, db.ForeignKey('store.id'), nullable=True)
    supplier_id = db.Column(db.Integer, db.ForeignKey('supplier.id'), nullable=False)
    order_date = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    expected_delivery_date = db.Column(db.DateTime, nullable=True)
    status = db.Column(db.String(50), default='Pending') # Pending, Ordered, Received, Cancelled
    total_amount = db.Column(db.Float, default=0.0)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False) # User who created PO
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    supplier = db.relationship('Supplier', backref='purchase_orders')
    user = db.relationship('User', backref='purchase_orders')
    items = db.relationship('PurchaseOrderItem', backref='purchase_order', lazy=True)

    def to_dict(self):
        return {
            'id': self.id,
            'supplier_id': self.supplier_id,
            'supplier_name': self.supplier.name,
            'order_date': self.order_date.isoformat(),
            'expected_delivery_date': self.expected_delivery_date.isoformat() if self.expected_delivery_date else None,
            'status': self.status,
            'total_amount': self.total_amount,
            'user_id': self.user_id,
            'user_name': self.user.username,
            'created_at': self.created_at.isoformat(),
            'items': [item.to_dict() for item in self.items]
        }


class PurchaseOrderItem(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    purchase_order_id = db.Column(db.Integer, db.ForeignKey('purchase_order.id'), nullable=False)
    product_id = db.Column(db.Integer, db.ForeignKey('product.id'), nullable=False)
    ordered_quantity = db.Column(db.Float, nullable=False)
    received_quantity = db.Column(db.Float, default=0.0)
    buy_price = db.Column(db.Float, nullable=False)
    subtotal = db.Column(db.Float, nullable=False)
    
    # product relationship via backref 'purchase_order_items' in Product

    def to_dict(self):
        return {
            'id': self.id,
            'purchase_order_id': self.purchase_order_id,
            'product_id': self.product_id,
            'product_name': self.product.name,
            'ordered_quantity': self.ordered_quantity,
            'received_quantity': self.received_quantity,
            'buy_price': self.buy_price,
            'subtotal': self.subtotal
        }


class StockAdjustment(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    store_id = db.Column(db.Integer, db.ForeignKey('store.id'), nullable=True)
    product_id = db.Column(db.Integer, db.ForeignKey('product.id'), nullable=False)
    quantity_change = db.Column(db.Float, nullable=False) # positive for increase, negative for decrease
    reason = db.Column(db.String(200), nullable=False) # e.g., 'Damage', 'Theft', 'Return', 'Correction'
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    date = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    # user relationship
    user = db.relationship('User', backref='stock_adjustments')
    # product relationship via backref in Product

    def to_dict(self):
        return {
            'id': self.id,
            'product_id': self.product_id,
            'product_name': self.product.name,
            'quantity_change': self.quantity_change,
            'reason': self.reason,
            'user_id': self.user_id,
            'user_name': self.user.username,
            'date': self.date.isoformat()
        }


class DailyClose(db.Model):
    __tablename__ = 'daily_close'
    
    id = db.Column(db.Integer, primary_key=True)
    store_id = db.Column(db.Integer, db.ForeignKey('store.id'), nullable=False, index=True)
    date = db.Column(db.Date, nullable=False) # The actual day being closed
    total_sales = db.Column(db.Float, nullable=False)
    total_expenses = db.Column(db.Float, nullable=False)
    net_profit = db.Column(db.Float, nullable=False)
    cash_on_hand = db.Column(db.Float, nullable=False) # Physical cash entered by user
    closed_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    closed_by_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    
    # Ensure only one close per store per date
    __table_args__ = (
        db.Index('ix_daily_close_store_date', 'store_id', 'date', unique=True),
    )

    user = db.relationship('User', backref='closed_days')

    def to_dict(self):
        return {
            'id': self.id,
            'date': self.date.isoformat(),
            'total_sales': self.total_sales,
            'total_expenses': self.total_expenses,
            'net_profit': self.net_profit,
            'cash_on_hand': self.cash_on_hand,
            'closed_at': self.closed_at.isoformat(),
            'closed_by': self.user.username if self.user else 'Unknown'
        }

class AuditLog(db.Model):
    __tablename__ = 'audit_log'
    
    id = db.Column(db.Integer, primary_key=True)
    store_id = db.Column(db.Integer, db.ForeignKey('store.id'), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=True, index=True)
    action = db.Column(db.String(50), nullable=False) # e.g., 'DELETE_SALE', 'CHANGE_PRICE'
    target_type = db.Column(db.String(50), nullable=True) # e.g., 'Sale', 'Product'
    target_id = db.Column(db.Integer, nullable=True)
    details = db.Column(db.Text, nullable=True) # JSON or descriptive string
    ip_address = db.Column(db.String(45), nullable=True)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

    user = db.relationship('User', backref='audit_logs')

    def to_dict(self):
        return {
            'id': self.id,
            'user_name': self.user.username if self.user else 'System',
            'action': self.action,
            'target_type': self.target_type,
            'target_id': self.target_id,
            'details': self.details,
            'created_at': self.created_at.isoformat()
        }

def log_action(store_id, user_id, action, target_type=None, target_id=None, details=None, ip_address=None):
    try:
        new_log = AuditLog(
            store_id=store_id,
            user_id=user_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            details=details,
            ip_address=ip_address
        )
        db.session.add(new_log)
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        # Fallback to standard logging if DB logging fails
        import logging
        logging.getLogger(__name__).error(f"Failed to log audit action: {str(e)}")
