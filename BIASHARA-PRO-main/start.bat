@echo off
REM Windows startup script for BIASHARA POS System
echo Starting BIASHARA POS System...

REM Check if Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo Error: Python is not installed or not in PATH
    echo Please install Python 3.8+ from https://python.org
    pause
    exit /b 1
)

REM Check if virtual environment exists
if not exist venv (
    echo Creating virtual environment...
    python -m venv venv
    if errorlevel 1 (
        echo Error: Failed to create virtual environment
        pause
        exit /b 1
    )
)

REM Activate virtual environment
echo Activating virtual environment...
call venv\Scripts\activate.bat
if errorlevel 1 (
    echo Error: Failed to activate virtual environment
    pause
    exit /b 1
)

REM Install/update dependencies
echo Installing dependencies...
pip install -r requirements.txt
if errorlevel 1 (
    echo Error: Failed to install dependencies
    pause
    exit /b 1
)

REM Create necessary directories
if not exist instance mkdir instance
if not exist logs mkdir logs
if not exist uploads mkdir uploads

REM Set environment variables
set FLASK_ENV=development
set FLASK_DEBUG=True

REM Start the application
echo Starting Flask application...
python run.py

REM Deactivate virtual environment on exit
deactivate