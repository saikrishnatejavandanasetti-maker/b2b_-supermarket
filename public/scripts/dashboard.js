// dashboard.js
document.addEventListener('DOMContentLoaded', async () => {
    const token = localStorage.getItem('token');
    if (!token) { window.location.href = '/index.html'; return; }

    let globalData = {};
    let currentCurrency = 'USD';

    // Mock Exchange Rates against USD
    const rates = {
        'USD': { rate: 1, symbol: '$', locale: 'en-US', currency: 'USD' },
        'EUR': { rate: 0.92, symbol: '€', locale: 'de-DE', currency: 'EUR' },
        'GBP': { rate: 0.79, symbol: '£', locale: 'en-GB', currency: 'GBP' },
        'INR': { rate: 83.20, symbol: '₹', locale: 'en-IN', currency: 'INR' },
        'BTC': { rate: 0.000014, symbol: '₿', locale: 'en-US', currency: 'BTC', noFmt: true },
        'ETH': { rate: 0.00029, symbol: '♦', locale: 'en-US', currency: 'ETH', noFmt: true }
    };

    function formatMoney(usdVal) {
        const c = rates[currentCurrency];
        const val = usdVal * c.rate;
        if(c.noFmt) {
            return c.symbol + ' ' + val.toFixed(6);
        }
        return new Intl.NumberFormat(c.locale, { style: 'currency', currency: c.currency }).format(val);
    }

    // Refresh all UI elements with class 'money-val'
    function refreshCurrency() {
        document.querySelectorAll('.money-val').forEach(el => {
            const usd = parseFloat(el.getAttribute('data-usd') || 0);
            el.textContent = formatMoney(usd);
        });
    }

    document.getElementById('currency-select').addEventListener('change', (e) => {
        currentCurrency = e.target.value;
        refreshCurrency();
        renderLists(); // Re-render lists to update prices
        if(window.myCharts) updateChartCurrency(window.myCharts);
    });

    // Navigation logic
    const views = {
        'nav-overview': document.getElementById('view-dashboard'),
        'nav-inventory': document.getElementById('view-inventory'),
        'nav-market': document.getElementById('view-market')
    };

    function switchView(viewId) {
        Object.keys(views).forEach(id => {
            document.getElementById(id).classList.remove('active');
            views[id].classList.add('hidden');
        });
        document.getElementById(viewId).classList.add('active');
        views[viewId].classList.remove('hidden');
    }

    document.getElementById('nav-overview').addEventListener('click', () => switchView('nav-overview'));
    document.getElementById('nav-inventory').addEventListener('click', () => switchView('nav-inventory'));
    document.getElementById('nav-market').addEventListener('click', () => switchView('nav-market'));

    document.getElementById('logout-btn').addEventListener('click', () => {
        localStorage.clear();
        window.location.href = '/index.html';
    });

    // Fetch and Initialize
    async function loadData() {
        try {
            const res = await fetch('/api/dashboard', { headers: { 'Authorization': `Bearer ${token}` } });
            if (!res.ok) throw new Error('Auth failed');
            globalData = await res.json();
            populateUI(globalData);
            await loadMongoProducts(); // Fetch Mongo data
        } catch (err) {
            console.error(err);
            localStorage.clear();
            window.location.href = '/index.html';
        }
    }

    async function loadMongoProducts() {
        try {
            const res = await fetch('/products');
            const products = await res.json();
            const list = document.getElementById('mongo-inventory-list');
            list.innerHTML = '';
            products.forEach(p => {
                const row = document.createElement('div');
                row.className = 'table-row';
                row.innerHTML = `
                    <div>${p.name}</div>
                    <div>${p.category}</div>
                    <div>${p.stockQuantity}</div>
                    <div>${formatMoney(p.price)}</div>
                `;
                list.appendChild(row);
            });
        } catch (err) {
            console.error("Failed to load Mongo products:", err);
        }
    }

    function renderLists() {
        const u = globalData.user;
        const invList = document.getElementById('inventory-list');
        const mktList = document.getElementById('market-list');
        
        invList.innerHTML = '';
        mktList.innerHTML = '';

        // Render Inventory
        globalData.inventory.forEach(item => {
            const row = document.createElement('div');
            row.className = 'table-row';
            let val = u.type === 'shop' ? (item.quantity * item.shopPriceUSD) : (item.sold * item.priceUSD);
            let qtyStr = u.type === 'shop' ? item.quantity : item.sold + " sold";
            
            row.innerHTML = `
                <div>${item.name}</div>
                <div>${item.category}</div>
                <div>${qtyStr}</div>
                <div>${formatMoney(val)}</div>
            `;
            invList.appendChild(row);
        });

        // Render Market
        if (u.type === 'shop') {
            globalData.market.forEach(item => {
                const row = document.createElement('div');
                row.className = 'table-row';
                row.innerHTML = `
                    <div>${item.name}</div>
                    <div>${item.category}</div>
                    <div>${formatMoney(item.priceUSD)}</div>
                    <div><button class="action-btn on-add-mkt" data-id="${item.id}">Add to Shop</button></div>
                `;
                mktList.appendChild(row);
            });

            document.querySelectorAll('.on-add-mkt').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const id = e.target.getAttribute('data-id');
                    document.getElementById('modal-product-id').value = id;
                    document.getElementById('add-inventory-modal').classList.remove('hidden');
                    document.getElementById('modal-qty').focus();
                });
            });
        }
    }

    function populateUI(data) {
        const user = data.user;
        document.getElementById('user-display-name').textContent = user.name;
        document.getElementById('user-type').textContent = user.type.toUpperCase();
        document.getElementById('user-avatar').textContent = user.name.charAt(0).toUpperCase();
        document.getElementById('greeting-text').textContent = `Welcome back, ${user.name}!`;

        if (user.type === 'shop') {
            document.getElementById('nav-market').classList.remove('hidden');
        } else {
            document.getElementById('supplier-add-product').classList.remove('hidden');
        }

        // Calculate Stats
        let totalValuation = 0;
        if(user.type === 'shop'){
            data.inventory.forEach(i => totalValuation += (i.quantity * i.shopPriceUSD));
        } else {
            data.inventory.forEach(i => totalValuation += (i.sold * i.priceUSD));
        }

        const statSales = document.getElementById('stat-sales');
        statSales.setAttribute('data-usd', totalValuation);
        
        const statProfit = document.getElementById('stat-profit');
        statProfit.setAttribute('data-usd', totalValuation * 0.25); // 25% margin mock
        
        document.getElementById('stat-credits').textContent = user.credits || 0;

        refreshCurrency();
        renderLists();

        if(!window.myCharts) {
            window.myCharts = initCharts(data.chartData, data.inventory);
        }
    }

    // Suppliers Adding Product
    document.getElementById('form-add-product').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('add-name').value;
        const category = document.getElementById('add-cat').value;
        const priceUSD = document.getElementById('add-price').value;

        await fetch('/api/products/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ name, category, priceUSD })
        });
        loadData(); // refresh
        e.target.reset();
    });

    // Shops Adding to Inventory
    document.getElementById('form-add-inventory').addEventListener('submit', async (e) => {
        e.preventDefault();
        const productId = document.getElementById('modal-product-id').value;
        const quantity = document.getElementById('modal-qty').value;
        const shopPriceUSD = document.getElementById('modal-price').value;

        await fetch('/api/inventory/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ productId, quantity, shopPriceUSD })
        });
        
        document.getElementById('add-inventory-modal').classList.add('hidden');
        e.target.reset();
        loadData(); // refresh
    });

    // Custom Mongo Products Adding
    document.getElementById('form-add-mongo-product').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('mongo-name').value;
        const category = document.getElementById('mongo-cat').value;
        const stockQuantity = document.getElementById('mongo-qty').value;
        const price = document.getElementById('mongo-price').value;

        await fetch('/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, category, stockQuantity, price })
        });
        
        e.target.reset();
        loadMongoProducts(); // referesh Mongo table
    });

    loadData();
});

function initCharts(chartData, inventory) {
    const ctxRevs = document.getElementById('revenueChart').getContext('2d');
    const chart1 = new Chart(ctxRevs, {
        type: 'line',
        data: {
            labels: chartData.labels,
            datasets: [{
                label: 'Revenue Trend',
                data: chartData.data,
                borderColor: '#3b82f6', backgroundColor: 'rgba(59, 130, 246, 0.1)', borderWidth: 2, fill: true, tension: 0.4
            }]
        },
        options: { responsive: true, plugins: { legend: { display: false } } }
    });

    const ctxCat = document.getElementById('categoryChart').getContext('2d');
    const chart2 = new Chart(ctxCat, {
        type: 'doughnut',
        data: {
            labels: ['Category 1', 'Category 2', 'Category 3'], // Needs real mapping logic for a full app
            datasets: [{ data: [10, 20, 30], backgroundColor: ['#3b82f6', '#10b981', '#f59e0b'] }]
        },
        options: { responsive: true, cutout: '75%' }
    });
    
    return { chart1, chart2 };
}

function updateChartCurrency(charts) {
    // Redraw charts with new currency values conceptually
    // For now, we skip physically updating the Y-axis ticks to keep logic simple,
    // but in a real app we would apply formatMoney to chart.options.scales.y.ticks.callback
}
