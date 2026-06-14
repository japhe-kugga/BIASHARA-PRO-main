# BIASHARA POS System

Mfumo wa Point of Sale (POS) kwa biashara ndogo na za kati, iliyojengwa kwa Flask na SQLAlchemy.

## 🚀 Features

- **Inventory Management**: Ongeza, hariri, na ufuate bidhaa
- **Sales Processing**: Mauzo ya cash na credit
- **Customer Management**: Simamia wateja na deni
- **Expense Tracking**: Fuatilia matumizi
- **Reports & Analytics**: Ripoti za fedha na takwimu
- **User Management**: Wasimamizi na wafanyakazi
- **Cross-Platform**: Inafanya kazi kwenye Windows, Linux, na macOS
- **PWA Support**: Inafanya kazi kama app ya simu
- **Security**: Hatua za usalama kwa production

## 🛠️ Requirements

- Python 3.8+
- SQLite (included with Python)
- Modern web browser with PWA support (recommended for mobile)

## 📦 Installation

### Automatic Installation

**Windows:**
```bash
start.bat
```

**Linux/macOS:**
```bash
./start.sh
```

### Manual Installation

1. Clone or download the project
2. Create virtual environment:
   ```bash
   python3 -m venv venv
   source venv/bin/activate  # Linux/macOS
   # or
   venv\Scripts\activate     # Windows
   ```

3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

4. Setup environment:
   ```bash
   cp env.example .env
   # Edit .env with your settings
   ```

5. Run the application:
   ```bash
   python run.py
   ```

## 🔧 Production Deployment

### Using the Deployment Script

```bash
./deploy.sh
```

### Manual Production Setup

1. Install gunicorn:
   ```bash
   pip install gunicorn
   ```

2. Configure environment variables in `.env`:
   ```
   FLASK_ENV=production
   FLASK_DEBUG=False
   SECRET_KEY=your-very-secure-secret-key-here
   DATABASE_URL=sqlite:///instance/biashara.db
   ```

3. Start with gunicorn:
   ```bash
   gunicorn -c gunicorn.conf.py app:app
   ```

## 📱 Mobile & PWA Features

BIASHARA POS is fully optimized for mobile devices and includes Progressive Web App (PWA) features:

### Mobile Features
- **Responsive Design**: Works perfectly on phones and tablets
- **Touch-Optimized**: Large buttons and touch-friendly interface
- **Swipe Gestures**: Swipe to open menu, pull to refresh
- **Offline Support**: Continue working offline with data sync when back online
- **Install as App**: Add to home screen for native app experience

### PWA Capabilities
- **Offline Functionality**: Cache critical resources for offline use
- **Background Sync**: Automatically sync data when connection returns
- **Push Notifications**: Get notified of important updates (future feature)
- **Install Prompt**: Smart install prompts for mobile users
- **Service Worker**: Handles caching and offline functionality

### Mobile Installation

1. **On Mobile Browser**: Visit your BIASHARA POS URL
2. **Install Prompt**: Browser will show "Add to Home Screen" option
3. **Manual Install**: Look for "Share" → "Add to Home Screen"
4. **Launch**: App icon will appear on your home screen

### Mobile Usage Tips

- **Navigation**: Use bottom tabs on mobile for quick switching
- **Touch Feedback**: All buttons provide visual feedback
- **Offline Mode**: Yellow indicator shows when offline
- **Sync**: Green indicator confirms data sync
- **Calculator**: Built-in calculator for quick calculations

### Systemd Service (Linux)

Create `/etc/systemd/system/biashara.service`:

```ini
[Unit]
Description=BIASHARA POS System
After=network.target

[Service]
User=your-user
WorkingDirectory=/path/to/biashara
ExecStart=/path/to/biashara/venv/bin/gunicorn -c gunicorn.conf.py app:app
Restart=always

[Install]
WantedBy=multi-user.target
```

Then:
```bash
sudo systemctl daemon-reload
sudo systemctl enable biashara
sudo systemctl start biashara
```

## 🔒 Security Features

- Password hashing with werkzeug
- Rate limiting on API endpoints
- Input sanitization and validation
- Security headers (CSP, HSTS, X-Frame-Options)
- Admin role-based access control
- SQL injection prevention
- XSS protection

## 📊 API Endpoints

### Products
- `GET /api/products` - Get all products
- `POST /api/products` - Create product (admin only)
- `PUT /api/products/<id>` - Update product (admin only)
- `DELETE /api/products/<id>` - Delete product (admin only)

### Sales
- `POST /api/sales` - Create new sale

### Reports
- `GET /api/reports/profit_loss` - Profit/loss report
- `GET /api/reports/daily_summary` - Daily summary

### Health Check
- `GET /health` - Application health status

## 🔧 Configuration

Environment variables in `.env`:

```bash
# Flask
SECRET_KEY=your-secret-key
FLASK_ENV=production
FLASK_DEBUG=False

# Database
DATABASE_URL=sqlite:///instance/biashara.db

# Server
HOST=0.0.0.0
PORT=5000
WORKERS=4

# Security
SESSION_COOKIE_SECURE=True
```

## 📁 Project Structure

```
biashara/
├── app.py              # Main application
├── models.py           # Database models
├── config.py           # Configuration management
├── security.py         # Security utilities
├── requirements.txt    # Python dependencies
├── run.py             # Development startup script
├── start.bat          # Windows startup script
├── start.sh           # Linux/macOS startup script
├── deploy.sh          # Production deployment script
├── gunicorn.conf.py   # Gunicorn configuration
├── env.example        # Environment template
├── instance/          # Database directory
├── logs/              # Application logs
├── uploads/           # File uploads
├── static/            # Static files (CSS, JS, images)
├── templates/         # HTML templates
└── README.md          # This file
```

## 🐛 Troubleshooting

### Common Issues

1. **Port already in use**:
   ```bash
   lsof -i :5000  # Find process using port
   kill -9 <PID>  # Kill the process
   ```

2. **Permission denied**:
   ```bash
   chmod +x start.sh deploy.sh
   ```

3. **Database locked** (SQLite):
   - Close all application instances
   - Check file permissions on `instance/biashara.db`

4. **Import errors**:
   ```bash
   pip install -r requirements.txt
   ```

### Logs

Check logs in `logs/` directory:
- `app.log` - Application logs
- `access.log` - Access logs (production)
- `error.log` - Error logs (production)

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License.

## 📞 Support

For support, please check the logs and ensure all dependencies are installed correctly.

---

**Developed with ❤️ for Tanzanian businesses**