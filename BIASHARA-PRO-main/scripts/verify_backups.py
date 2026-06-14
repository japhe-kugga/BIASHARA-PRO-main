import os
import glob
import sys
from datetime import datetime, timedelta

def verify_backups(backup_dir='./backups', max_age_hours=24, min_size_bytes=500):
    """
    Verifies that backups exist, are recent, and have a non-trivial size.
    """
    print(f"🔍 Verifying backups in {backup_dir}...")
    
    if not os.path.exists(backup_dir):
        print(f"❌ Error: Backup directory {backup_dir} does not exist.")
        return False

    # Find all backup files
    backups = glob.glob(os.path.join(backup_dir, "biashara_*.gz"))
    if not backups:
        print("❌ Error: No backup files found.")
        return False

    # Find the most recent backup
    latest_backup = max(backups, key=os.path.getmtime)
    mtime = datetime.fromtimestamp(os.path.getmtime(latest_backup))
    size = os.path.getsize(latest_backup)
    
    now = datetime.now()
    age = now - mtime
    
    is_valid = True
    
    print(f"📄 Latest backup: {os.path.basename(latest_backup)}")
    print(f"⏰ Modified: {mtime} ({age} ago)")
    print(f"⚖️ Size: {size / 1024:.2f} KB")

    if age > timedelta(hours=max_age_hours):
        print(f"❌ Error: Backup is too old (> {max_age_hours} hours).")
        is_valid = False
    
    if size < min_size_bytes:
        print(f"❌ Error: Backup file is too small (< {min_size_bytes} bytes). Potential corruption.")
        is_valid = False

    if is_valid:
        print("✅ Backup verification passed!")
        return True
    else:
        print("❌ Backup verification failed!")
        return False

if __name__ == "__main__":
    b_dir = os.environ.get('BACKUP_DIR', './backups')
    if not verify_backups(backup_dir=b_dir):
        sys.exit(1)
