#!/usr/bin/env python3
"""
Database migration script to add indexes to existing BIASHARA database.
This script safely adds indexes without data loss.
"""

import sys
import os

# Add parent directory to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import app, db
from sqlalchemy import text

def add_indexes():
    """Add indexes to improve query performance"""
    
    print("🔍 Starting database index migration...")
    
    with app.app_context():
        try:
            # Create indexes if they don't exist
            indexes = [
                # Product indexes
                "CREATE INDEX IF NOT EXISTS ix_product_store_id ON product(store_id);",
                "CREATE INDEX IF NOT EXISTS ix_product_store_name ON product(store_id, name);",
                "CREATE INDEX IF NOT EXISTS ix_product_stock ON product(store_id, stock);",
                
                # Sale indexes
                "CREATE INDEX IF NOT EXISTS ix_sale_store_id ON sale(store_id);",
                "CREATE INDEX IF NOT EXISTS ix_sale_customer_id ON sale(customer_id);",
                "CREATE INDEX IF NOT EXISTS ix_sale_user_id ON sale(user_id);",
                "CREATE INDEX IF NOT EXISTS ix_sale_store_date ON sale(store_id, created_at);",
                "CREATE INDEX IF NOT EXISTS ix_sale_payment_type ON sale(store_id, payment_type);",
                
                # Expense indexes
                "CREATE INDEX IF NOT EXISTS ix_expense_store_id ON expense(store_id);",
                "CREATE INDEX IF NOT EXISTS ix_expense_user_id ON expense(user_id);",
                "CREATE INDEX IF NOT EXISTS ix_expense_store_date ON expense(store_id, date);",
                "CREATE INDEX IF NOT EXISTS ix_expense_category ON expense(store_id, category);",
                
                # Customer indexes
                "CREATE INDEX IF NOT EXISTS ix_customer_store_id ON customer(store_id);",
                "CREATE INDEX IF NOT EXISTS ix_customer_store_name ON customer(store_id, name);",
                
                # User indexes
                "CREATE INDEX IF NOT EXISTS ix_user_username ON user(username);",
                "CREATE INDEX IF NOT EXISTS ix_user_store_id ON user(store_id);",
                
                # Setting indexes
                "CREATE INDEX IF NOT EXISTS ix_setting_store_id ON setting(store_id);",
                "CREATE INDEX IF NOT EXISTS ix_setting_store_key ON setting(store_id, key);",
            ]
            
            for idx_sql in indexes:
                print(f"  Creating index: {idx_sql.split('ON')[1].strip().split('(')[0]}...", end=' ')
                try:
                    db.session.execute(text(idx_sql))
                    print("✓")
                except Exception as e:
                    print(f"✗ (might already exist or error: {e})")
            
            db.session.commit()
            print("\n✅ Database indexes migration completed successfully!")
            print("   Your queries should now be faster, especially with large datasets.")
            
        except Exception as e:
            print(f"\n❌ Error during migration: {e}")
            db.session.rollback()
            return 1
    
    return 0

if __name__ == '__main__':
    sys.exit(add_indexes())
