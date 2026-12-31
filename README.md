# BazaarKart

A full-stack e-commerce marketplace web application inspired by Flipkart and Amazon, featuring INR (₹) pricing, flash deals, live search autocomplete, faceted filtering, product reviews, shopping cart, promo codes, saved addresses, and order tracking.

**Live Demo:** https://bazaarkart-yaautvlukq-de.a.run.app

## Features

- **Marketplace Storefront**: Sticky royal-blue header with category-scoped search autocomplete, pincode delivery estimator, promotional hero carousel, and Deals of the Day countdown rail.
- **Catalog & Faceted Filtering**: Browse across Mobiles, Laptops, Audio, Watches, Fashion, Cameras, Home & Kitchen, and Travel & Bags with max-price slider, rating/discount filters, in-stock toggle, and 5 sort modes.
- **Product Detail View**: Variant selector, promo offers, pincode delivery ETA checker, highlights & specs table, and customer reviews (one review per user per product, server-timestamp sorted).
- **Shopping Cart & Wishlist**: Persistent cart drawer with transactional quantity steppers, Move to Wishlist, savings breakdown, and promo codes:
  - `BAZAAR10` — 10% instant off (up to ₹2,000)
  - `SAVE500` — Flat ₹500 off on orders of ₹5,000 or more
- **Secure Checkout & Orders**: Saved delivery addresses, demo payment selection (UPI, Card, Cash on Delivery), server-verified transactional order creation (`POST /api/orders`), order history tracking, and cancellation with stock restoration (`POST /api/orders/:orderId/cancel`).
- **Authentication & Data Protection**: Google Sign-In via Firebase Auth and strict owner-scoped security rules (`firestore.rules`).

## Tech Stack

- **Frontend**: React 19, Vite 7, Vanilla CSS, Lucide Icons, Firebase Web SDK
- **Backend**: Node.js, Express 5, Firebase Admin SDK
- **Database & Auth**: Cloud Firestore (`bazaarkart-db`) & Firebase Authentication
- **Hosting**: Google Cloud Run

## Local Development

```bash
# Install dependencies (using bun or npm)
bun install

# Start Vite dev server (proxies /api to port 8080)
bun run dev

# Build for production
bun run build

# Run production Express server (serves dist/ + /api routes)
node server.js
```

> **Note:** Backend routes (`/api/orders`, `/api/products`) use Firebase Admin Application Default Credentials (`GOOGLE_APPLICATION_CREDENTIALS` or Cloud Run runtime service account) to access Firestore and verify ID tokens.

## Security Rules

Firestore access controls are defined in [`firestore.rules`](./firestore.rules) and aligned with [`firebase-blueprint.json`](./firebase-blueprint.json):
- `products` and `orders`: server-write-only (`allow write: if false`).
- `carts`, `wishlists`, `addresses`, and `orders`: strictly owner-scoped with UID-bound document IDs.
- `reviews`: public read; authenticated users can create/update/delete only their own review per product with server-verified timestamps.