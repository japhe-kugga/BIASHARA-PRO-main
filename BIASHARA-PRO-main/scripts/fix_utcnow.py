import os
import re

def fix_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Only process if utcnow is in file
    if 'utcnow' not in content:
        return
        
    print(f"Fixing {filepath}")
    
    # Import timezone if not present
    if 'from datetime import datetime' in content and 'timezone' not in content:
        content = content.replace('from datetime import datetime', 'from datetime import datetime, timezone')
    elif 'from datetime import datetime, timedelta' in content and 'timezone' not in content:
        content = content.replace('from datetime import datetime, timedelta', 'from datetime import datetime, timedelta, timezone')

    # Fix usages
    if 'models.py' in filepath:
        # For default=datetime.utcnow -> default=lambda: datetime.now(timezone.utc)
        # onupdate=datetime.utcnow -> onupdate=lambda: datetime.now(timezone.utc)
        content = content.replace('datetime.utcnow', 'lambda: datetime.now(timezone.utc)')
    else:
        # In other files, just replace utcnow() with datetime.now(timezone.utc)
        # But wait, in blueprints, they define `def utcnow(): return datetime.utcnow()`
        # Let's just fix the function definition if it exists
        content = re.sub(r'def utcnow\(\):\s+return datetime\.utcnow\(\)', 'def utcnow():\n    return datetime.now(timezone.utc)', content)
        content = content.replace('datetime.utcnow()', 'datetime.now(timezone.utc)')

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

files_to_fix = [
    r'models.py',
    r'blueprints\reports.py',
    r'blueprints\sales.py'
]

for file in files_to_fix:
    if os.path.exists(file):
        fix_file(file)
    else:
        print(f"File not found: {file}")

print("Done.")
