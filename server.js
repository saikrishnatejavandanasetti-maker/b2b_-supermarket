const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const app = express();
const PORT = 3000;
const SECRET_KEY = "supermarket-secret-key-123";

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- MONGODB SETUP ---
mongoose.connect('mongodb://localhost:27017/supermarket')
    .then(() => console.log('Connected to MongoDB'))
    .catch(err => console.error('MongoDB connection error:', err));

const userSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    type: { type: String, required: true }, // 'supplier' or 'shop'
    name: { type: String, required: true },
    discountEligible: { type: Boolean, default: true },
    baseDiscount: { type: Number, default: 5 },
    credits: { type: Number, default: 0 },
    extraDiscounts: { type: Number, default: 0 }
});
const User = mongoose.model('User', userSchema);

const productSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    supplierId: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, required: true },
    priceUSD: { type: Number, required: true },
    sold: { type: Number, default: 0 }
});
const Product = mongoose.model('Product', productSchema);

const inventorySchema = new mongoose.Schema({
    shopId: { type: String, required: true },
    productId: { type: String, required: true },
    quantity: { type: Number, required: true, default: 0 },
    shopPriceUSD: { type: Number, required: true }
});
const Inventory = mongoose.model('Inventory', inventorySchema);

const recordSchema = new mongoose.Schema({
    storeOfTheMonth: { type: String },
    productOfTheMonth: { type: String }
});
const Record = mongoose.model('Record', recordSchema);

function verifyToken(req, res, next) {
    const bearerHeader = req.headers['authorization'];
    if (typeof bearerHeader !== 'undefined') {
        const bearer = bearerHeader.split(' ');
        jwt.verify(bearer[1], SECRET_KEY, (err, authData) => {
            if (err) res.sendStatus(403);
            else {
                req.user = authData;
                next();
            }
        });
    } else {
        res.sendStatus(403);
    }
}

// --- AUTH ROUTES ---

app.post('/api/signup', async (req, res) => {
    try {
        const { username, password, type, name } = req.body;
        const existingUser = await User.findOne({ username });
        if (existingUser) return res.status(400).json({ error: "Username already exists" });

        const newUser = new User({
            id: Date.now().toString(),
            username, password, type, name,
            discountEligible: true, baseDiscount: 5, credits: 0, extraDiscounts: 0
        });
        await newUser.save();

        const token = jwt.sign({ id: newUser.id, username: newUser.username, type: newUser.type }, SECRET_KEY);
        res.json({ message: "Signup successful", token, user: newUser });
    } catch (err) {
        res.status(500).json({ error: "Signup failed", details: err.message });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User.findOne({ username, password });
        if (user) {
            const token = jwt.sign({ id: user.id, username: user.username, type: user.type }, SECRET_KEY);
            res.json({ message: "Login successful", token, user });
        } else res.status(401).json({ error: "Invalid credentials" });
    } catch (err) {
        res.status(500).json({ error: "Login failed", details: err.message });
    }
});

// --- DATA & MARKET ROUTES ---

app.get('/api/dashboard', verifyToken, async (req, res) => {
    try {
        const user = await User.findOne({ id: req.user.id });
        if (!user) {
            return res.status(403).json({ error: "User not found" });
        }

        let userInventory = [];
        const market = await Product.find({});
        
        if (user.type === 'shop') {
            const invItems = await Inventory.find({ shopId: user.id });
            // Shop inventory list merged with product details
            userInventory = invItems.map(item => {
                const prod = market.find(p => p.id === item.productId);
                return { 
                    ...(prod ? prod.toObject() : {}), 
                    quantity: item.quantity, 
                    shopPriceUSD: item.shopPriceUSD 
                };
            });
        } else {
            // Supplier 'inventory' is just the products they've created
            userInventory = market.filter(p => p.supplierId === user.id);
        }

        const records = await Record.findOne({}) || {};

        // Prepare chart data mock
        const chartData = {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            data: [120, 190, 80, -20, 210, 300, 250]
        };

        res.json({
            user,
            records,
            inventory: userInventory,
            market,
            chartData
        });
    } catch (err) {
        res.status(500).json({ error: "Failed to load dashboard", details: err.message });
    }
});

// --- MARKET & INVENTORY ROUTES ---

app.post('/api/products/add', verifyToken, async (req, res) => {
    try {
        if(req.user.type !== 'supplier') return res.status(403).json({error: "Only suppliers can create products"});
        
        const { name, category, priceUSD } = req.body;
        
        const newProd = new Product({
            id: "p" + Date.now(),
            supplierId: req.user.id,
            name, 
            category, 
            priceUSD: parseFloat(priceUSD), 
            sold: 0
        });
        await newProd.save();
        res.json({ message: "Product created", product: newProd });
    } catch (err) {
         res.status(500).json({ error: "Failed to add product", details: err.message });
    }
});

app.post('/api/inventory/add', verifyToken, async (req, res) => {
    try {
        if(req.user.type !== 'shop') return res.status(403).json({error: "Only shops can add to inventory"});
        
        const { productId, quantity, shopPriceUSD } = req.body;
        
        const existingItem = await Inventory.findOne({ shopId: req.user.id, productId });
        
        if (existingItem) {
            existingItem.quantity += parseInt(quantity);
            existingItem.shopPriceUSD = parseFloat(shopPriceUSD);
            await existingItem.save();
        } else {
            const newItem = new Inventory({
                shopId: req.user.id,
                productId,
                quantity: parseInt(quantity),
                shopPriceUSD: parseFloat(shopPriceUSD)
            });
            await newItem.save();
        }
        res.json({ message: "Inventory updated" });
    } catch (err) {
         res.status(500).json({ error: "Failed to update inventory", details: err.message });
    }
});

app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
