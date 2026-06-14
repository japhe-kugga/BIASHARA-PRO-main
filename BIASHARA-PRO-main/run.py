#!/usr/bin/env python3
"""
Production startup script for BIASHARA POS System
Use this script to run the application in production with proper configuration.
"""

import os
import sys
from app import app

if __name__ == '__main__':
    # Ensure we're not running in development mode when using this script
    if app.debug:
        print("WARNING: Running in debug mode. Use production configuration for deployment.")

    # Run the app
    app.run(
        host=app.config['HOST'],
        port=app.config['PORT'],
        debug=app.config['DEBUG']
    )