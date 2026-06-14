// Global Cart State
let cart = JSON.parse(localStorage.getItem('biashara_cart')) || [];
let allProducts = [];
let allCustomers = [];

// Mobile and PWA detection
const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
const isPWA = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
let isOnline = navigator.onLine;
let deferredPrompt = null;

// Save Cart to LocalStorage
function saveCart() {
    localStorage.setItem('biashara_cart', JSON.stringify(cart));
    updateCartUI();

    // Sync to server if online and PWA
    if (isOnline && isPWA) {
        syncCartToServer();
    }
}

// Helper to get CSRF Token
function getCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') : '';
}

// Sync cart to server for PWA offline functionality
function syncCartToServer() {
    // Implementation for syncing cart data when back online
    if ('serviceWorker' in navigator && 'sync' in window.ServiceWorkerRegistration.prototype) {
        navigator.serviceWorker.ready.then(registration => {
            registration.sync.register('sync-cart');
        });
    }
}

// ==========================================
// Mobile & PWA Enhancements
// ==========================================

// PWA Install Prompt
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;

    // Show install button if available
    const installBtn = document.getElementById('install-btn');
    if (installBtn && isMobile) {
        installBtn.style.display = 'block';
    }

    // Auto-show install prompt on mobile after some interactions
    if (isMobile && !isPWA) {
        setTimeout(() => {
            showInstallPrompt();
        }, 30000); // Show after 30 seconds of usage
    }
});

// Install PWA function
function installPWA() {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then((choiceResult) => {
            if (choiceResult.outcome === 'accepted') {
                console.log('[BIASHARA PWA] User accepted install prompt');
                showNotification(t('app_installed'), 'success');
            }
            deferredPrompt = null;

            // Hide install button
            const installBtn = document.getElementById('install-btn');
            if (installBtn) installBtn.style.display = 'none';
        });
    }
}

// Show install prompt notification
function showInstallPrompt() {
    if (!isPWA && deferredPrompt && isMobile) {
        const notification = document.createElement('div');
        notification.className = 'fixed bottom-20 left-4 right-4 bg-green-500 text-white p-4 rounded-lg shadow-lg z-50';
        notification.innerHTML = `
            <div class="flex items-center justify-between">
                <div class="flex-1">
                    <p class="font-bold">${t('install_app')}</p>
                    <p class="text-sm opacity-90">${t('install_prompt')}</p>
                </div>
                <div class="flex space-x-2 ml-4">
                    <button onclick="this.parentElement.parentElement.parentElement.remove()" class="text-white opacity-70 hover:opacity-100">✕</button>
                    <button onclick="installPWA();this.parentElement.parentElement.parentElement.remove()" class="bg-white text-green-500 px-4 py-2 rounded font-bold">Install</button>
                </div>
            </div>
        `;
        document.body.appendChild(notification);

        // Auto-hide after 10 seconds
        setTimeout(() => {
            if (notification.parentElement) {
                notification.remove();
            }
        }, 10000);
    }
}

// Online/Offline handling
function handleOnlineStatus() {
    const wasOffline = !isOnline;
    isOnline = navigator.onLine;

    const offlineIndicator = document.getElementById('offline-indicator');
    const onlineIndicator = document.getElementById('online-indicator');

    if (isOnline) {
        if (offlineIndicator) offlineIndicator.style.display = 'none';
        if (wasOffline && onlineIndicator) {
            onlineIndicator.style.display = 'block';
            onlineIndicator.textContent = `🟢 ${t('online_mode')}`;
            setTimeout(() => {
                onlineIndicator.style.display = 'none';
            }, 3000);
        }

        // Sync pending data when back online
        syncPendingData();
    } else {
        if (onlineIndicator) onlineIndicator.style.display = 'none';
        if (offlineIndicator) {
            offlineIndicator.style.display = 'block';
            offlineIndicator.textContent = `🔴 ${t('offline_mode')}`;
        }
    }
}

// Sync pending data when back online
function syncPendingData() {
    // Sync cart if needed
    const pendingCart = localStorage.getItem('biashara_pending_cart');
    if (pendingCart) {
        try {
            const pendingData = JSON.parse(pendingCart);
            // Process pending cart data
            console.log('[BIASHARA PWA] Syncing pending cart data');
            // Implementation would go here
        } catch (e) {
            console.error('Error syncing pending cart:', e);
        }
    }
}

// Mobile touch feedback
function addTouchFeedback() {
    if (!isMobile) return;

    // Add touch feedback to interactive elements
    document.addEventListener('touchstart', function (e) {
        const target = e.target.closest('button, .btn-touch, .product-btn');
        if (target && !target.disabled) {
            target.style.transform = 'scale(0.98)';
            target.style.transition = 'transform 0.1s';
        }
    });

    document.addEventListener('touchend', function (e) {
        const target = e.target.closest('button, .btn-touch, .product-btn');
        if (target) {
            setTimeout(() => {
                target.style.transform = 'scale(1)';
            }, 100);
        }
    });
}

// Hardware detection
function detectHardware() {
    const memory = navigator.deviceMemory || 'Unknown';
    const cores = navigator.hardwareConcurrency || 'Unknown';
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const type = connection ? connection.effectiveType : 'Unknown';

    console.log(`[Hardware] Memory: ${memory}GB, Cores: ${cores}, Connection: ${type}`);

    // Simple recommendation banner
    const banner = document.createElement('div');
    banner.className = 'fixed top-20 left-1/2 transform -translate-x-1/2 z-50 bg-blue-600 text-white px-4 py-2 rounded-full shadow-lg text-sm font-bold animate-bounce hidden';
    banner.id = 'hardware-recommendation';

    if (isMobile) {
        banner.innerText = '📱 Recommended: Optimize for Mobile POS';
    } else {
        banner.innerText = '🖥️ Recommended: Desktop Dashboard View';
    }
    document.body.appendChild(banner);

    // Show it for 5 seconds if not seen before
    if (!localStorage.getItem('hardware_seen')) {
        banner.classList.remove('hidden');
        setTimeout(() => {
            banner.classList.add('hidden');
            localStorage.setItem('hardware_seen', 'true');
        }, 5000);
    }
}

// Vibrate helper for mobile haptic feedback
function vibrate(pattern = 50) {
    if ('vibrate' in navigator && isMobile) {
        navigator.vibrate(pattern);
    }
}

// Show premium notification/toast
function showNotification(message, type = 'success') {
    const notification = document.createElement('div');

    // Support multiple types
    const colors = {
        success: 'bg-emerald-500',
        error: 'bg-rose-500',
        warning: 'bg-yellow-500',
        info: 'bg-blue-500'
    };
    const bgColor = colors[type] || colors.info;

    const icons = {
        success: '✓',
        error: '✕',
        warning: '⚠',
        info: 'ℹ'
    };
    const icon = icons[type] || icons.info;

    notification.className = `fixed bottom-8 right-8 ${bgColor} text-white px-6 py-4 rounded-2xl shadow-2xl z-[100] transform transition-all duration-500 translate-y-20 opacity-0 flex items-center gap-3`;
    notification.innerHTML = `
        <span class="w-6 h-6 bg-white/20 rounded-lg flex items-center justify-center font-bold text-xs">${icon}</span>
        <span class="font-bold text-sm">${message}</span>
    `;

    document.body.appendChild(notification);

    // Vibrate for mobile feedback
    if (type === 'success') vibrate([50, 50, 50]);
    if (type === 'error') vibrate([100, 100, 100]);

    // Animate in
    setTimeout(() => {
        notification.classList.remove('translate-y-20', 'opacity-0');
    }, 100);

    // Auto-hide
    setTimeout(() => {
        notification.classList.add('translate-y-20', 'opacity-0');
        setTimeout(() => notification.remove(), 500);
    }, 4000);
}

// Alias for compatibility
const showAlert = showNotification;

// ==========================================
// Language System
// ==========================================
let currentLanguage = localStorage.getItem('preferred_lang') || 'sw'; // Default to Swahili

function t(key) {
    if (!translations[currentLanguage] || !translations[currentLanguage][key]) {
        return key;
    }
    return translations[currentLanguage][key];
}

function updateLanguage(lang) {
    if (lang) {
        currentLanguage = lang;
        localStorage.setItem('preferred_lang', lang);
    }

    // Update DOM elements
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (translations[currentLanguage] && translations[currentLanguage][key]) {
            const translation = translations[currentLanguage][key];

            // Update text content
            if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                el.placeholder = translation;
            } else {
                el.innerText = translation;
            }

            // Update title/placeholder attributes if they exist
            if (el.hasAttribute('placeholder')) el.placeholder = translation;
            if (el.hasAttribute('title')) el.title = translation;
        }
    });

    // Update Toggle Button Text (Mobile & Desktop)
    const btn = document.getElementById('langToggleBtn');
    const desktopBtn = document.getElementById('langToggleBtnDesktop');
    const text = currentLanguage === 'sw' ? '🇺🇸 ENG' : '🇹🇿 SW';

    if (btn) btn.innerText = text;
    if (desktopBtn) desktopBtn.innerText = text;
}

function toggleLanguage() {
    const newLang = currentLanguage === 'sw' ? 'en' : 'sw';
    updateLanguage(newLang);
}

// ==========================================
// Theme System
// ==========================================
function loadTheme() {
    const theme = localStorage.getItem('biashara_theme') || 'light';
    if (theme === 'dark') {
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.classList.remove('dark');
    }
    updateThemeUI(theme);
}

function toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark');
    const theme = isDark ? 'dark' : 'light';
    localStorage.setItem('biashara_theme', theme);
    updateThemeUI(theme);
}

function updateThemeUI(theme) {
    const sidebarIcon = document.getElementById('theme-icon-sidebar');
    const mobileBtn = document.getElementById('themeToggleBtnMobile');
    const pill = document.getElementById('theme-switcher-pill');
    const knob = document.getElementById('theme-switcher-knob');

    const sunIcon = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 9H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"></path>';
    const moonIcon = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"></path>';

    if (sidebarIcon) sidebarIcon.innerHTML = theme === 'dark' ? sunIcon : moonIcon;

    if (pill && knob) {
        if (theme === 'dark') {
            pill.classList.add('bg-green-600');
            pill.classList.remove('bg-gray-700');
            knob.classList.add('translate-x-5');
            knob.classList.remove('translate-x-1');
        } else {
            pill.classList.remove('bg-green-600');
            pill.classList.add('bg-gray-700');
            knob.classList.remove('translate-x-5');
            knob.classList.add('translate-x-1');
        }
    }

    if (mobileBtn) {
        mobileBtn.innerHTML = `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">${theme === 'dark' ? sunIcon : moonIcon}</svg>`;
        mobileBtn.className = `p-2 rounded-lg ${theme === 'dark' ? 'bg-gray-800 text-yellow-400' : 'bg-gray-100 text-gray-600'}`;
    }

    const desktopBtn = document.getElementById('themeToggleBtnDesktop');
    if (desktopBtn) {
        desktopBtn.innerHTML = `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">${theme === 'dark' ? sunIcon : moonIcon}</svg>`;
        // Keep base classes, just toggle colors
        desktopBtn.classList.remove('text-yellow-500', 'dark:text-yellow-400', 'text-slate-400', 'dark:text-slate-600');
        if (theme === 'dark') {
            desktopBtn.classList.add('text-yellow-400');
        } else {
            desktopBtn.classList.add('text-slate-600');
        }
    }
}

// ==========================================
// 1. Dashboard Logic
// ==========================================
async function loadDashboardData() {
    if (!document.getElementById('daily-sales-total')) return; // Safety check

    try {
        const response = await fetch('/api/analytics');
        if (!response.ok) {
            console.error('API Error: ', response.status, response.statusText);
            const errorData = await response.json();
            console.error('API Error Details: ', errorData);
            return;
        }
        const data = await response.json();
        console.log('[Dashboard] Data from /api/analytics:', data);

        // Update Stats Cards
        if (data.daily_sales && data.daily_sales.length > 0) {
            // Find today's sales
            const today = new Date().toISOString().split('T')[0];
            const todayRecord = data.daily_sales.find(r => r.date === today);
            const todayTotal = todayRecord ? todayRecord.total : 0;
            const el = document.getElementById('daily-sales-total');
            if (el) el.innerText = formatCurrency(todayTotal);
        }

        if (data.top_selling && data.top_selling.length > 0) {
            const el = document.getElementById('top-product-name');
            if (el) {
                el.innerText = data.top_selling[0].name;
                el.title = data.top_selling[0].name;
            }
        }

        const lsEl = document.getElementById('low-stock-count');
        if (lsEl) lsEl.innerText = data.low_stock_count;

        // Render Charts
        if (data.daily_sales) renderSalesChart(data.daily_sales);
        if (data.top_selling) renderTopProductsChart(data.top_selling);

    } catch (error) {
        console.error('Error loading dashboard:', error);
        showNotification(t('network_error'), 'error');
    }
}

function renderSalesChart(salesData) {
    console.log('[Chart] Rendering Sales Chart with data:', salesData);

    // Check if Chart.js is loaded
    if (typeof Chart === 'undefined') {
        console.error('[Chart] Chart.js library not loaded! Retrying in 500ms...');
        setTimeout(() => renderSalesChart(salesData), 500);
        return;
    }

    const ctxEl = document.getElementById('salesChart');
    if (!ctxEl) {
        console.warn('[Chart] salesChart canvas element not found');
        return;
    }
    const ctx = ctxEl.getContext('2d');

    // Destroy existing chart if it exists to prevent re-rendering issues
    if (window.salesChartInstance) {
        window.salesChartInstance.destroy();
    }

    // Prepare data
    const labels = salesData.map(d => d.date);
    const amounts = salesData.map(d => d.total || 0);

    try {
        window.salesChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: t('sales_trend'),
                    data: amounts,
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    tension: 0.4,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: true }
                }
            }
        });
        console.log('[Chart] Sales chart rendered successfully');
    } catch (error) {
        console.error('[Chart] Error rendering sales chart:', error);
    }
}

function renderTopProductsChart(productsData) {
    console.log('[Chart] Rendering Top Products Chart with data:', productsData);

    // Check if Chart.js is loaded
    if (typeof Chart === 'undefined') {
        console.error('[Chart] Chart.js library not loaded! Retrying in 500ms...');
        setTimeout(() => renderTopProductsChart(productsData), 500);
        return;
    }

    const ctxEl = document.getElementById('topProductsChart');
    if (!ctxEl) {
        console.warn('[Chart] topProductsChart canvas element not found');
        return;
    }
    const ctx = ctxEl.getContext('2d');

    // Destroy existing chart if it exists
    if (window.topProductsChartInstance) {
        window.topProductsChartInstance.destroy();
    }

    const labels = productsData.map(p => p.name);
    const data = productsData.map(p => p.quantity || 0);

    try {
        window.topProductsChartInstance = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: t('units_sold'),
                    data: data,
                    backgroundColor: [
                        '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'
                    ]
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: true }
                }
            }
        });
        console.log('[Chart] Top products chart rendered successfully');
    } catch (error) {
        console.error('[Chart] Error rendering top products chart:', error);
    }
}


// ==========================================
// 2. Inventory Logic
// ==========================================
async function loadProducts() {
    const tbody = document.getElementById('product-list');
    if (!tbody) return;

    try {
        const response = await fetch('/api/products');
        const resData = await response.json();
        const products = resData.items || resData;
        tbody.innerHTML = '';

        products.forEach(p => {
            const row = `
                <tr class="transition-colors hover:bg-gray-50 dark:hover:bg-gray-700">
                    <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">${p.name}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">
                        ${p.stock} <span class="text-xs text-gray-400 capitalize">${p.unit}</span>
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">${formatCurrency(p.buy_price)}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-300">${formatCurrency(p.sell_price)}</td>
                    <td class="px-6 py-4 whitespace-nowrap">
                        ${p.stock <= p.low_stock_threshold
                    ? `<span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200">${t('low_stock_items')}</span>`
                    : `<span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">${t('stock')} OK</span>`}
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <button onclick="editProduct(${p.id})" class="text-indigo-600 hover:text-indigo-900 dark:text-indigo-400 dark:hover:text-indigo-300 mr-3">${t('edit')}</button>
                        <button onclick="deleteProduct(${p.id})" class="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300">${t('delete')}</button>
                    </td>
                </tr>
            `;
            tbody.innerHTML += row;
        });

    } catch (error) {
        console.error('Error loading products:', error);
    }
}

function openModal() {
    const form = document.getElementById('productForm');
    if (form) form.reset();
    document.getElementById('productId').value = '';
    const allowDecimal = document.getElementById('allowDecimal');
    if (allowDecimal) allowDecimal.checked = false;
    document.getElementById('modalTitle').innerText = 'Add New Product';
    document.getElementById('productModal').classList.remove('hidden');
}

function closeModal() {
    document.getElementById('productModal').classList.add('hidden');
}

async function saveProduct(event) {
    event.preventDefault();

    const id = document.getElementById('productId').value;
    const data = {
        name: document.getElementById('productName').value,
        buy_price: parseFloat(document.getElementById('buyPrice').value),
        sell_price: parseFloat(document.getElementById('sellPrice').value),
        stock: parseFloat(document.getElementById('stock').value),
        unit: document.getElementById('productUnit').value,
        allow_decimal: document.getElementById('allowDecimal').checked
    };

    const method = id ? 'PUT' : 'POST';
    const url = id ? `/api/products/${id}` : '/api/products';

    const res = await fetch(url, {
        method: method,
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCsrfToken()
        },
        body: JSON.stringify(data)
    });

    if (res.ok) {
        closeModal();
        if (typeof loadInventoryData === 'function') {
            loadInventoryData('products');
        } else if (typeof loadProducts === 'function') {
            loadProducts();
        }
    } else {
        const err = await res.json();
        if (err.error && err.error.includes('already exists')) {
            alert(t('product_exists'));
        } else {
            alert(t('save_failed') + ': ' + (err.error || ''));
        }
    }
}

async function deleteProduct(id) {
    if (confirm(t('delete_confirm'))) {
        await fetch(`/api/products/${id}`, {
            method: 'DELETE',
            headers: { 'X-CSRFToken': getCsrfToken() }
        });
        loadProducts();
    }
}

async function editProduct(id) {
    const response = await fetch('/api/products');
    const resData = await response.json();
    const products = resData.items || resData;
    const product = products.find(p => p.id === id);

    if (product) {
        document.getElementById('productId').value = product.id;
        document.getElementById('productName').value = product.name;
        document.getElementById('buyPrice').value = product.buy_price;
        document.getElementById('sellPrice').value = product.sell_price;
        document.getElementById('stock').value = product.stock;
        document.getElementById('productUnit').value = product.unit || 'pcs';
        document.getElementById('allowDecimal').checked = product.allow_decimal || false;

        document.getElementById('modalTitle').innerText = 'Edit Product';
        document.getElementById('productModal').classList.remove('hidden');
    }
}


// ==========================================
// 3. POS Logic
// ==========================================
async function initPOS() {
    const list = document.getElementById('pos-product-list');
    if (!list) return;

    // Load Cart from Storage
    updateCartUI();

    // Load Customers for Credit Sale dropdown
    loadPOSCustomers();

    try {
        const response = await fetch('/api/products');
        const resData = await response.json();
        allProducts = resData.items || resData;
        renderPOSProducts(allProducts);

        // Category Filtering Logic
        const categoryBtns = document.querySelectorAll('[onclick^="filterPOS"]');
        if (categoryBtns) {
            categoryBtns.forEach(btn => {
                btn.onclick = (e) => {
                    const category = e.target.innerText.split('(')[0].trim();
                    filterPOS(category);

                    // Update active state
                    categoryBtns.forEach(b => {
                        b.classList.remove('bg-emerald-500', 'text-white', 'shadow-md');
                        b.classList.add('bg-white', 'dark:bg-slate-800', 'text-slate-600', 'dark:text-slate-400');
                    });
                    e.target.classList.add('bg-emerald-500', 'text-white', 'shadow-md');
                    e.target.classList.remove('bg-white', 'dark:bg-slate-800', 'text-slate-600', 'dark:text-slate-400');
                };
            });
        }

        const search = document.getElementById('productSearch');
        if (search) {
            // Remove old listener to avoid duplicates if initPOS is called multiple times
            const newSearch = search.cloneNode(true);
            search.parentNode.replaceChild(newSearch, search);

            newSearch.addEventListener('input', (e) => {
                const term = e.target.value.toLowerCase().trim();
                const filtered = allProducts.filter(p => p.name.toLowerCase().includes(term));
                renderPOSProducts(filtered);
            });

            // Focus search for better UX
            newSearch.focus();
        }
    } catch (e) {
        console.error("Failed to load products for POS", e);
        list.innerHTML = '<p class="text-red-500 p-4">Error loading products. Please refresh.</p>';
    }
}

function filterPOS(category) {
    if (category === 'Zote' || category === 'All') {
        renderPOSProducts(allProducts);
        return;
    }
    const filtered = allProducts.filter(p => p.category === category);
    renderPOSProducts(filtered);
}

function toggleCreditSale() {
    const isCredit = document.getElementById('creditToggle').checked;
    const container = document.getElementById('customerSelectContainer');
    const cashBtn = document.getElementById('checkoutBtn');
    const creditBtn = document.getElementById('creditCheckoutBtn');
    const statusIcon = document.getElementById('credit-status-icon');

    if (isCredit) {
        container.classList.remove('hidden');
        cashBtn.classList.add('hidden');
        creditBtn.classList.remove('hidden');
        if (statusIcon) {
            statusIcon.classList.remove('bg-slate-200', 'dark:bg-slate-700');
            statusIcon.classList.add('bg-orange-500', 'text-white');
            statusIcon.innerHTML = `<svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"></path></svg>`;
        }
    } else {
        container.classList.add('hidden');
        cashBtn.classList.remove('hidden');
        creditBtn.classList.add('hidden');
        if (statusIcon) {
            statusIcon.classList.add('bg-slate-200', 'dark:bg-slate-700');
            statusIcon.classList.remove('bg-orange-500', 'text-white');
            statusIcon.innerHTML = `<svg class="w-4 h-4 text-slate-500 dark:text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"></path></svg>`;
        }
    }
}

async function loadPOSCustomers() {
    const select = document.getElementById('customerSelect');
    if (!select) return;

    try {
        const response = await fetch('/api/customers');
        const resData = await response.json();
        const customers = resData.items || resData;

        // Reset but keep first option
        select.innerHTML = '<option value="">-- Chagua Mteja --</option>';
        customers.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = `${c.name} (${c.phone || 'No Phone'})`;
            select.appendChild(opt);
        });
    } catch (e) {
        console.error("Failed to load customers for POS", e);
    }
}

function renderPOSProducts(products) {
    const container = document.getElementById('pos-product-list');
    if (!container) return;
    container.innerHTML = '';

    if (products.length === 0) {
        container.innerHTML = '<div class="col-span-full text-center text-gray-500 py-8">No products found matching your search.</div>';
        return;
    }

    products.forEach(p => {
        if (p.stock > 0) {
            // Check if in cart
            const cartItem = cart.find(c => c.product_id === p.id);
            const qtyBadge = cartItem && cartItem.quantity > 0
                ? `<div class="absolute top-2 right-2 bg-blue-600 text-white text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full shadow-md z-10 animate-bounce-short border-2 border-white dark:border-gray-800" id="badge-${p.id}">${cartItem.quantity}</div>`
                : `<div class="hidden absolute top-2 right-2 bg-blue-600 text-white text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full shadow-md z-10 border-2 border-white dark:border-gray-800" id="badge-${p.id}">0</div>`;

            const card = `
            <div onclick="addToCart(${p.id})" id="product-card-${p.id}" class="relative bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 shadow-sm cursor-pointer hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-xl hover:shadow-indigo-500/10 hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 group flex flex-col justify-between min-h-[140px]">
                ${qtyBadge}
                <div>
                    <p class="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest mb-1">${p.unit}</p>
                    <h3 class="text-sm font-semibold text-slate-700 dark:text-slate-200 line-clamp-2 leading-snug group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" title="${p.name}">${p.name}</h3>
                </div>
                
                <div class="mt-3">
                    <div class="inline-flex items-center px-2 py-1 bg-gradient-to-r from-indigo-500 to-blue-600 rounded-lg shadow-sm">
                        <span class="text-sm font-bold text-white">${formatCurrency(p.sell_price)}</span>
                    </div>
                    <div class="flex items-center mt-2">
                        <span class="text-[10px] font-semibold ${p.stock <= p.low_stock_threshold ? 'text-red-600 bg-red-100 dark:bg-red-900/40 dark:text-red-300' : 'text-blue-600 bg-blue-100 dark:bg-blue-900/30 dark:text-blue-300'} px-2 py-0.5 rounded-full">
                            Stock: ${p.stock}
                        </span>
                    </div>
                </div>
            </div>
        `;
            container.innerHTML += card;
        }
    });
}

let currentPOSQuantity = 1;

function setQuantity(q) {
    const val = parseFloat(q);
    if (isNaN(val) || val <= 0) {
        alert(t('invalid_quantity'));
        return;
    }
    currentPOSQuantity = val;

    // Visual feedback for indicator
    const indicator = document.getElementById('current-qty-indicator');
    if (indicator) indicator.textContent = `Mode: ${val}x`;

    // Visual feedback for quick buttons
    document.querySelectorAll('[onclick^="setQuantity"]').forEach(btn => {
        // Handle both fractional cases and simple numbers
        const btnValStr = btn.innerText.replace('x', '').replace('¼', '0.25').replace('½', '0.5');
        const btnVal = parseFloat(btnValStr);

        if (btnVal === val) {
            btn.classList.add('bg-emerald-500', 'text-white', 'shadow-md');
            btn.classList.remove('bg-white', 'dark:bg-slate-800', 'text-slate-600', 'dark:text-slate-300', 'bg-blue-100', 'dark:bg-blue-900/30', 'text-blue-600', 'bg-gray-100', 'dark:bg-gray-700');
        } else {
            btn.classList.remove('bg-emerald-500', 'text-white', 'shadow-md');
            btn.classList.add('bg-white', 'dark:bg-slate-800', 'text-slate-600', 'dark:text-slate-300');
        }
    });

    const input = document.getElementById('customQty');
    if (input) input.value = q;
}

function addToCart(productId) {
    const product = allProducts.find(p => p.id === productId);
    const existing = cart.find(item => item.product_id === productId);

    // Rule: Check if product specifically allows decimals
    const isFractional = currentPOSQuantity % 1 !== 0;

    if (isFractional && !product.allow_decimal) {
        alert(t('unit_error'));
        return;
    }

    if (existing) {
        if ((existing.quantity + currentPOSQuantity) <= product.stock) {
            existing.quantity += currentPOSQuantity;
        } else {
            alert(t('stock_low'));
        }
    } else {
        if (currentPOSQuantity <= product.stock) {
            cart.push({
                product_id: productId,
                name: product.name,
                price: product.sell_price,
                quantity: currentPOSQuantity,
                unit: product.unit || 'pcs',
                max_stock: product.stock
            });
        } else {
            alert(t('stock_low'));
        }
    }

    // Reset quantity to 1 after adding to cart for convenience
    currentPOSQuantity = 1;
    const input = document.getElementById('customQty');
    if (input) input.value = '';

    saveCart();

    // Update badge visually
    updateProductBadge(productId);
}

function updateProductBadge(productId) {
    const badge = document.getElementById(`badge-${productId}`);
    if (!badge) return;

    const item = cart.find(c => c.product_id === productId);
    if (item && item.quantity > 0) {
        badge.innerText = item.quantity;
        badge.classList.remove('hidden');
        badge.classList.remove('animate-bounce-short');
        void badge.offsetWidth; // trigger reflow
        badge.classList.add('animate-bounce-short');
    } else {
        badge.classList.add('hidden');
    }
}

function removeFromCart(productId) {
    cart = cart.filter(item => item.product_id !== productId);
    saveCart();
    // Update badge if the product is visible in the list
    updateProductBadge(productId);
}

function updateCartUI() {
    const container = document.getElementById('cart-items');
    const totalEl = document.getElementById('cart-total');
    const countEl = document.getElementById('cart-item-count');
    const mobileCountEl = document.getElementById('mobile-cart-count');
    const checkoutBtn = document.getElementById('checkoutBtn');
    const creditCheckoutBtn = document.getElementById('creditCheckoutBtn');
    const discountEl = document.getElementById('cartDiscount');

    if (!container) return;

    if (cart.length === 0) {
        container.innerHTML = `
            <div class="flex flex-col items-center justify-center h-full text-slate-400 space-y-3 opacity-60">
                <svg class="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"></path></svg>
                <p class="font-medium text-sm" data-i18n="cart_empty">${t('cart_empty')}</p>
            </div>
        `;
        if (totalEl) totalEl.innerText = formatCurrency(0);
        if (countEl) countEl.innerText = '0 ITEMS';
        if (mobileCountEl) mobileCountEl.classList.add('hidden');
        if (checkoutBtn) checkoutBtn.disabled = true;
        if (creditCheckoutBtn) creditCheckoutBtn.disabled = true;
        return;
    }

    let subtotal = 0;
    container.innerHTML = '';

    cart.forEach(item => {
        subtotal += item.price * item.quantity;
        container.innerHTML += `
            <div class="cart-item group flex justify-between items-center p-3 bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800/50 mb-2 hover:border-emerald-500/30 transition-all shadow-sm">
                <div class="flex-1">
                    <h4 class="font-bold text-slate-800 dark:text-white text-sm leading-tight">${item.name}</h4>
                    <div class="flex items-center gap-2 mt-1">
                        <span class="text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-slate-100 dark:bg-slate-900 px-1.5 py-0.5 rounded">${item.quantity} ${item.unit}</span>
                        <span class="text-[10px] font-medium text-slate-400">@ ${formatCurrency(item.price)}</span>
                    </div>
                </div>
                <div class="flex items-center gap-3">
                    <span class="font-black text-emerald-600 dark:text-emerald-400 text-sm">${formatCurrency(item.price * item.quantity)}</span>
                    <button onclick="removeFromCart(${item.product_id})" class="p-2 text-rose-500 bg-rose-50 dark:bg-rose-900/20 rounded-xl hover:bg-rose-500 hover:text-white transition-all active:scale-90">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-4v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    </button>
                </div>
            </div>
        `;
    });

    const subtotalEl = document.getElementById('cart-subtotal');
    const discountValEl = document.getElementById('cart-discount-val');
    const discountAmount = discountEl ? parseFloat(discountEl.value) || 0 : 0;
    const finalTotal = Math.max(0, subtotal - discountAmount);

    if (subtotalEl) subtotalEl.innerText = formatCurrency(subtotal);
    if (discountValEl) discountValEl.innerText = `- ${formatCurrency(discountAmount)}`;
    if (totalEl) totalEl.innerText = formatCurrency(finalTotal);
    if (countEl) countEl.innerText = `${cart.length} ITEMS`;
    if (mobileCountEl) {
        mobileCountEl.innerText = cart.length;
        mobileCountEl.classList.remove('hidden');
        void mobileCountEl.offsetWidth;
        mobileCountEl.classList.add('scale-in');
    }
    if (checkoutBtn) checkoutBtn.disabled = false;
    if (creditCheckoutBtn) creditCheckoutBtn.disabled = false;
}

async function checkout() {
    if (cart.length === 0) return;

    const receiptItems = [...cart];
    const receiptTotal = cart.reduce((sum, i) => sum + (i.price * i.quantity), 0);

    // Get payment type and customer
    const isCredit = document.getElementById('creditToggle')?.checked || false;
    const paymentType = isCredit ? 'credit' : 'cash';
    const customerId = isCredit ? document.getElementById('customerSelect')?.value : null;
    const discount = parseFloat(document.getElementById('cartDiscount')?.value) || 0;

    if (isCredit && !customerId) {
        alert(t('select_customer'));
        return;
    }

    // Fetch settings directly from API to ensure we have the latest values
    let receiptSettings = {
        store_name: 'BIASHARA PRO',
        store_phone: '0700 000 000',
        store_location: 'Tanzania'
    };

    try {
        const settingsResponse = await fetch('/api/settings');
        if (settingsResponse.ok) {
            const freshSettings = await settingsResponse.json();
            receiptSettings = {
                store_name: freshSettings.store_name || receiptSettings.store_name,
                store_phone: freshSettings.store_phone || receiptSettings.store_phone,
                store_location: freshSettings.store_location || receiptSettings.store_location
            };
        }
    } catch (e) {
        console.error("Failed to fetch settings for receipt", e);
    }

    // Calculate totals
    const total = receiptTotal;
    const profit = cart.reduce((sum, item) => {
        const prod = allProducts.find(p => p.id === item.product_id);
        if (prod) {
            return sum + ((item.price - prod.buy_price) * item.quantity);
        }
        return sum;
    }, 0);

    // ==================== OFFLINE-FIRST LOGIC ====================
    // Check if we're online
    const isOnline = navigator.onLine && window.syncService?.isOnline();

    try {
        if (!isOnline) {
            // OFFLINE MODE - Save to IndexedDB
            console.log('📡 Offline mode - saving sale to IndexedDB');

            const offlineSaleData = {
                items: cart.map(item => ({
                    product_id: item.product_id,
                    quantity: item.quantity,
                    price: item.price
                })),
                total_amount: total,
                profit: profit,
                payment_type: paymentType,
                customer_id: customerId,
                discount: discount,
                timestamp: new Date().toISOString()
            };

            // Save to IndexedDB
            const tempId = await biasharaDB.savePendingSale(offlineSaleData);

            // Update product stock offline
            for (const item of cart) {
                const product = allProducts.find(p => p.id === item.product_id);
                if (product) {
                    const newStock = product.stock - item.quantity;
                    await biasharaDB.updateProductStock(item.product_id, newStock);
                    product.stock = newStock; // Update in memory
                }
            }

            // Generate receipt
            generateReceiptWithSettings(receiptItems, receiptTotal, `OFFLINE-${tempId}`, receiptSettings, discount);

            // Show offline notification
            showNotification('💾 Sale saved offline. Will sync when online!', 'warning');
            vibrate([200, 100, 200]); // Different vibration for offline

            // Clear cart
            cart = [];
            saveCart();

            // Reset credit toggle if it was on
            if (isCredit) {
                const toggle = document.getElementById('creditToggle');
                if (toggle) {
                    toggle.checked = false;
                    toggleCreditSale();
                }
            }

            // Refresh POS to show updated stock
            initPOS();

        } else {
            // ONLINE MODE - Direct server sync
            const response = await fetch('/api/sales', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': getCsrfToken()
                },
                body: JSON.stringify({
                    items: cart,
                    payment_type: paymentType,
                    customer_id: customerId,
                    discount: discount
                })
            });

            const result = await response.json();

            if (response.ok) {
                // Generate receipt with fresh settings
                generateReceiptWithSettings(receiptItems, receiptTotal, result.id, receiptSettings, discount);

                showNotification(t('sale_complete'), 'success');
                vibrate([50, 50, 50]);

                cart = [];
                saveCart();

                // Reset credit toggle if it was on
                if (isCredit) {
                    const toggle = document.getElementById('creditToggle');
                    if (toggle) {
                        toggle.checked = false;
                        toggleCreditSale();
                    }
                }

                // Refresh products to show updated stock
                initPOS();
            } else {
                throw new Error(result.error || 'Sale failed');
            }
        }
    } catch (e) {
        console.error('Sale error:', e);

        // If online POST failed, fall back to offline mode
        if (isOnline) {
            const confirmOffline = confirm(
                'Network error! Save sale offline?\n\nSale will sync automatically when connection is restored.'
            );

            if (confirmOffline) {
                // Retry as offline
                const offlineSaleData = {
                    items: cart.map(item => ({
                        product_id: item.product_id,
                        quantity: item.quantity,
                        price: item.price
                    })),
                    total_amount: total,
                    profit: profit,
                    payment_type: paymentType,
                    customer_id: customerId,
                    discount: discount,
                    timestamp: new Date().toISOString()
                };

                const tempId = await biasharaDB.savePendingSale(offlineSaleData);

                // Update stock offline
                for (const item of cart) {
                    const product = allProducts.find(p => p.id === item.product_id);
                    if (product) {
                        const newStock = product.stock - item.quantity;
                        await biasharaDB.updateProductStock(item.product_id, newStock);
                        product.stock = newStock;
                    }
                }

                generateReceiptWithSettings(receiptItems, receiptTotal, `OFFLINE-${tempId}`, receiptSettings, discount);
                showNotification('💾 Sale saved offline!', 'warning');

                cart = [];
                saveCart();
                initPOS();
            } else {
                alert(t('transaction_failed'));
            }
        } else {
            alert('Failed to save sale offline: ' + e.message);
        }
    }
}


// ==========================================
// 4. POS Actions & Calculator
// ==========================================
let calcExpression = '';

function checkoutWithAmount(amount) {
    if (cart.length === 0) return;

    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const discount = parseFloat(document.getElementById('cartDiscount')?.value) || 0;
    const finalTotal = subtotal - discount;

    if (amount < finalTotal) {
        alert(t('insufficient_amount') || 'Kiasi hakitoshki kulipia!');
        return;
    }

    const change = amount - finalTotal;
    if (change > 0) {
        if (confirm(`Total: ${formatCurrency(finalTotal)}\nReceived: ${formatCurrency(amount)}\n\nCHANGE: ${formatCurrency(change)}\n\nKamilisha mauzo?`)) {
            checkout();
        }
    } else {
        checkout();
    }
}

function calcInput(value) {
    const display = document.getElementById('calcDisplay');
    calcExpression += value;
    if (display) display.value = calcExpression;
}

function calcClear() {
    calcExpression = '';
    const display = document.getElementById('calcDisplay');
    if (display) display.value = '';
}

function calcResult() {
    const display = document.getElementById('calcDisplay');
    try {
        const result = eval(calcExpression);
        if (display) display.value = result;
        calcExpression = result.toString();
    } catch (e) {
        if (display) display.value = 'Error';
        calcExpression = '';
    }
}


// Utility
// Utility
function formatCurrency(amount) {
    const currency = localStorage.getItem('biashara_currency') || 'TZS';
    let locale = 'en-TZ';

    // Map currency to appropriate locale for better formatting
    switch (currency) {
        case 'USD': locale = 'en-US'; break;
        case 'KES': locale = 'en-KE'; break;
        case 'UGX': locale = 'en-UG'; break;
        case 'EUR': locale = 'en-EU'; break;
        default: locale = 'en-TZ';
    }

    return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: currency,
        minimumFractionDigits: currency === 'USD' || currency === 'EUR' ? 2 : 0,
        maximumFractionDigits: currency === 'USD' || currency === 'EUR' ? 2 : 0
    }).format(amount);
}

// Router - Auto Init
document.addEventListener('DOMContentLoaded', () => {
    // Theme and Language Initialization
    loadTheme();
    updateLanguage();

    // Hardware detection
    detectHardware();

    // Mobile & PWA Enhancements
    addTouchFeedback();

    // Online/Offline listeners
    window.addEventListener('online', handleOnlineStatus);
    window.addEventListener('offline', handleOnlineStatus);
    handleOnlineStatus();

    // PWA update handling
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('message', (event) => {
            if (event.data && event.data.type === 'UPDATE_AVAILABLE') {
                showUpdateNotification();
            }
        });
    }

    // Show install prompt for mobile users
    if (isMobile && !isPWA) {
        // Delay to avoid showing immediately on page load
        setTimeout(() => {
            showInstallPrompt();
        }, 10000);
    }

    // Init Language
    updateLanguage();

    // Dashboard
    if (document.getElementById('daily-sales-total')) loadDashboardData();
    // Inventory
    if (document.getElementById('product-list')) loadProducts();
    // POS
    if (document.getElementById('pos-product-list')) {
        initPOS();
        loadSettings(); // Fetch store name for receipt
    }
    // Exercises
    if (document.getElementById('expense-list')) loadExpenses();
    // Customers
    if (document.getElementById('customer-list')) loadCustomers();
    // Settings
    if (document.getElementById('storeName')) loadSettings();

    // Theme Init
    initTheme();
});

// ==========================================
// 8. Settings Logic & Theme
// ==========================================
let storeSettings = {
    store_name: 'BIASHARA PRO',
    store_phone: '0700 000 000',
    store_location: 'Tanzania'
};

function initTheme() {
    const theme = localStorage.getItem('biashara_theme');
    if (theme === 'dark') {
        document.documentElement.classList.add('dark');
        const toggle = document.getElementById('themeToggle');
        if (toggle) toggle.checked = true;
    } else {
        document.documentElement.classList.remove('dark');
    }
}

function toggleTheme() {
    const html = document.documentElement;
    if (html.classList.contains('dark')) {
        html.classList.remove('dark');
        localStorage.setItem('biashara_theme', 'light');
    } else {
        html.classList.add('dark');
        localStorage.setItem('biashara_theme', 'dark');
    }
}

async function loadSettings() {
    try {
        const response = await fetch('/api/settings');
        const settings = await response.json();

        // Helper to safely set value
        const setVal = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.value = val || '';
        };

        // Helper for checkboxes
        const setCheck = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.checked = val === 'true' || val === true;
        };

        setVal('storeName', settings.store_name);
        setVal('storePhone', settings.store_phone || settings.phone_number);
        setVal('storeLocation', settings.store_location || settings.location_address);
        setVal('currency', settings.currency || 'TZS');

        setCheck('enableLowStockAlerts', settings.enable_low_stock_alerts);
        setCheck('enableTax', settings.enable_tax);
        setVal('adminWhatsApp', settings.admin_whatsapp);

        // Receipt Customization
        setVal('receipt_header', settings.receipt_header);
        setVal('receipt_footer', settings.receipt_footer);
        setVal('tax_rate', settings.tax_rate);
        setCheck('include_tax', settings.include_tax);

        // Sync to localStorage for global utility functions (like formatCurrency)
        if (settings.currency) localStorage.setItem('biashara_currency', settings.currency);
        if (settings.store_name) localStorage.setItem('biashara_store_name', settings.store_name);

        // Update preview if on settings page
        if (typeof updateReceiptPreview === 'function') updateReceiptPreview();

    } catch (error) {
        console.error('Error loading settings:', error);
    }
}

async function saveSettings(event) {
    event.preventDefault();
    const data = {
        store_name: document.getElementById('storeName').value,
        store_phone: document.getElementById('storePhone').value,
        store_location: document.getElementById('storeLocation').value,
        currency: document.getElementById('currency').value,
        enable_low_stock_alerts: document.getElementById('enableLowStockAlerts').checked,
        enable_tax: document.getElementById('enableTax').checked,
        admin_whatsapp: document.getElementById('adminWhatsApp').value,
        receipt_header: document.getElementById('receipt_header')?.value || '',
        receipt_footer: document.getElementById('receipt_footer')?.value || '',
        tax_rate: document.getElementById('tax_rate')?.value || 0,
        include_tax: document.getElementById('include_tax')?.checked || false
    };

    try {
        const res = await fetch('/api/settings', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': getCsrfToken()
            },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            showNotification(t('saved_success') || 'Settings Saved!', 'success');
            // Update localStorage immediately for local performance
            localStorage.setItem('biashara_currency', data.currency);
            localStorage.setItem('biashara_store_name', data.store_name);
            loadSettings();
        } else {
            showNotification(t('save_failed') || 'Failed to save', 'error');
        }
    } catch (e) {
        console.error(e);
        showNotification(t('save_failed') || 'System error', 'error');
    }
}

function generateReceiptWithSettings(items, total, saleId, settings, discount = 0) {
    const win = window.open('', '', 'width=400,height=600');
    const finalTotalBeforeTax = total - discount;
    const taxRate = parseFloat(settings.tax_rate || 0);
    const includeTax = settings.include_tax === 'true' || settings.include_tax === true;
    
    let taxAmount = 0;
    if (includeTax && taxRate > 0) {
        taxAmount = finalTotalBeforeTax * (taxRate / 100);
    }
    const grandTotal = finalTotalBeforeTax + taxAmount;

    let itemsRows = items.map(i => `
        <tr style="border-bottom: 1px dotted #ddd;">
            <td style="padding: 5px 0;">${i.name}<br><small>${i.quantity} x ${formatCurrency(i.price)}</small></td>
            <td style="text-align: right; padding: 5px 0;">${formatCurrency(i.price * i.quantity)}</td>
        </tr>
    `).join('');

    const safeName = (settings.store_name || 'BIASHARA').replace(/[^a-zA-Z0-9]/g, '-');
    const filename = `Receipt-${saleId}_${safeName}`;

    win.document.write(`
        <!DOCTYPE html>
        <html>
            <head>
                <title>${filename}</title>
                <style>
                    body { font-family: 'Inter', system-ui, -apple-system, sans-serif; font-size: 13px; max-width: 350px; margin: 0 auto; padding: 20px; color: #333; }
                    .header { text-align: center; margin-bottom: 15px; border-bottom: 2px solid #000; padding-bottom: 15px; }
                    .header h2 { margin: 0; font-size: 18px; text-transform: uppercase; font-weight: 900; }
                    .header p { margin: 3px 0; color: #444; font-size: 11px; font-weight: 600; }
                    .custom-header { font-size: 10px; font-weight: 800; text-transform: uppercase; margin-bottom: 10px; opacity: 0.8; }
                    .receipt-info { margin-bottom: 15px; font-size: 11px; border-bottom: 1px solid #eee; padding-bottom: 10px; }
                    .items-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
                    .items-table th { text-align: left; border-bottom: 1px solid #000; padding-bottom: 5px; font-size: 11px; text-transform: uppercase; }
                    .total-box { font-weight: bold; font-size: 15px; border-top: 2px solid #000; margin-top: 10px; padding-top: 10px; }
                    .total-row { display: flex; justify-content: space-between; margin-bottom: 4px; }
                    .footer { text-align: center; margin-top: 30px; font-size: 10px; border-top: 1px dashed #ccc; padding-top: 15px; color: #111; font-weight: 600; }
                    .custom-footer { margin-bottom: 10px; font-weight: 800; }
                    @media print { body { padding: 0; } }
                </style>
            </head>
            <body>
                <div class="header">
                    ${settings.receipt_header ? `<div class="custom-header">${settings.receipt_header}</div>` : ''}
                    <h2>${settings.store_name || 'STORE NAME'}</h2>
                    <p>${settings.store_location || settings.location_address || ''}</p>
                    <p>TEL: ${settings.store_phone || settings.phone_number || ''}</p>
                </div>
                
                <div class="receipt-info">
                    <div style="display:flex; justify-content:space-between">
                        <span>Receipt: <b>#${saleId}</b></span>
                        <span>Date: ${new Date().toLocaleDateString()}</span>
                    </div>
                </div>

                <table class="items-table">
                    <thead>
                        <tr>
                            <th>Item</th>
                            <th style="text-align: right;">Amount</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsRows}
                    </tbody>
                </table>

                <div class="total-box">
                    <div class="total-row" style="font-size: 12px; font-weight: normal; color: #666;">
                        <span>Subtotal</span>
                        <span>${formatCurrency(total)}</span>
                    </div>
                    ${discount > 0 ? `
                    <div class="total-row" style="font-size: 12px; font-weight: normal; color: #ef4444;">
                        <span>Discount</span>
                        <span>- ${formatCurrency(discount)}</span>
                    </div>` : ''}
                    
                    ${taxAmount > 0 ? `
                    <div class="total-row" style="font-size: 12px; font-weight: normal; color: #666;">
                        <span>Kodi / Tax (${taxRate}%)</span>
                        <span>+ ${formatCurrency(taxAmount)}</span>
                    </div>` : ''}

                    <div class="total-row" style="margin-top: 5px; border-top: 1px solid #eee; padding-top: 5px; font-size: 16px;">
                        <span>GRAND TOTAL</span>
                        <span>${formatCurrency(grandTotal)}</span>
                    </div>
                </div>

                <div class="footer">
                    ${settings.receipt_footer ? `<div class="custom-footer">${settings.receipt_footer}</div>` : ''}
                    <p>THANK YOU / ASANTE SANA</p>
                    <p>Powered by BIASHARA POS</p>
                    <p>${new Date().toLocaleString()}</p>
                </div>
                <script>
                    window.onload = function() { 
                        window.print(); 
                        setTimeout(() => window.close(), 500);
                    }
                </script>
            </body>
        </html>
    `);
    win.document.close();
}

// ==========================================
// 5. Expenses Logic
// ==========================================
async function loadExpenses() {
    const tbody = document.getElementById('expense-list');
    if (!tbody) return;

    const response = await fetch('/api/expenses');
    const resData = await response.json();
    const expenses = resData.items || resData;
    tbody.innerHTML = '';

    let todayTotal = 0;
    let monthTotal = 0;
    const categoryTotals = {};
    const today = new Date().toISOString().split('T')[0];
    const currentMonth = today.substring(0, 7);

    expenses.forEach(e => {
        const expenseDate = e.date.split('T')[0];
        const amount = parseFloat(e.amount) || 0;

        if (expenseDate === today) todayTotal += amount;
        if (expenseDate.startsWith(currentMonth)) monthTotal += amount;

        categoryTotals[e.category] = (categoryTotals[e.category] || 0) + amount;

        const row = `
            <tr class="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors group">
                <td class="px-6 py-4 whitespace-nowrap text-xs font-medium text-slate-500 dark:text-slate-400">
                    <div class="flex flex-col">
                        <span>${new Date(e.date).toLocaleDateString()}</span>
                        <span class="text-[10px] opacity-50">${new Date(e.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                </td>
                <td class="px-6 py-4 whitespace-nowrap">
                    <div class="font-bold text-slate-800 dark:text-white">${e.description}</div>
                </td>
                <td class="px-6 py-4 whitespace-nowrap">
                    <span class="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                        ${e.category}
                    </span>
                </td>
                <td class="px-6 py-4 whitespace-nowrap">
                    <span class="font-black text-rose-600 dark:text-rose-400">${formatCurrency(e.amount)}</span>
                </td>
                <td class="px-6 py-4 whitespace-nowrap text-right">
                    <button onclick="deleteExpense(${e.id})" class="p-2 text-rose-500 hover:bg-rose-500 hover:text-white rounded-xl transition-all active:scale-95 opacity-0 group-hover:opacity-100">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-4v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                    </button>
                </td>
            </tr>
        `;
        tbody.innerHTML += row;
    });

    // Update summary cards
    const todayEl = document.getElementById('today-expenses-total');
    const monthEl = document.getElementById('month-expenses-total');
    const topCatEl = document.getElementById('top-expense-cat');

    if (todayEl) todayEl.innerText = formatCurrency(todayTotal);
    if (monthEl) monthEl.innerText = formatCurrency(monthTotal);

    if (topCatEl) {
        let topCat = '---';
        let maxVal = 0;
        for (const [cat, val] of Object.entries(categoryTotals)) {
            if (val > maxVal) {
                maxVal = val;
                topCat = cat;
            }
        }
        topCatEl.innerText = topCat;
    }

    if (expenses.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="px-6 py-12 text-center text-slate-400 font-medium">Hakuna matumizi yaliyorekodiwa bado.</td></tr>`;
    }
}

function openExpenseModal() {
    document.getElementById('expenseModal').classList.remove('hidden');
}

function closeExpenseModal() {
    document.getElementById('expenseModal').classList.add('hidden');
}

async function saveExpense(event) {
    event.preventDefault();
    const data = {
        description: document.getElementById('expDesc').value,
        amount: document.getElementById('expAmount').value,
        category: document.getElementById('expCategory').value
    };

    await fetch('/api/expenses', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCsrfToken()
        },
        body: JSON.stringify(data)
    });

    closeExpenseModal();
    loadExpenses();
    event.target.reset();
}

async function deleteExpense(id) {
    if (confirm(t('delete_confirm'))) {
        await fetch(`/api/expenses/${id}`, {
            method: 'DELETE',
            headers: { 'X-CSRFToken': getCsrfToken() }
        });
        loadExpenses();
    }
}


// ==========================================
// 6. Customers & Debts Logic
// ==========================================
// ------------------------------------------
// Helper: Render Customers
// ------------------------------------------
function renderCustomers(customers) {
    const container = document.getElementById('customer-list');
    if (!container) return;
    container.innerHTML = '';

    if (customers.length === 0) {
        container.innerHTML = `
            <div class="col-span-full py-20 flex flex-col items-center justify-center text-slate-400 opacity-60">
                <svg class="w-16 h-16 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>
                <p class="font-medium">Hakuna wateja waliopatikana</p>
            </div>`;
        return;
    }

    customers.forEach(c => {
        const debt = parseFloat(c.total_debt) || 0;
        const initials = c.name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);

        const card = `
        <div class="premium-card group hover:border-purple-500/30 transition-all p-5">
            <div class="flex justify-between items-start mb-6">
                <div class="flex items-center gap-3">
                    <div class="w-12 h-12 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-2xl flex items-center justify-center text-white font-black text-lg shadow-lg shadow-purple-500/20 group-hover:scale-110 transition-transform">
                        ${initials}
                    </div>
                    <div>
                        <h3 class="font-black text-slate-800 dark:text-white leading-tight">${c.name}</h3>
                        <p class="text-[10px] text-slate-500 font-bold uppercase tracking-wider mt-0.5">${c.phone || 'No Phone'}</p>
                    </div>
                </div>
                <div class="flex flex-col items-end">
                    <span class="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">Baki</span>
                    <span class="text-sm font-black ${debt > 0 ? 'text-rose-500' : 'text-emerald-500'}">
                        ${formatCurrency(debt)}
                    </span>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-2 mb-4">
                <button onclick="openPayDebtModal(${c.id}, '${c.name.replace(/'/g, "\\'")}')" class="flex items-center justify-center gap-2 py-3 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl text-[10px] font-black uppercase tracking-tighter hover:bg-emerald-500 hover:text-white transition-all active:scale-95">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>
                    Lipa
                </button>
                <button onclick="openManageDebtsModal(${c.id})" class="flex items-center justify-center gap-2 py-3 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl text-[10px] font-black uppercase tracking-tighter hover:bg-slate-200 dark:hover:bg-slate-700 transition-all active:scale-95">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>
                    Historia
                </button>
            </div>

            <div class="flex items-center justify-between pt-4 border-t border-slate-50 dark:border-slate-800/50">
                <button onclick="editCustomer(${c.id})" class="text-[10px] font-bold text-slate-400 hover:text-purple-500 transition-colors uppercase tracking-widest">Edit</button>
                <button onclick="deleteCustomer(${c.id}, '${c.name.replace(/'/g, "\\'")}')" class="text-[10px] font-bold text-slate-400 hover:text-rose-500 transition-colors uppercase tracking-widest">Delete</button>
            </div>
        </div>`;
        container.innerHTML += card;
    });
}

function filterCustomers() {
    const term = document.getElementById('customerSearch').value.toLowerCase().trim();
    if (!allCustomers) return;

    const filtered = allCustomers.filter(c =>
        c.name.toLowerCase().includes(term) ||
        (c.phone && c.phone.replace(/\s/g, '').includes(term.replace(/\s/g, '')))
    );
    renderCustomers(filtered);
}

async function loadCustomers() {
    const container = document.getElementById('customer-list');
    if (!container) return;

    try {
        const response = await fetch(`/api/customers?_t=${new Date().getTime()}`);
        if (!response.ok) throw new Error('Failed to load');
        const resData = await response.json();
        allCustomers = resData.items || resData;

        // Calculate Summary Stats
        let totalDebt = 0;
        let debtFreeCount = 0;
        allCustomers.forEach(c => {
            const debt = parseFloat(c.total_debt) || 0;
            totalDebt += debt;
            if (debt <= 0) debtFreeCount++;
        });

        const totalCountEl = document.getElementById('total-customers-count');
        const totalDebtEl = document.getElementById('total-debts-amount');
        const freeCountEl = document.getElementById('debt-free-customers');

        if (totalCountEl) totalCountEl.innerText = allCustomers.length;
        if (totalDebtEl) totalDebtEl.innerText = formatCurrency(totalDebt);
        if (freeCountEl) freeCountEl.innerText = debtFreeCount;

        renderCustomers(allCustomers);

    } catch (error) {
        console.error('Failed to load customers:', error);
        container.innerHTML = `<div class="col-span-full text-center text-rose-500 py-8 font-bold">Itilafu imetokea. Tafadhali rudia.</div>`;
    }
}

function openCustomerModal(id = null) {
    const modal = document.getElementById('customerModal');
    const title = modal.querySelector('h3');
    const form = modal.querySelector('form');
    document.getElementById('customerId').value = id || '';

    if (id) {
        title.setAttribute('data-i18n', 'edit_customer');
        title.innerText = t('edit_customer');
        // Data populated by editCustomer function
    } else {
        title.setAttribute('data-i18n', 'add_new_customer');
        title.innerText = t('add_new_customer');
        form.reset();
    }
    modal.classList.remove('hidden');
}

function closeCustomerModal() {
    document.getElementById('customerModal').classList.add('hidden');
}

async function saveCustomer(event) {
    event.preventDefault();
    const btn = event.target.querySelector('button[type="submit"]');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<svg class="animate-spin h-5 w-5 mr-2 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> Saving...';
    }

    const id = document.getElementById('customerId').value;
    const data = {
        name: document.getElementById('custName').value,
        phone: document.getElementById('custPhone').value
    };

    try {
        const url = id ? `/api/customers/${id}` : '/api/customers';
        const method = id ? 'PUT' : 'POST';

        const res = await fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': getCsrfToken()
            },
            body: JSON.stringify(data)
        });

        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.error || t('save_failed'));
        }

        const savedCustomer = await res.json();

        showAlert(t('success'), 'success');
        closeCustomerModal();

        if (savedCustomer) {
            await loadCustomers();
        }
    } catch (error) {
        showAlert(error.message, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = t('save');
        }
    }
}

async function editCustomer(id) {
    try {
        const res = await fetch('/api/customers');
        const resData = await res.json();
        const customers = resData.items || resData;
        const customer = customers.find(c => c.id === id);

        if (customer) {
            document.getElementById('custName').value = customer.name;
            document.getElementById('custPhone').value = customer.phone || '';
            openCustomerModal(id);
        }
    } catch (error) {
        showAlert('Failed to load customer details', 'error');
    }
}

async function deleteCustomer(id, name) {
    if (!confirm(`Are you sure you want to delete ${name}?`)) return;

    try {
        const res = await fetch(`/api/customers/${id}`, {
            method: 'DELETE',
            headers: { 'X-CSRFToken': getCsrfToken() }
        });
        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.error || 'Failed to delete customer');
        }

        // Optimistic update: Remove from UI immediately before reload
        const container = document.getElementById('customer-list');
        if (container) {
            // Find the button that calls deleteCustomer(id, ...)
            // This is tricky without a unique ID on the card. 
            // Reloading is safer, but let's check if we can make it faster.
            // We will rely on loadCustomers() but ensure it runs.
        }

        showAlert(t('delete_success_msg'), 'success');
        await loadCustomers();
    } catch (error) {
        showAlert(error.message, 'error');
    }
}

function openPayDebtModal(custId, custName) {
    document.getElementById('payDebtCustomerId').value = custId;
    document.getElementById('payDebtModalTitle').innerText = `Lipa Deni: ${custName}`;
    document.getElementById('payDebtModal').classList.remove('hidden');
}

function closePayDebtModal() {
    document.getElementById('payDebtModal').classList.add('hidden');
}

async function payDebt(event) {
    event.preventDefault();
    const customerId = document.getElementById('payDebtCustomerId').value;
    const data = {
        amount: document.getElementById('payDebtAmount').value
    };

    const res = await fetch(`/api/customers/${customerId}/pay_debt`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CSRFToken': getCsrfToken()
        },
        body: JSON.stringify(data)
    });

    if (res.ok) {
        closePayDebtModal();
        document.getElementById('payDebtAmount').value = '';
        loadCustomers();
        showAlert('Malipo yamepokewa', 'success');
    } else {
        const err = await res.json();
        showAlert(err.error || 'Imeshindikana kulipa deni', 'error');
    }
}

// ------------------------------------------
// Manage Debts Functions
// ------------------------------------------

async function openManageDebtsModal(customerId) {
    const modal = document.getElementById('manageDebtsModal');
    const tbody = document.getElementById('debts-list-body');
    const title = document.getElementById('manageDebtsTitle');

    const customer = allCustomers.find(c => c.id === customerId);
    if (!customer) return;

    title.innerText = `${t('manage_debts') || 'Manage Debts'} - ${customer.name}`;

    try {
        const response = await fetch(`/api/customers/${customerId}/debts`);
        const debts = await response.json();
        tbody.innerHTML = '';

        if (debts.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="px-6 py-12 text-center text-slate-400 font-medium">Hakuna historia ya madeni bado.</td></tr>`;
        }

        debts.forEach(d => {
            const row = `
                <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td class="px-6 py-4 whitespace-nowrap text-xs font-medium text-slate-500 dark:text-slate-400">
                        ${new Date(d.date).toLocaleDateString()}
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-slate-800 dark:text-white font-medium">
                        ${d.description || '-'}
                        <div class="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">Total: ${formatCurrency(d.amount)}</div>
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap">
                        <span class="font-black ${d.remaining_amount > 0 ? 'text-rose-500' : 'text-emerald-500'}">
                            ${formatCurrency(d.remaining_amount)}
                        </span>
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-right">
                        ${d.remaining_amount > 0 ? `
                            <button onclick="initiatePayDebt(${d.id}, ${d.remaining_amount})" class="px-4 py-2 bg-emerald-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-emerald-500/20 hover:scale-105 active:scale-95 transition-all">
                                Pay
                            </button>
                        ` : `
                            <span class="text-[10px] font-black text-emerald-500 uppercase tracking-widest">Paid</span>
                        `}
                    </td>
                </tr>
            `;
            tbody.innerHTML += row;
        });

        modal.classList.remove('hidden');
    } catch (error) {
        console.error('Failed to load debts:', error);
    }
}

function closeManageDebtsModal() {
    document.getElementById('manageDebtsModal').classList.add('hidden');
}

async function initiatePayDebt(debtId, maxAmount) {
    const amountStr = prompt(`${t('enter_amount')} (Max: ${maxAmount}):`, maxAmount);
    if (amountStr === null) return; // Cancelled

    const amount = parseFloat(amountStr);
    if (isNaN(amount) || amount <= 0 || amount > maxAmount) {
        alert(t('invalid_quantity'));
        return;
    }

    try {
        const res = await fetch(`/api/debts/${debtId}/pay`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': getCsrfToken()
            },
            body: JSON.stringify({ amount: amount })
        });

        if (res.ok) {
            alert(t('debt_paid_success'));
            closeManageDebtsModal();
            loadCustomers(); // Reload to refresh data
        } else {
            alert(t('transaction_failed'));
        }
    } catch (e) {
        console.error(e);
        alert(t('transaction_failed'));
    }
}

// ------------------------------------------
// User Management Functions (Settings Page)
// ------------------------------------------
async function loadUsers() {
    const tbody = document.getElementById('user-list-body');
    if (!tbody) return;

    try {
        const res = await fetch('/api/users');
        if (res.status === 403) return;

        const users = await res.json();
        tbody.innerHTML = '';

        if (users.length === 0) {
            tbody.innerHTML = `<tr><td colspan="3" class="px-8 py-12 text-center text-slate-400 font-medium tracking-widest text-xs">NO USERS FOUND</td></tr>`;
            return;
        }

        users.forEach(u => {
            const roleColor = u.role === 'admin' ? 'bg-purple-100 text-purple-700 dark:bg-purple-500/10 dark:text-purple-400' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400';
            const row = `
                <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all group">
                    <td class="px-8 py-5">
                        <div class="flex items-center gap-3">
                            <div class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 group-hover:bg-purple-500 group-hover:text-white transition-all">
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
                            </div>
                            <div>
                                <div class="font-bold text-slate-800 dark:text-white">${u.username}</div>
                                <div class="text-[10px] text-slate-400 font-bold uppercase tracking-widest">${u.email || 'No recovery email'}</div>
                            </div>
                        </div>
                    </td>
                    <td class="px-8 py-5">
                        <span class="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${roleColor} border border-transparent dark:border-slate-700/50">
                            ${u.role}
                        </span>
                    </td>
                    <td class="px-8 py-5 text-right">
                        <button onclick="deleteUser(${u.id})" class="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-all active:scale-95">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                        </button>
                    </td>
                </tr>
            `;
            tbody.innerHTML += row;
        });
    } catch (e) {
        console.error("Failed to load users", e);
    }
}

async function addUser(event) {
    event.preventDefault();
    const username = document.getElementById('newUsername').value;
    const password = document.getElementById('newPassword').value;
    const role = document.getElementById('newRole').value;

    try {
        const res = await fetch('/api/users', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': getCsrfToken()
            },
            body: JSON.stringify({ username, password, role })
        });

        if (res.ok) {
            alert(t('saved_success'));
            event.target.reset();
            loadUsers();
        } else {
            const err = await res.json();
            alert(err.error || t('save_failed'));
        }
    } catch (e) {
        console.error(e);
        alert(t('save_failed'));
    }
}

async function deleteUser(id) {
    if (!confirm(t('delete_confirm'))) return;

    try {
        const res = await fetch(`/api/users/${id}`, {
            method: 'DELETE',
            headers: { 'X-CSRFToken': getCsrfToken() }
        });
        if (res.ok) {
            loadUsers();
        } else {
            const err = await res.json();
            alert(err.error || t('transaction_failed'));
        }
    } catch (e) {
        console.error(e);
        alert(t('transaction_failed'));
    }
}

// ==========================================
// Main Initialization Logic
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const path = window.location.pathname;
    console.log('[App] Initializing page:', path);

    // Initialize based on current page
    if (path.includes('/customers')) {
        loadCustomers();
    } else if (path.includes('/inventory')) {
        loadProducts();
    } else if (path.includes('/expenses')) {
        loadExpenses();
    } else if (path.includes('/sales')) {
        initPOS();
    } else if (path.includes('/settings')) {
        loadUsers();
    } else if (path === '/' || path.includes('/dashboard') || path.includes('/daily_report')) {
        // Only load dashboard if function exists (dashboard usually has inline script, but good to have safeguard)
        if (typeof loadDashboardData === 'function') loadDashboardData();
    }

    // Initialize Global Components (Defer layout-triggering logic to full load)
    if (typeof loadTheme === 'function') loadTheme();
    if (typeof updateLanguage === 'function') updateLanguage();
    if (typeof handleOnlineStatus === 'function') handleOnlineStatus();

    window.addEventListener('load', () => {
        if (typeof detectHardware === 'function') detectHardware();
        if (typeof addTouchFeedback === 'function') addTouchFeedback();
    });

    // Add online/offline listeners
    window.addEventListener('online', handleOnlineStatus);
    window.addEventListener('offline', handleOnlineStatus);
});




// ==========================================
// 12. Calculator Logic
// ==========================================
function toggleCalculator() {
    const modal = document.getElementById('calculatorModal');
    if (modal) {
        modal.classList.toggle('hidden');
        if (!modal.classList.contains('hidden')) {
            document.getElementById('calcDisplay').value = '';
        }
    }
}

function calcInput(val) {
    const display = document.getElementById('calcDisplay');
    if (display) {
        display.value += val;
    }
}

function calcClear() {
    const display = document.getElementById('calcDisplay');
    if (display) {
        display.value = '';
    }
}

function calcResult() {
    const display = document.getElementById('calcDisplay');
    if (display && display.value) {
        try {
            // Use a safe evaluation method or simple parser if needed. 
            // For now, eval is used within the controlled local context.
            display.value = eval(display.value);
        } catch (e) {
            display.value = 'Error';
            setTimeout(calcClear, 1500);
        }
    }
}
