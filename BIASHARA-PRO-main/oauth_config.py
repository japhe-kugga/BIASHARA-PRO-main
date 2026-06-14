"""
Google OAuth Configuration for BIASHARA POS
-------------------------------------------
Setup Instructions:

1. Go to https://console.cloud.google.com/
2. Create new project "BIASHARA-POS"
3. Enable Google+ API
4. Create OAuth 2.0 credentials:
   - Application type: Web application
   - Authorized redirect URIs: http://localhost:5000/auth/google/callback
   - For production: https://yourdomain.com/auth/google/callback

5. Copy Client ID and Client Secret
6. Add to .env file:
   GOOGLE_CLIENT_ID=your_client_id_here
   GOOGLE_CLIENT_SECRET=your_client_secret_here

7. Install required package:
   pip install authlib

Notes:
- Users logging via Google will auto-create Store with their email as business name
- Email from Google is saved automatically
- Username generated from email (before @)
"""

# Add these imports to app.py:
# from authlib.integrations.flask_client import OAuth
# import os

# OAuth Configuration
# oauth = OAuth(app)
# google = oauth.register(
#     name='google',
#     client_id=os.getenv('GOOGLE_CLIENT_ID'),
#     client_secret=os.getenv('GOOGLE_CLIENT_SECRET'),
#     server_metadata_url='https://accounts.google.com/.well-known/openid-configuration',
#     client_kwargs={'scope': 'openid email profile'}
# )

# Routes to add:
