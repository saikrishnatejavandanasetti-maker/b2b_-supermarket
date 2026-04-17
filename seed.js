const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

// Models (Matching the ones you have in server.js)
const userSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    type: { type: String, required: true }, 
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

async function seedData() {
    try {
        await mongoose.connect('mongodb://localhost:27017/supermarket');
        console.log('✅ Connected to MongoDB');

        // Clear existing database to prevent duplicates during seeding
        await User.deleteMany({});
        await Product.deleteMany({});
        await Inventory.deleteMany({});
        await Record.deleteMany({});
        console.log('🧹 Cleared existing data');

        // Read the JSON file
        const dbPath = path.join(__dirname, 'data', 'database.json');
        if (!fs.existsSync(dbPath)) {
            console.log('🛑 No data/database.json found to seed.');
            process.exit(1);
        }
        const data = JSON.parse(fs.readFileSync(dbPath, 'utf8'));

        // 1. Insert Users
        if (data.users && data.users.length > 0) {
            await User.insertMany(data.users);
            console.log(`👤 Inserted ${data.users.length} users`);
        }

        // 2. Insert Products
        if (data.products && data.products.length > 0) {
            await Product.insertMany(data.products);
            console.log(`📦 Inserted ${data.products.length} products`);
        }

        // 3. Insert Inventory 
        // database.json inventory format: { shopId1: [ {productId, quantity, shopPriceUSD}... ], shopId2: [...] }
        if (data.inventory) {
            let inventoryToInsert = [];
            for (const [shopId, items] of Object.entries(data.inventory)) {
                for (const item of items) {
                    inventoryToInsert.push({
                        shopId: shopId,
                        productId: item.productId,
                        quantity: item.quantity,
                        shopPriceUSD: item.shopPriceUSD
                    });
                }
            }
            if (inventoryToInsert.length > 0) {
                await Inventory.insertMany(inventoryToInsert);
                console.log(`📋 Inserted ${inventoryToInsert.length} inventory records`);
            }
        }

        // 4. Insert Records
        if (data.records) {
            await Record.create(data.records);
            console.log(`🏆 Inserted records block`);
        }

        console.log('🎉 Seeding Complete! You can now start your server.');
        process.exit(0);

    } catch (err) {
        console.error('❌ Error during seeding:', err);
        process.exit(1);
    }
}

seedData();
