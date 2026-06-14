#!/bin/bash
# Production deployment script for BIASHARA POS System
# This script sets up the application for production use with gunicorn

set -e  # Exit on any error

echo "BIASHARA POS System - Production Deployment"
echo "=========================================="

# Check if we're running as root (not recommended for production)
if [ "$EUID" -eq 0 ]; then
    echo "Warning: Running as root. Consider using a non-root user for security."
fi

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check system dependencies
echo "Checking system dependencies..."

if ! command_exists python3; then
    echo "Error: Python 3 is required but not installed."
    exit 1
fi

# Check Python version
PYTHON_VERSION=$(python3 -c 'import sys; print(".".join(map(str, sys.version_info[:2])))')
REQUIRED_VERSION="3.8"

if [ "$(printf '%s\n' "$REQUIRED_VERSION" "$PYTHON_VERSION" | sort -V | head -n1)" != "$REQUIRED_VERSION" ]; then
    echo "Error: Python $REQUIRED_VERSION or higher is required. Found: $PYTHON_VERSION"
    exit 1
fi

# Create virtual environment
echo "Setting up virtual environment..."
python3 -m venv venv
source venv/bin/activate

# Upgrade pip and install dependencies
echo "Installing Python dependencies..."
pip install --upgrade pip
pip install -r requirements.txt

# Create necessary directories
echo "Creating application directories..."
mkdir -p instance logs uploads

# Copy environment template if .env doesn't exist
if [ ! -f ".env" ]; then
    echo "Creating .env file from template..."
    cp env.example .env
    echo "Please edit .env file with your production settings!"
fi

# Set production environment
export FLASK_ENV=production
export FLASK_DEBUG=False

# Test configuration
echo "Testing configuration..."
python3 -c "
from config import get_config
config = get_config()
print(f'✓ Database: {config.SQLALCHEMY_DATABASE_URI}')
print(f'✓ Host: {config.HOST}:{config.PORT}')
print(f'✓ Workers: {config.WORKERS}')
print('✓ Configuration loaded successfully')
"

echo ""
echo "Production deployment ready!"
echo ""
echo "To start the application:"
echo "  source venv/bin/activate"
echo "  gunicorn -c gunicorn.conf.py app:app"
echo ""
echo "To run as a service, create a systemd service file:"
echo "  sudo nano /etc/systemd/system/biashara.service"
echo ""
echo "Example service file content:"
echo "[Unit]"
echo "Description=BIASHARA POS System"
echo "After=network.target"
echo ""
echo "[Service]"
echo "User=your-user"
echo "WorkingDirectory=/path/to/biashara"
echo "ExecStart=/path/to/biashara/venv/bin/gunicorn -c gunicorn.conf.py app:app"
echo "Restart=always"
echo ""
echo "[Install]"
echo "WantedBy=multi-user.target"
echo ""
echo "Then run:"
echo "  sudo systemctl daemon-reload"
echo "  sudo systemctl enable biashara"
echo "  sudo systemctl start biashara"