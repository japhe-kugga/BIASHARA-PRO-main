/**
 * BIASHARA POS - Background Sync Service
 * Handles offline-to-online data synchronization
 */

class SyncService {
    constructor() {
        this.isSyncing = false;
        this.syncInProgress = false;
        this.retryDelay = 5000; // Start with 5 seconds
        this.maxRetryDelay = 60000; // Max 1 minute
        this.syncButton = null;

        // Listen for online/offline events
        this.setupEventListeners();
    }

    /**
     * Setup event listeners for network changes
     */
    setupEventListeners() {
        window.addEventListener('online', () => {
            console.log('✅ Network connection restored');
            this.showOnlineNotification();
            setTimeout(() => this.syncAll(), 1000); // Sync after 1 second delay
        });

        window.addEventListener('offline', () => {
            console.log('⚠️ Network connection lost');
            this.showOfflineNotification();
        });

        // Check initial state
        if (navigator.onLine) {
            console.log('🌐 Currently online');
        } else {
            console.log('📡 Currently offline');
            this.showOfflineNotification();
        }
    }

    /**
     * Check if device is online
     */
    isOnline() {
        return navigator.onLine;
    }

    /**
     * Show offline notification
     */
    showOfflineNotification() {
        const indicator = document.getElementById('offline-indicator');
        if (indicator) {
            indicator.style.display = 'block';
        }
        const online = document.getElementById('online-indicator');
        if (online) online.style.display = 'none';
    }

    /**
     * Show online notification
     */
    showOnlineNotification() {
        const indicator = document.getElementById('online-indicator');
        if (indicator) {
            indicator.style.display = 'block';
            setTimeout(() => {
                indicator.style.display = 'none';
            }, 3000);
        }
        const offline = document.getElementById('offline-indicator');
        if (offline) offline.style.display = 'none';
    }

    /**
     * Master sync function - syncs all pending data
     */
    async syncAll() {
        if (this.syncInProgress) {
            console.log('⏳ Sync already in progress, skipping');
            return;
        }

        if (!this.isOnline()) {
            console.log('📡 Offline - cannot sync');
            return;
        }

        this.syncInProgress = true;
        this.showSyncStatus('syncing');

        try {
            console.log('🔄 Starting background sync...');

            // Get database stats
            const stats = await biasharaDB.getStats();
            console.log('📊 Stats:', stats);

            let totalSynced = 0;

            // Sync pending sales
            const salesSynced = await this.syncPendingSales();
            totalSynced += salesSynced;

            // Sync pending expenses
            const expensesSynced = await this.syncPendingExpenses();
            totalSynced += expensesSynced;

            // Update last sync time
            await biasharaDB.setLastSyncTime();

            if (totalSynced > 0) {
                showNotification(`✅ ${totalSynced} item(s) synced successfully`, 'success');
                console.log(`✅ Sync complete: ${totalSynced} items synced`);
            } else {
                console.log('✅ Sync complete: No pending items');
            }

            this.showSyncStatus('synced');
            this.retryDelay = 5000; // Reset retry delay on success

        } catch (error) {
            console.error('❌ Sync failed:', error);
            showNotification('⚠️ Sync temp failed: ' + (error.message || 'Unknown') + '. Retrying...', 'warning');
            this.showSyncStatus('error');
            this.scheduleRetry();
        } finally {
            this.syncInProgress = false;
        }
    }

    /**
     * Sync pending sales to server
     */
    async syncPendingSales() {
        const unsyncedSales = await biasharaDB.getUnsyncedSales();

        if (unsyncedSales.length === 0) {
            console.log('No pending sales to sync');
            return 0;
        }

        console.log(`📤 Syncing ${unsyncedSales.length} pending sales...`);
        let synced = 0;

        for (const sale of unsyncedSales) {
            try {
                // Prepare sale data for server
                const saleData = {
                    items: sale.items,
                    total_amount: sale.total_amount,
                    profit: sale.profit,
                    payment_type: sale.payment_type,
                    customer_id: sale.customer_id || null,
                    discount: sale.discount || 0,
                    offline_timestamp: sale.timestamp
                };

                // Get CSRF token
                const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content;

                // POST to server
                const response = await fetch('/api/sales', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': csrfToken
                    },
                    body: JSON.stringify(saleData)
                });

                if (response.ok) {
                    // Mark as synced
                    await biasharaDB.markSaleSynced(sale.temp_id);
                    synced++;
                    console.log(`✅ Sale ${sale.temp_id} synced successfully`);
                } else {
                    const error = await response.json();
                    console.error(`❌ Failed to sync sale ${sale.temp_id}:`, error);

                    // If stock unavailable, notify user
                    if (error.error && error.error.includes('stock')) {
                        showNotification(`⚠️ Cannot sync sale: ${error.error}`, 'warning');
                    }
                }

            } catch (error) {
                console.error(`❌ Error syncing sale ${sale.temp_id}:`, error);
            }
        }

        return synced;
    }

    /**
     * Sync pending expenses to server
     */
    async syncPendingExpenses() {
        const unsyncedExpenses = await biasharaDB.getUnsyncedExpenses();

        if (unsyncedExpenses.length === 0) {
            console.log('No pending expenses to sync');
            return 0;
        }

        console.log(`📤 Syncing ${unsyncedExpenses.length} pending expenses...`);
        let synced = 0;

        for (const expense of unsyncedExpenses) {
            try {
                // Prepare expense data for server
                const expenseData = {
                    description: expense.description,
                    amount: expense.amount,
                    category: expense.category,
                    offline_timestamp: expense.timestamp
                };

                const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content;

                const response = await fetch('/api/expenses', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': csrfToken
                    },
                    body: JSON.stringify(expenseData)
                });

                if (response.ok) {
                    await biasharaDB.markExpenseSynced(expense.temp_id);
                    synced++;
                    console.log(`✅ Expense ${expense.temp_id} synced successfully`);
                } else {
                    const error = await response.json();
                    console.error(`❌ Failed to sync expense ${expense.temp_id}:`, error);
                }

            } catch (error) {
                console.error(`❌ Error syncing expense ${expense.temp_id}:`, error);
            }
        }

        return synced;
    }

    /**
     * Schedule retry with exponential backoff
     */
    scheduleRetry() {
        console.log(`⏳ Scheduling retry in ${this.retryDelay / 1000}s...`);

        setTimeout(() => {
            if (this.isOnline()) {
                this.syncAll();
            }
        }, this.retryDelay);

        // Exponential backoff
        this.retryDelay = Math.min(this.retryDelay * 2, this.maxRetryDelay);
    }

    /**
     * Show sync status to user
     */
    showSyncStatus(status) {
        // Update sync button if exists
        if (this.syncButton) {
            if (status === 'syncing') {
                this.syncButton.textContent = '🔄 Syncing...';
                this.syncButton.disabled = true;
            } else if (status === 'synced') {
                this.syncButton.textContent = '✅ Synced';
                this.syncButton.disabled = false;
                setTimeout(() => {
                    this.syncButton.textContent = '🔄 Sync';
                }, 2000);
            } else if (status === 'error') {
                this.syncButton.textContent = '⚠️ Retry';
                this.syncButton.disabled = false;
            }
        }
    }

    /**
     * Manual sync trigger
     */
    async triggerManualSync() {
        console.log('🔘 Manual sync triggered');
        await this.syncAll();
    }

    /**
     * Cache products for offline use
     */
    async cacheProducts(products) {
        if (!products || products.length === 0) return;

        console.log(`💾 Caching ${products.length} products offline...`);
        await biasharaDB.saveProducts(products);
    }

    /**
     * Get products (offline-first)
     */
    async getProducts() {
        // Try offline first
        const offlineProducts = await biasharaDB.getProducts();

        if (offlineProducts && offlineProducts.length > 0) {
            console.log(`📦 Loaded ${offlineProducts.length} products from cache`);
            return offlineProducts;
        }

        // If online, fetch from server
        if (this.isOnline()) {
            try {
                const response = await fetch('/api/products');
                if (response.ok) {
                    const resData = await response.json();
                    const products = resData.items || resData;
                    // Cache for next time
                    await this.cacheProducts(products);
                    return products;
                }
            } catch (error) {
                console.error('Failed to fetch products from server:', error);
            }
        }

        return [];
    }
}

// Create global sync service instance
const syncService = new SyncService();

// Expose for use in app.js
window.syncService = syncService;
window.biasharaDB = biasharaDB;

// Try to sync on page load if online
window.addEventListener('load', () => {
    if (navigator.onLine) {
        // Wait 2 seconds before initial sync to let page load
        setTimeout(() => {
            syncService.syncAll();
        }, 2000);
    }
});

console.log('✅ Sync service initialized');
