from flask import Blueprint, render_template, request, jsonify, current_app, Response
import io
import csv
from flask_login import login_required, current_user
import logging
from models import db, Product, Supplier, Batch, PurchaseOrder, PurchaseOrderItem, StockAdjustment, log_action, SaleItem
from security import rate_limit, sanitize_input, require_admin

logger = logging.getLogger(__name__)

inventory_bp = Blueprint('inventory', __name__)

@inventory_bp.route('/inventory')
@login_required
def inventory():
    return render_template('inventory.html', user=current_user)

# --- Products API ---

@inventory_bp.route('/api/products', methods=['GET', 'POST'])
@login_required
@rate_limit
def manage_products():
    if request.method == 'GET':
        try:
            # TENANT FILTER
            products = Product.query.filter_by(store_id=current_user.store_id).all()
            return jsonify([p.to_dict() for p in products])
        except Exception as e:
            logger.error(f"Error fetching products: {str(e)}")
            return jsonify({'error': 'Failed to fetch products'}), 500

    if request.method == 'POST':
        if current_user.role != 'admin':
            return jsonify({'error': 'Unauthorized'}), 403

        try:
            data = request.get_json()
            name = sanitize_input(data.get('name', ''))
            
            # Name unique per store check
            if Product.query.filter_by(store_id=current_user.store_id, name=name).first():
                return jsonify({'error': 'Product name already exists in your store'}), 400

            new_product = Product(
                store_id=current_user.store_id, # Link to Store
                name=name,
                buy_price=float(data.get('buy_price', 0)),
                sell_price=float(data.get('sell_price', 0)),
                stock=float(data.get('stock', 0)),
                unit=sanitize_input(data.get('unit', 'pcs')),
                allow_decimal=bool(data.get('allow_decimal', False)),
                low_stock_threshold=int(data.get('low_stock_threshold', 5))
            )

            db.session.add(new_product)
            db.session.commit()
            log_action(current_user.store_id, current_user.id, 'CREATE_PRODUCT', 'Product', new_product.id, f"Created product: {name}")
            return jsonify(new_product.to_dict()), 201

        except Exception as e:
            db.session.rollback()
            return jsonify({'error': str(e)}), 400

@inventory_bp.route('/api/products/<int:id>', methods=['PUT', 'DELETE'])
@login_required
def update_product(id):
    # TENANT FILTER: Ensure product belongs to user's store
    product = Product.query.filter_by(id=id, store_id=current_user.store_id).first_or_404()
    
    if request.method == 'PUT':
        if current_user.role != 'admin': return jsonify({'error': 'Unauthorized'}), 403
        data = request.json
        product.name = data.get('name', product.name)
        product.buy_price = float(data.get('buy_price', product.buy_price))
        product.sell_price = data.get('sell_price', product.sell_price)
        product.stock = data.get('stock', product.stock)
        product.unit = data.get('unit', product.unit)
        product.allow_decimal = data.get('allow_decimal', product.allow_decimal)
        product.low_stock_threshold = int(data.get('low_stock_threshold', product.low_stock_threshold))
        db.session.commit()
        log_action(current_user.store_id, current_user.id, 'UPDATE_PRODUCT', 'Product', id, f"Updated: {product.name}. Stock: {product.stock}, Price: {product.sell_price}")
        return jsonify(product.to_dict())

    if request.method == 'DELETE':
        if current_user.role != 'admin': return jsonify({'error': 'Unauthorized'}), 403
        product.is_deleted = True # Soft delete
        db.session.commit()
        log_action(current_user.store_id, current_user.id, 'DELETE_PRODUCT', 'Product', id, f"Soft deleted: {product.name}")
        return jsonify({'message': 'Deleted'})

# --- Suppliers API ---

@inventory_bp.route('/api/suppliers', methods=['GET', 'POST'])
@login_required
@require_admin
def manage_suppliers():
    if request.method == 'POST':
        data = request.json
        new_supplier = Supplier(
            store_id=current_user.store_id,
            name=sanitize_input(data['name']),
            contact_person=sanitize_input(data.get('contact_person')),
            phone=data.get('phone'),
            email=data.get('email'),
            address=data.get('address')
        )
        db.session.add(new_supplier)
        db.session.commit()
        return jsonify(new_supplier.to_dict()), 201

    suppliers = Supplier.query.filter_by(store_id=current_user.store_id).all()
    return jsonify([s.to_dict() for s in suppliers])

@inventory_bp.route('/api/suppliers/<int:id>', methods=['PUT', 'DELETE'])
@login_required
@require_admin
def update_delete_supplier(id):
    supplier = Supplier.query.filter_by(id=id, store_id=current_user.store_id).first_or_404()
    if request.method == 'PUT':
        data = request.json
        supplier.name = data.get('name', supplier.name)
        supplier.contact_person = data.get('contact_person', supplier.contact_person)
        supplier.phone = data.get('phone', supplier.phone)
        supplier.email = data.get('email', supplier.email)
        supplier.address = data.get('address', supplier.address)
        db.session.commit()
        return jsonify(supplier.to_dict())
    
    if request.method == 'DELETE':
        db.session.delete(supplier)
        db.session.commit()
        return jsonify({'message': 'Deleted'})

# --- Batches API ---

@inventory_bp.route('/api/batches', methods=['GET', 'POST'])
@login_required
@require_admin
def manage_batches():
    if request.method == 'POST':
        data = request.json
        prod = Product.query.filter_by(id=data['product_id'], store_id=current_user.store_id).first_or_404()
        
        quantity = float(data.get('quantity', 0))
        buy_price = float(data.get('buy_price', 0))
        landing_cost = float(data.get('landing_cost', 0))
        
        # Calculate Weighted Average Cost (WAC)
        # Total Value = (Current Stock * Current Buy Price) + (New Qty * New Buy Price) + Landing Cost
        current_val = prod.stock * prod.buy_price
        new_batch_val = (quantity * buy_price) + landing_cost
        total_qty = prod.stock + quantity
        
        if total_qty > 0:
            new_wac = (current_val + new_batch_val) / total_qty
            prod.buy_price = round(new_wac, 2)
        
        new_batch = Batch(
            product_id=prod.id,
            quantity=quantity,
            buy_price=buy_price,
            landing_cost=landing_cost,
            batch_number=data.get('batch_number')
        )
        db.session.add(new_batch)
        prod.stock += quantity
        db.session.commit()
        log_action(current_user.store_id, current_user.id, 'ADD_BATCH', 'Product', prod.id, 
                   f"Added stock: {quantity}. New WAC Buy Price: {prod.buy_price}. Landing Cost: {landing_cost}")
        return jsonify(new_batch.to_dict()), 201
        
    batches = Batch.query.join(Product).filter(Product.store_id == current_user.store_id).all()
    return jsonify([b.to_dict() for b in batches])

@inventory_bp.route('/api/products/export', methods=['GET'])
@login_required
@require_admin
def export_products():
    try:
        products = Product.query.filter_by(store_id=current_user.store_id).all()
        
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(['ID', 'Name', 'Buy Price', 'Sell Price', 'Stock', 'Unit', 'Low Stock Threshold'])
        
        for p in products:
            writer.writerow([p.id, p.name, p.buy_price, p.sell_price, p.stock, p.unit, p.low_stock_threshold])
        
        output.seek(0)
        return Response(
            output.getvalue(),
            mimetype="text/csv",
            headers={"Content-disposition": "attachment; filename=products_export.csv"}
        )
    except Exception as e:
        logger.error(f"Export error: {str(e)}")
        return jsonify({'error': 'Export failed'}), 500

@inventory_bp.route('/api/products/import', methods=['POST'])
@login_required
@require_admin
def import_products():
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400
    
    file = request.files['file']
    if not file.filename.endswith('.csv'):
        return jsonify({'error': 'Only CSV files allowed'}), 400
    
    try:
        stream = io.StringIO(file.stream.read().decode("UTF8"), newline=None)
        reader = csv.DictReader(stream)
        
        imported_count = 0
        updated_count = 0
        
        for row in reader:
            name = sanitize_input(row.get('Name', row.get('name')))
            if not name: continue
            
            buy_price = float(row.get('Buy Price', row.get('buy_price', 0)))
            sell_price = float(row.get('Sell Price', row.get('sell_price', 0)))
            stock = float(row.get('Stock', row.get('stock', 0)))
            unit = row.get('Unit', row.get('unit', 'pcs'))
            threshold = int(row.get('Low Stock Threshold', row.get('low_stock_threshold', 5)))
            
            product = Product.query.filter_by(store_id=current_user.store_id, name=name, is_deleted=False).first()
            if product:
                # Update existing (WAC if stock changes)
                if stock > 0:
                    current_val = product.stock * product.buy_price
                    new_val = stock * buy_price
                    total_qty = product.stock + stock
                    if total_qty > 0:
                        product.buy_price = round((current_val + new_val) / total_qty, 2)
                    product.stock += stock
                
                product.sell_price = sell_price
                product.unit = unit
                product.low_stock_threshold = threshold
                updated_count += 1
            else:
                # Create new
                new_product = Product(
                    store_id=current_user.store_id,
                    name=name,
                    buy_price=buy_price,
                    sell_price=sell_price,
                    stock=stock,
                    unit=unit,
                    low_stock_threshold=threshold
                )
                db.session.add(new_product)
                imported_count += 1
        
        db.session.commit()
        log_action(current_user.store_id, current_user.id, 'IMPORT_PRODUCTS', 'Product', None, 
                   f"Imported {imported_count} new and updated {updated_count} existing products.")
        return jsonify({'message': f'Success: {imported_count} new, {updated_count} updated'}), 201
    except Exception as e:
        db.session.rollback()
        logger.error(f"Import error: {str(e)}")
        return jsonify({'error': str(e)}), 400

@inventory_bp.route('/api/suppliers/export', methods=['GET'])
@login_required
@require_admin
def export_suppliers():
    try:
        suppliers = Supplier.query.filter_by(store_id=current_user.store_id).all()
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(['ID', 'Name', 'Contact Person', 'Phone', 'Email', 'Address'])
        for s in suppliers:
            writer.writerow([s.id, s.name, s.contact_person, s.phone, s.email, s.address])
        output.seek(0)
        return Response(
            output.getvalue(),
            mimetype="text/csv",
            headers={"Content-disposition": "attachment; filename=suppliers_export.csv"}
        )
    except Exception as e:
        logger.error(f"Supplier export error: {str(e)}")
        return jsonify({'error': 'Export failed'}), 500
