#!/bin/bash
# Database backup script for BIASHARA POS

# Configuration
BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

# Detect Database Type
if [[ "$DATABASE_URL" == postgresql* ]] || [[ "$DATABASE_URL" == postgres* ]]; then
    DB_TYPE="postgres"
    BACKUP_FILE="$BACKUP_DIR/biashara_pg_backup_$TIMESTAMP.sql"
else
    DB_TYPE="sqlite"
    DB_FILE="instance/biashara.db"
    BACKUP_FILE="$BACKUP_DIR/biashara_backup_$TIMESTAMP.db"
fi

# Create backup directory if it doesn't exist
mkdir -p "$BACKUP_DIR"

# Create backup
echo "📦 Creating backup ($DB_TYPE)..."

if [ "$DB_TYPE" == "postgres" ]; then
    # PostgreSQL backup using pg_dump
    # Note: pg_dump assumes PGPASSWORD or .pgpass is set if needed
    pg_dump "$DATABASE_URL" > "$BACKUP_FILE"
else
    # SQLite backup
    if [ ! -f "$DB_FILE" ]; then
        echo "❌ Error: SQLite database file not found: $DB_FILE"
        exit 1
    fi
    cp "$DB_FILE" "$BACKUP_FILE"
fi

if [ $? -eq 0 ]; then
    # Compress the backup
    gzip "$BACKUP_FILE"
    BACKUP_FILE="${BACKUP_FILE}.gz"
    
    # Get file size
    SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    
    echo "✅ Backup created successfully!"
    echo "   Location: $BACKUP_FILE"
    echo "   Size: $SIZE"
    
    # Clean up old backups (keep last 30 days)
    echo "🧹 Cleaning up old backups (keeping last 30 days)..."
    find "$BACKUP_DIR" -name "biashara_*backup_*.gz" -mtime +30 -delete
    
    echo "✅ Backup complete!"
else
    echo "❌ Backup failed!"
    exit 1
fi
