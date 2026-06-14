/**
 * BIASHARA POS - IndexedDB Storage Layer
 * Offline-first database for multi-tenant POS system
 */

class BiasharaDB {
    constructor() {
        this.dbName = 'biashara_offline_db';
        this.version = 3;
        this.db = null;
    }

    /**
     * Initialize database and create object stores
     */
    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.version);

            request.onerror = () => {
                console.error('Database failed to open:', request.error);
                reject(request.error);
            };

            request.onsuccess = () => {
                this.db = request.result;
                console.log('✅ IndexedDB initialized successfully');
                resolve(this.db);
            };

            request.onupgradeneeded = (event) => {
                const db = event.target.result;

                // Products store
                if (!db.objectStoreNames.contains('products')) {
                    const productStore = db.createObjectStore('products', { keyPath: 'id' });
                    productStore.createIndex('store_id', 'store_id', { unique: false });
                    productStore.createIndex('name', 'name', { unique: false });
                    console.log('Created products store');
                }

                // Pending sales store
                if (!db.objectStoreNames.contains('pending_sales')) {
                    const salesStore = db.createObjectStore('pending_sales', {
                        keyPath: 'temp_id',
                        autoIncrement: true
                    });
                    salesStore.createIndex('synced', 'synced', { unique: false });
                    salesStore.createIndex('timestamp', 'timestamp', { unique: false });
                    console.log('Created pending_sales store');
                }

                // Pending expenses store
                if (!db.objectStoreNames.contains('pending_expenses')) {
                    const expenseStore = db.createObjectStore('pending_expenses', {
                        keyPath: 'temp_id',
                        autoIncrement: true
                    });
                    expenseStore.createIndex('synced', 'synced', { unique: false });
                    expenseStore.createIndex('timestamp', 'timestamp', { unique: false });
                    console.log('Created pending_expenses store');
                }

                // Cart store
                if (!db.objectStoreNames.contains('cart')) {
                    const cartStore = db.createObjectStore('cart', { keyPath: 'product_id' });
                    console.log('Created cart store');
                }

                // Sync queue store
                if (!db.objectStoreNames.contains('sync_queue')) {
                    const queueStore = db.createObjectStore('sync_queue', {
                        keyPath: 'id',
                        autoIncrement: true
                    });
                    queueStore.createIndex('type', 'type', { unique: false });
                    queueStore.createIndex('retry_count', 'retry_count', { unique: false });
                    console.log('Created sync_queue store');
                }

                // Settings store (for last sync time, etc.)
                if (!db.objectStoreNames.contains('settings')) {
                    db.createObjectStore('settings', { keyPath: 'key' });
                    console.log('Created settings store');
                }
            };
        });
    }

    /**
     * Generic add/update operation
     */
    async put(storeName, data) {
        if (!this.db) await this.init();

        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.put(data);

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    /**
     * Get single item by key
     */
    async get(storeName, key) {
        if (!this.db) await this.init();

        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.get(key);

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    /**
     * Get all items from a store
     */
    async getAll(storeName) {
        if (!this.db) await this.init();

        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.getAll();

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    /**
     * Query items by index
     */
    async getByIndex(storeName, indexName, value) {
        if (!this.db) await this.init();

        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const index = store.index(indexName);
            const request = index.getAll(value);

            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    /**
     * Delete item by key
     */
    async delete(storeName, key) {
        if (!this.db) await this.init();

        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.delete(key);

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    /**
     * Clear entire store
     */
    async clear(storeName) {
        if (!this.db) await this.init();

        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.clear();

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    // ==================== Product Operations ====================

    /**
     * Save products to offline storage
     */
    async saveProducts(products) {
        const promises = products.map(product => this.put('products', product));
        await Promise.all(promises);
        console.log(`💾 Saved ${products.length} products offline`);
    }

    /**
     * Get all products from offline storage
     */
    async getProducts() {
        return await this.getAll('products');
    }

    /**
     * Update product stock offline
     */
    async updateProductStock(productId, newStock) {
        const product = await this.get('products', productId);
        if (product) {
            product.stock = newStock;
            await this.put('products', product);
        }
    }

    // ==================== Sale Operations ====================

    /**
     * Save sale offline (for syncing later)
     */
    async savePendingSale(saleData) {
        const sale = {
            ...saleData,
            synced: false,
            timestamp: new Date().toISOString(),
            retry_count: 0
        };

        const tempId = await this.put('pending_sales', sale);
        console.log(`💾 Sale saved offline with temp_id: ${tempId}`);

        // Add to sync queue
        await this.addToSyncQueue('sale', sale);

        return tempId;
    }

    /**
     * Get all unsynced sales
     */
    async getUnsyncedSales() {
        const allSales = await this.getAll('pending_sales');
        return allSales.filter(sale => !sale.synced);
    }

    /**
     * Mark sale as synced
     */
    async markSaleSynced(tempId) {
        const sale = await this.get('pending_sales', tempId);
        if (sale) {
            sale.synced = true;
            sale.synced_at = new Date().toISOString();
            await this.put('pending_sales', sale);
        }
    }

    // ==================== Expense Operations ====================

    /**
     * Save expense offline
     */
    async savePendingExpense(expenseData) {
        const expense = {
            ...expenseData,
            synced: false,
            timestamp: new Date().toISOString(),
            retry_count: 0
        };

        const tempId = await this.put('pending_expenses', expense);
        console.log(`💾 Expense saved offline with temp_id: ${tempId}`);

        await this.addToSyncQueue('expense', expense);
        return tempId;
    }

    /**
     * Get all unsynced expenses
     */
    async getUnsyncedExpenses() {
        const allExpenses = await this.getAll('pending_expenses');
        return allExpenses.filter(expense => !expense.synced);
    }

    /**
     * Mark expense as synced
     */
    async markExpenseSynced(tempId) {
        const expense = await this.get('pending_expenses', tempId);
        if (expense) {
            expense.synced = true;
            expense.synced_at = new Date().toISOString();
            await this.put('pending_expenses', expense);
        }
    }

    // ==================== Cart Operations ====================

    /**
     * Save cart items offline
     */
    async saveCart(cartItems) {
        await this.clear('cart');
        const promises = cartItems.map(item => this.put('cart', item));
        await Promise.all(promises);
        console.log(`💾 Cart saved offline (${cartItems.length} items)`);
    }

    /**
     * Get cart items
     */
    async getCart() {
        return await this.getAll('cart');
    }

    /**
     * Clear cart
     */
    async clearCart() {
        await this.clear('cart');
    }

    // ==================== Sync Queue Operations ====================

    /**
     * Add item to sync queue
     */
    async addToSyncQueue(type, data) {
        const queueItem = {
            type: type, // 'sale', 'expense', 'product_update'
            data: data,
            timestamp: new Date().toISOString(),
            retry_count: 0
        };

        return await this.put('sync_queue', queueItem);
    }

    /**
     * Get all items from sync queue
     */
    async getSyncQueue() {
        return await this.getAll('sync_queue');
    }

    /**
     * Remove item from sync queue
     */
    async removeFromSyncQueue(id) {
        await this.delete('sync_queue', id);
    }

    /**
     * Increment retry count for failed sync
     */
    async incrementRetryCount(id) {
        const item = await this.get('sync_queue', id);
        if (item) {
            item.retry_count = (item.retry_count || 0) + 1;
            item.last_retry = new Date().toISOString();
            await this.put('sync_queue', item);
        }
    }

    // ==================== Settings Operations ====================

    /**
     * Set last sync time
     */
    async setLastSyncTime() {
        await this.put('settings', {
            key: 'last_sync',
            value: new Date().toISOString()
        });
    }

    /**
     * Get last sync time
     */
    async getLastSyncTime() {
        const setting = await this.get('settings', 'last_sync');
        return setting ? setting.value : null;
    }

    /**
     * Get database statistics
     */
    async getStats() {
        const [products, pendingSales, pendingExpenses, cart, syncQueue] = await Promise.all([
            this.getAll('products'),
            this.getAll('pending_sales'),
            this.getAll('pending_expenses'),
            this.getAll('cart'),
            this.getAll('sync_queue')
        ]);

        return {
            products: products.length,
            pending_sales: pendingSales.filter(s => !s.synced).length,
            pending_expenses: pendingExpenses.filter(e => !e.synced).length,
            cart_items: cart.length,
            sync_queue: syncQueue.length,
            last_sync: await this.getLastSyncTime()
        };
    }
}

// Create global instance
const biasharaDB = new BiasharaDB();

// Initialize on load
if ('indexedDB' in window) {
    biasharaDB.init().catch(error => {
        console.error('Failed to initialize IndexedDB:', error);
    });
} else {
    console.warn('⚠️ IndexedDB not supported in this browser. Offline features disabled.');
}
