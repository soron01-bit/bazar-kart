import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { SEED_PRODUCTS, SEED_REVIEWS } from './src/data/catalogSeed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const adminApp =
  getApps().length > 0
    ? getApps()[0]
    : initializeApp({
        credential: applicationDefault(),
        projectId: firebaseConfig.projectId,
      });

const adminAuth = getAuth(adminApp);
const db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const app = express();
app.use(express.json({ limit: '1mb' }));

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

let seedPromise = null;
async function ensureCatalogSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const snap = await db.collection('products').limit(1).get();
      if (!snap.empty) return;
      const now = new Date().toISOString();
      const batch = db.batch();
      for (const product of SEED_PRODUCTS) {
        const { id, ...data } = product;
        batch.set(db.collection('products').doc(id), {
          ...data,
          createdAt: now,
        });
      }
      for (const review of SEED_REVIEWS) {
        const { id, ...data } = review;
        batch.set(db.collection('reviews').doc(id), {
          ...data,
          createdAtTimestamp: Timestamp.fromDate(new Date(data.createdAt)),
        });
      }
      await batch.commit();
      console.log(`Seeded ${SEED_PRODUCTS.length} products and ${SEED_REVIEWS.length} reviews.`);
    } catch (err) {
      seedPromise = null;
      console.warn('Catalog seed skipped or deferred:', err?.message || err);
    }
  })();
  return seedPromise;
}

async function verifyBearerToken(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return res.status(401).json({ error: 'Missing authentication token.' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    req.user = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired sign-in session. Please sign in again.' });
  }
}

function sanitizeString(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function computeCouponDiscount(couponCode, subtotal) {
  const code = sanitizeString(couponCode, 30).toUpperCase();
  if (!code) return { code: '', discount: 0 };
  if (code === 'BAZAAR10') {
    return { code, discount: Math.min(Math.round(subtotal * 0.1), 2000) };
  }
  if (code === 'SAVE500' && subtotal >= 5000) {
    return { code, discount: 500 };
  }
  return { code: '', discount: 0 };
}

function formatEstimatedDate(days) {
  const target = new Date();
  target.setDate(target.getDate() + days);
  return target.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'bazaarkart' });
});

app.get('/api/products', async (req, res) => {
  try {
    await ensureCatalogSeeded();
    const snap = await db.collection('products').get();
    const products = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    res.json({ products });
  } catch (err) {
    console.error('GET /api/products error:', err?.message || err);
    res.status(500).json({ error: 'Unable to load catalog right now.' });
  }
});

app.post('/api/orders', verifyBearerToken, async (req, res) => {
  const uid = req.user.uid;
  const body = req.body || {};
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0 || rawItems.length > 25) {
    return res.status(400).json({ error: 'Please add between 1 and 25 items to place an order.' });
  }

  const allowedPayments = new Set(['UPI', 'Card', 'Cash on Delivery']);
  const paymentMethod = allowedPayments.has(body.paymentMethod) ? body.paymentMethod : 'UPI';

  const addr = body.shippingAddress || {};
  const shippingAddress = {
    fullName: sanitizeString(addr.fullName, 80),
    phone: sanitizeString(addr.phone, 15),
    pincode: sanitizeString(addr.pincode, 6),
    line1: sanitizeString(addr.line1, 180),
    line2: sanitizeString(addr.line2, 180),
    city: sanitizeString(addr.city, 60),
    state: sanitizeString(addr.state, 60),
    label: sanitizeString(addr.label || 'Home', 20),
  };

  if (
    !shippingAddress.fullName ||
    !/^[+]?[0-9][0-9 -]{8,13}[0-9]$/.test(shippingAddress.phone) ||
    !/^[0-9]{6}$/.test(shippingAddress.pincode) ||
    !shippingAddress.line1 ||
    !shippingAddress.city ||
    !shippingAddress.state
  ) {
    return res.status(400).json({ error: 'Please provide a valid delivery address with a 6-digit pincode.' });
  }

  const requestedItems = [];
  for (const item of rawItems) {
    const productId = sanitizeString(item?.productId, 80);
    const variant = sanitizeString(item?.variant || 'Standard', 80);
    const quantity = Number.parseInt(item?.quantity, 10);
    if (!/^[a-zA-Z0-9_-]+$/.test(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      return res.status(400).json({ error: 'Invalid cart item or quantity.' });
    }
    requestedItems.push({ productId, variant, quantity });
  }

  try {
    await ensureCatalogSeeded();
    const orderRef = db.collection('orders').doc();
    const now = new Date().toISOString();
    const orderNumber = `BK${Date.now().toString().slice(-8)}${Math.floor(10 + Math.random() * 89)}`;

    const createdOrder = await db.runTransaction(async (tx) => {
      const uniqueIds = [...new Set(requestedItems.map((i) => i.productId))];
      const productSnaps = await Promise.all(
        uniqueIds.map((pid) => tx.get(db.collection('products').doc(pid)))
      );
      const productMap = new Map();
      for (const pSnap of productSnaps) {
        if (!pSnap.exists) {
          throw new Error('PRODUCT_NOT_FOUND');
        }
        productMap.set(pSnap.id, pSnap.data());
      }

      const qtyTotals = new Map();
      for (const ri of requestedItems) {
        qtyTotals.set(ri.productId, (qtyTotals.get(ri.productId) || 0) + ri.quantity);
      }

      let mrpTotal = 0;
      let subtotal = 0;
      let maxDeliveryDays = 2;
      const orderItems = [];

      for (const ri of requestedItems) {
        const prod = productMap.get(ri.productId);
        const totalForProduct = qtyTotals.get(ri.productId);
        if (typeof prod.stock !== 'number' || prod.stock < totalForProduct) {
          throw new Error(`OUT_OF_STOCK:${prod.title}`);
        }
        const unitPrice = Number(prod.price);
        const unitMrp = Number(prod.mrp);
        subtotal += unitPrice * ri.quantity;
        mrpTotal += unitMrp * ri.quantity;
        if (typeof prod.deliveryDays === 'number' && prod.deliveryDays > maxDeliveryDays) {
          maxDeliveryDays = prod.deliveryDays;
        }
        orderItems.push({
          productId: ri.productId,
          title: prod.title,
          brand: prod.brand,
          image: prod.image,
          variant: ri.variant,
          quantity: ri.quantity,
          unitPrice,
          unitMrp,
        });
      }

      for (const [pid, totalQty] of qtyTotals.entries()) {
        const prod = productMap.get(pid);
        tx.update(db.collection('products').doc(pid), {
          stock: prod.stock - totalQty,
        });
      }

      const productDiscount = Math.max(0, mrpTotal - subtotal);
      const { code: appliedCoupon, discount: couponDiscount } = computeCouponDiscount(
        body.couponCode,
        subtotal
      );
      const deliveryFee = subtotal >= 499 ? 0 : 49;
      const total = Math.max(0, subtotal - couponDiscount + deliveryFee);
      const totalSavings = productDiscount + couponDiscount + (subtotal >= 499 ? 49 : 0);

      const orderDoc = {
        ownerId: uid,
        orderNumber,
        status: 'Confirmed',
        items: orderItems,
        shippingAddress,
        paymentMethod,
        couponCode: appliedCoupon,
        mrpTotal,
        subtotal,
        productDiscount,
        couponDiscount,
        deliveryFee,
        total,
        totalSavings,
        estimatedDelivery: formatEstimatedDate(maxDeliveryDays),
        createdAt: now,
        updatedAt: now,
      };

      tx.set(orderRef, orderDoc);
      return { id: orderRef.id, ...orderDoc };
    });

    // Clear the user's cart items when ordering from cart
    if (body.clearCart !== false) {
      const cartSnap = await db.collection('carts').where('ownerId', '==', uid).get();
      if (!cartSnap.empty) {
        const batch = db.batch();
        cartSnap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
        await batch.commit();
      }
    }

    return res.status(201).json({ order: createdOrder });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'PRODUCT_NOT_FOUND') {
      return res.status(404).json({ error: 'One or more products are no longer available.' });
    }
    if (msg.startsWith('OUT_OF_STOCK:')) {
      return res.status(409).json({ error: `Insufficient stock for ${msg.slice(13)}.` });
    }
    console.error('POST /api/orders error:', msg);
    return res.status(500).json({ error: 'Could not place order right now. Please try again.' });
  }
});

app.post('/api/orders/:orderId/cancel', verifyBearerToken, async (req, res) => {
  const uid = req.user.uid;
  const orderId = sanitizeString(req.params.orderId, 128);
  if (!/^[a-zA-Z0-9_-]+$/.test(orderId)) {
    return res.status(400).json({ error: 'Invalid order ID.' });
  }

  try {
    const orderRef = db.collection('orders').doc(orderId);
    const now = new Date().toISOString();

    const updated = await db.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) {
        throw new Error('ORDER_NOT_FOUND');
      }
      const data = snap.data();
      if (data.ownerId !== uid) {
        throw new Error('FORBIDDEN');
      }
      if (data.status !== 'Confirmed') {
        throw new Error('CANNOT_CANCEL');
      }

      const items = Array.isArray(data.items) ? data.items : [];
      const qtyToRestore = new Map();
      for (const item of items) {
        if (item.productId && typeof item.quantity === 'number') {
          qtyToRestore.set(item.productId, (qtyToRestore.get(item.productId) || 0) + item.quantity);
        }
      }

      const pSnaps = await Promise.all(
        [...qtyToRestore.keys()].map((pid) => tx.get(db.collection('products').doc(pid)))
      );
      for (const pSnap of pSnaps) {
        if (pSnap.exists) {
          const curStock = Number(pSnap.data().stock || 0);
          tx.update(pSnap.ref, { stock: curStock + qtyToRestore.get(pSnap.id) });
        }
      }

      tx.update(orderRef, { status: 'Cancelled', updatedAt: now });
      return { id: snap.id, ...data, status: 'Cancelled', updatedAt: now };
    });

    return res.json({ order: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'ORDER_NOT_FOUND') return res.status(404).json({ error: 'Order not found.' });
    if (msg === 'FORBIDDEN') return res.status(403).json({ error: 'You do not have permission to cancel this order.' });
    if (msg === 'CANNOT_CANCEL') return res.status(409).json({ error: 'Only confirmed orders can be cancelled.' });
    console.error('Cancel order error:', msg);
    return res.status(500).json({ error: 'Unable to cancel order right now.' });
  }
});

const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir, { index: 'index.html' }));

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  const indexPath = path.join(distDir, 'index.html');
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  return res.status(200).send('BazaarKart API server running. Run npm run build first.');
});

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(PORT, HOST, () => {
  console.log(`BazaarKart server listening at http://localhost:${PORT}`);
  ensureCatalogSeeded();
});
