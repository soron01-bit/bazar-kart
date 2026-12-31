import React, { useState, useEffect, useMemo, useRef } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  SlidersHorizontal,
  Truck,
  RotateCcw,
  ShieldCheck,
  CreditCard,
  X,
  Heart,
  Package,
  CheckCircle2,
  Sparkles,
  Tag,
} from 'lucide-react';
import {
  auth,
  db,
  OperationType,
  handleFirestoreError,
  signInWithGoogle,
  signOutUser,
  getStandaloneUrl,
  isEmbeddedPreview,
} from './firebase.js';
import { CATEGORIES, HERO_SLIDES } from './data/catalogSeed.js';
import { formatINR, formatShortDate, makeCartDocId } from './utils/format.js';
import Header from './components/Header.jsx';
import ProductCard from './components/ProductCard.jsx';
import ProductDetailModal from './components/ProductDetailModal.jsx';
import CartDrawer from './components/CartDrawer.jsx';
import CheckoutModal from './components/CheckoutModal.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [authNotice, setAuthNotice] = useState(null); // { message, showOpenLink, isError }

  // Public catalog data (Firestore-backed)
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [reviews, setReviews] = useState([]);

  // Private user data (Firestore-backed, strictly gated by onAuthStateChanged)
  const [cartItems, setCartItems] = useState([]);
  const [wishlistItems, setWishlistItems] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [orders, setOrders] = useState([]);

  // UI & navigation state
  const [activeView, setActiveView] = useState('home'); // 'home' | 'wishlist' | 'orders'
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [maxPrice, setMaxPrice] = useState(90000);
  const [minRating, setMinRating] = useState(0);
  const [minDiscount, setMinDiscount] = useState(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState('popular');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [heroIdx, setHeroIdx] = useState(0);
  const [pincode, setPincode] = useState('560038');
  const [pincodeModalOpen, setPincodeModalOpen] = useState(false);
  const [pincodeDraft, setPincodeDraft] = useState('560038');

  const [activeProduct, setActiveProduct] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutMode, setCheckoutMode] = useState(null); // null | { items, clearCart }
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [secondsLeft, setSecondsLeft] = useState(5 * 3600 + 42 * 60 + 19);

  const unsubsRef = useRef([]);

  function pushToast(message, type = 'info') {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }

  // Redirect 127.0.0.1 -> localhost for Google Sign-In compatibility
  useEffect(() => {
    if (window.location.hostname === '127.0.0.1') {
      window.location.replace(getStandaloneUrl());
    }
  }, []);

  // Flash deal countdown timer
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 6 * 3600));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Hero auto-advance
  useEffect(() => {
    const timer = setInterval(() => {
      setHeroIdx((i) => (i + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  // Load public catalog & reviews from Firestore (triggering idempotent server seed if empty)
  async function loadPublicCatalog() {
    setProductsLoading(true);
    try {
      const snap = await getDocs(collection(db, 'products'));
      if (!snap.empty) {
        setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } else {
        // Trigger server-side idempotent catalog seed in Firestore
        const resp = await fetch('/api/products');
        if (resp.ok) {
          const data = await resp.json();
          setProducts(data.products || []);
        }
      }
    } catch (err) {
      try {
        const resp = await fetch('/api/products');
        if (resp.ok) {
          const data = await resp.json();
          setProducts(data.products || []);
        }
      } catch {
        console.error('Failed to load catalog:', err);
      }
    } finally {
      setProductsLoading(false);
    }

    try {
      const revSnap = await getDocs(collection(db, 'reviews'));
      const list = revSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const ta = a.createdAtTimestamp?.toMillis ? a.createdAtTimestamp.toMillis() : Date.parse(a.createdAt || 0);
          const tb = b.createdAtTimestamp?.toMillis ? b.createdAtTimestamp.toMillis() : Date.parse(b.createdAt || 0);
          return tb - ta;
        });
      setReviews(list);
    } catch (err) {
      console.warn('Reviews fetch skipped:', err?.message || err);
    }
  }

  useEffect(() => {
    loadPublicCatalog();
  }, []);

  // Keep private listeners strictly gated inside onAuthStateChanged
  useEffect(() => {
    const stopAuth = onAuthStateChanged(auth, (currentUser) => {
      unsubsRef.current.forEach((fn) => fn?.());
      unsubsRef.current = [];
      setUser(currentUser);

      if (!currentUser) {
        setCartItems([]);
        setWishlistItems([]);
        setAddresses([]);
        setOrders([]);
        return;
      }

      const uid = currentUser.uid;
      setAuthNotice(null);

      const cartUnsub = onSnapshot(
        query(collection(db, 'carts'), where('ownerId', '==', uid)),
        (snap) => {
          setCartItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'carts')
      );

      const wishUnsub = onSnapshot(
        query(collection(db, 'wishlists'), where('ownerId', '==', uid)),
        (snap) => {
          setWishlistItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'wishlists')
      );

      const addrUnsub = onSnapshot(
        query(collection(db, 'addresses'), where('ownerId', '==', uid)),
        (snap) => {
          setAddresses(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'addresses')
      );

      const ordUnsub = onSnapshot(
        query(collection(db, 'orders'), where('ownerId', '==', uid)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setOrders(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      );

      unsubsRef.current = [cartUnsub, wishUnsub, addrUnsub, ordUnsub];
    });

    return () => {
      stopAuth();
      unsubsRef.current.forEach((fn) => fn?.());
      unsubsRef.current = [];
    };
  }, []);

  async function ensureSignedIn() {
    if (auth.currentUser) return auth.currentUser;
    try {
      const signedIn = await signInWithGoogle();
      if (signedIn) {
        pushToast(`Welcome, ${(signedIn.displayName || 'Shopper').split(' ')[0]}!`, 'success');
      }
      return signedIn;
    } catch (err) {
      const code = err?.code || '';
      const popupIssue =
        [
          'auth/popup-blocked',
          'auth/popup-closed-by-user',
          'auth/cancelled-popup-request',
          'auth/unauthorized-domain',
        ].includes(code) || isEmbeddedPreview();
      setAuthNotice({
        message:
          code === 'auth/unauthorized-domain'
            ? 'Sign-in domain is still propagating. Please reload in a moment or open in a standalone browser tab.'
            : 'Google Sign-In popup could not complete inside this preview.',
        showOpenLink: popupIssue,
        isError: false,
      });
      return null;
    }
  }

  async function handleSignOut() {
    try {
      await signOutUser();
      setActiveView('home');
      pushToast('Signed out successfully');
    } catch {
      pushToast('Could not sign out right now', 'error');
    }
  }

  const productsMap = useMemo(() => {
    const map = new Map();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const wishlistSet = useMemo(() => {
    return new Set(wishlistItems.map((w) => w.productId));
  }, [wishlistItems]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0),
    [cartItems]
  );

  const flashDeals = useMemo(() => products.filter((p) => p.isFlashDeal), [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (q) {
        const hay = `${p.title} ${p.brand} ${p.category} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (p.price > maxPrice) return false;
      if ((p.rating || 0) < minRating) return false;
      if ((p.discountPercent || 0) < minDiscount) return false;
      if (inStockOnly && (p.stock ?? 0) <= 0) return false;
      return true;
    });

    if (sortBy === 'price-asc') list = [...list].sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') list = [...list].sort((a, b) => b.price - a.price);
    else if (sortBy === 'rating') list = [...list].sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else if (sortBy === 'discount')
      list = [...list].sort((a, b) => (b.discountPercent || 0) - (a.discountPercent || 0));
    else list = [...list].sort((a, b) => (b.ratingCount || 0) - (a.ratingCount || 0));

    return list;
  }, [products, selectedCategory, searchQuery, maxPrice, minRating, minDiscount, inStockOnly, sortBy]);

  // Cart actions
  async function handleAddToCart(product, variant = 'Standard') {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    const docId = makeCartDocId(activeUser.uid, product.id, variant);
    const cartRef = doc(db, 'carts', docId);
    const now = new Date().toISOString();
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(cartRef);
        if (snap.exists()) {
          const curQty = Number(snap.data().quantity) || 0;
          const nextQty = Math.min(10, product.stock || 10, curQty + 1);
          tx.update(cartRef, {
            quantity: nextQty,
            updatedAt: now,
          });
        } else {
          tx.set(cartRef, {
            ownerId: activeUser.uid,
            productId: product.id,
            variant,
            quantity: 1,
            addedAt: now,
            updatedAt: now,
          });
        }
      });
      pushToast(`Added ${product.brand} to cart`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `carts/${docId}`);
    }
  }

  async function handleBuyNow(product, variant = 'Standard') {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    setActiveProduct(null);
    setCartOpen(false);
    setCheckoutMode({
      items: [{ productId: product.id, variant, quantity: 1 }],
      clearCart: false,
    });
  }

  async function handleUpdateCartQty(item, nextQty) {
    if (!auth.currentUser) return;
    if (nextQty <= 0) {
      await handleRemoveCartItem(item.id);
      return;
    }
    try {
      await updateDoc(doc(db, 'carts', item.id), {
        quantity: Math.min(10, nextQty),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `carts/${item.id}`);
    }
  }

  async function handleRemoveCartItem(itemId) {
    try {
      await deleteDoc(doc(db, 'carts', itemId));
      pushToast('Removed from cart');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `carts/${itemId}`);
    }
  }

  async function handleToggleWishlist(product) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    const wishId = `${activeUser.uid}_${product.id}`;
    const already = wishlistSet.has(product.id);
    try {
      if (already) {
        await deleteDoc(doc(db, 'wishlists', wishId));
        pushToast('Removed from wishlist');
      } else {
        await setDoc(doc(db, 'wishlists', wishId), {
          ownerId: activeUser.uid,
          productId: product.id,
          addedAt: new Date().toISOString(),
        });
        pushToast('Saved to wishlist', 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `wishlists/${wishId}`);
    }
  }

  async function handleMoveToWishlist(cartItem) {
    const product = productsMap.get(cartItem.productId);
    if (!product || !auth.currentUser) return;
    const wishId = `${auth.currentUser.uid}_${product.id}`;
    try {
      if (!wishlistSet.has(product.id)) {
        await setDoc(doc(db, 'wishlists', wishId), {
          ownerId: auth.currentUser.uid,
          productId: product.id,
          addedAt: new Date().toISOString(),
        });
      }
      await deleteDoc(doc(db, 'carts', cartItem.id));
      pushToast('Moved to wishlist');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `wishlists/${wishId}`);
    }
  }

  // Review actions (one review per user per product, deterministic ID)
  async function handleSubmitReview({ productId, rating, title, comment }) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    const reviewId = `${activeUser.uid}_${productId}`;
    const reviewRef = doc(db, 'reviews', reviewId);
    const nowIso = new Date().toISOString();
    const authorName = (activeUser.displayName || 'Verified Shopper').slice(0, 80);
    try {
      const saved = await runTransaction(db, async (tx) => {
        const snap = await tx.get(reviewRef);
        if (snap.exists()) {
          tx.update(reviewRef, {
            rating: Number(rating),
            title: title.slice(0, 120),
            comment: comment.slice(0, 1000),
          });
          return {
            ...snap.data(),
            id: reviewId,
            rating: Number(rating),
            title: title.slice(0, 120),
            comment: comment.slice(0, 1000),
          };
        }
        const docData = {
          productId,
          ownerId: activeUser.uid,
          authorName,
          rating: Number(rating),
          title: title.slice(0, 120),
          comment: comment.slice(0, 1000),
          verified: false,
          createdAt: nowIso,
          createdAtTimestamp: serverTimestamp(),
        };
        tx.set(reviewRef, docData);
        return { id: reviewId, ...docData, createdAtTimestamp: null };
      });
      setReviews((prev) => [saved, ...prev.filter((r) => r.id !== reviewId)]);
      pushToast('Thank you! Your review is live.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `reviews/${reviewId}`);
    }
  }

  async function handleDeleteReview(reviewId) {
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
      pushToast('Review deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
    }
  }

  // Address actions
  async function handleSaveAddress(addressData) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) throw new Error('Sign in required');
    const payload = {
      ownerId: activeUser.uid,
      ...addressData,
      createdAt: new Date().toISOString(),
    };
    try {
      const ref = await addDoc(collection(db, 'addresses'), payload);
      pushToast('Address saved', 'success');
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'addresses');
    }
  }

  async function handleDeleteAddress(addressId) {
    try {
      await deleteDoc(doc(db, 'addresses', addressId));
      pushToast('Address deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `addresses/${addressId}`);
    }
  }

  // Server-verified order placement
  async function handlePlaceOrder(orderPayload) {
    const activeUser = auth.currentUser;
    if (!activeUser) throw new Error('Please sign in first.');
    const token = await activeUser.getIdToken();
    const resp = await fetch('/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...orderPayload,
        clearCart: checkoutMode?.clearCart !== false,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'Could not place order.');
    }
    setCheckoutMode(null);
    setCartOpen(false);
    setAppliedCoupon('');
    setConfirmedOrder(data.order);
    pushToast(`Order ${data.order.orderNumber} confirmed!`, 'success');
    // Refresh products to reflect decremented stock
    loadPublicCatalog();
  }

  async function handleCancelOrder(orderId) {
    if (!auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      const resp = await fetch(`/api/orders/${orderId}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json();
      if (!resp.ok) {
        pushToast(data.error || 'Could not cancel order', 'error');
        return;
      }
      pushToast('Order cancelled and stock restored', 'info');
      loadPublicCatalog();
    } catch {
      pushToast('Could not cancel order right now', 'error');
    }
  }

  function resetFilters() {
    setSelectedCategory('All');
    setSearchQuery('');
    setMaxPrice(90000);
    setMinRating(0);
    setMinDiscount(0);
    setInStockOnly(false);
    setSortBy('popular');
  }

  const hh = String(Math.floor(secondsLeft / 3600)).padStart(2, '0');
  const mm = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const currentSlide = HERO_SLIDES[heroIdx];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Header
        user={user}
        activeView={activeView}
        onNavigate={setActiveView}
        pincode={pincode}
        onOpenPincode={() => {
          setPincodeDraft(pincode);
          setPincodeModalOpen(true);
        }}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        products={products}
        onSelectProduct={setActiveProduct}
        cartCount={cartCount}
        wishlistCount={wishlistItems.length}
        onOpenCart={() => setCartOpen(true)}
        onSignIn={ensureSignedIn}
        onSignOut={handleSignOut}
      />

      {/* Category Strip */}
      <div className="category-bar">
        <div className="container category-strip">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`cat-chip ${activeView === 'home' && selectedCategory === cat.id ? 'active' : ''}`}
              onClick={() => {
                setSelectedCategory(cat.id);
                setActiveView('home');
                const el = document.getElementById('catalog-section');
                if (cat.id !== 'All' && el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
            >
              <img src={cat.image} alt={cat.label} className="cat-thumb" />
              <span className="cat-label">{cat.label}</span>
            </button>
          ))}
        </div>
      </div>

      <main className="container" style={{ flex: 1 }}>
        {authNotice && (
          <div className={`inline-alert ${authNotice.isError ? 'error' : ''}`} role="alert">
            <span>{authNotice.message}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {authNotice.showOpenLink && (
                <a href={getStandaloneUrl()} target="_blank" rel="noopener noreferrer">
                  Open in Browser to Sign In
                </a>
              )}
              <button
                type="button"
                className="icon-close-btn"
                style={{ width: 26, height: 26 }}
                onClick={() => setAuthNotice(null)}
                aria-label="Dismiss notice"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* ==================== HOME VIEW ==================== */}
        {activeView === 'home' && (
          <>
            {/* Hero Carousel */}
            <section className="hero-section" aria-label="Featured promotions">
              <div className={`hero-card ${currentSlide.theme}`}>
                <img src={currentSlide.image} alt={currentSlide.title} className="hero-bg" />
                <div className="hero-scrim" />
                <div className="hero-content">
                  <div className="hero-kicker">{currentSlide.kicker}</div>
                  <h1 className="hero-title">{currentSlide.title}</h1>
                  <p className="hero-subtitle">{currentSlide.subtitle}</p>
                  <div className="hero-cta-row">
                    <button
                      type="button"
                      className="btn-hero"
                      onClick={() => {
                        setSelectedCategory(currentSlide.category);
                        document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                    >
                      {currentSlide.cta} <ChevronRight size={17} />
                    </button>
                    <button
                      type="button"
                      className="hero-coupon-btn"
                      onClick={() => {
                        setAppliedCoupon(currentSlide.coupon);
                        pushToast(`Coupon ${currentSlide.coupon} ready for your cart!`, 'success');
                      }}
                    >
                      Use code <strong>{currentSlide.coupon}</strong>
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  className="hero-arrow prev"
                  aria-label="Previous banner"
                  onClick={() => setHeroIdx((i) => (i - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  className="hero-arrow next"
                  aria-label="Next banner"
                  onClick={() => setHeroIdx((i) => (i + 1) % HERO_SLIDES.length)}
                >
                  <ChevronRight size={20} />
                </button>
                <div className="hero-dots">
                  {HERO_SLIDES.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`Slide ${idx + 1}`}
                      className={`hero-dot ${idx === heroIdx ? 'active' : ''}`}
                      onClick={() => setHeroIdx(idx)}
                    />
                  ))}
                </div>
              </div>
            </section>

            {/* Trust Strip */}
            <section className="trust-strip" aria-label="Shopping benefits">
              <div className="trust-item">
                <div className="trust-icon"><Truck size={18} /></div>
                <div>
                  <div className="trust-title">Free Express Delivery</div>
                  <div className="trust-sub">On all orders above ₹499</div>
                </div>
              </div>
              <div className="trust-item">
                <div className="trust-icon"><RotateCcw size={18} /></div>
                <div>
                  <div className="trust-title">10-Day Easy Returns</div>
                  <div className="trust-sub">Hassle-free doorstep pickup</div>
                </div>
              </div>
              <div className="trust-item">
                <div className="trust-icon"><ShieldCheck size={18} /></div>
                <div>
                  <div className="trust-title">100% Genuine Products</div>
                  <div className="trust-sub">Verified sellers &amp; warranty</div>
                </div>
              </div>
              <div className="trust-item">
                <div className="trust-icon"><CreditCard size={18} /></div>
                <div>
                  <div className="trust-title">UPI, Card &amp; COD</div>
                  <div className="trust-sub">Flexible checkout options</div>
                </div>
              </div>
            </section>

            {/* Flash Deals Rail */}
            {flashDeals.length > 0 && selectedCategory === 'All' && !searchQuery && (
              <section className="section-card" aria-label="Flash deals of the day">
                <div className="section-head">
                  <div className="section-title-group">
                    <h2 className="section-title">Deals of the Day</h2>
                    <span className="countdown-box tabular">
                      <Clock size={14} /> Ends in {hh}:{mm}:{ss}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      setSortBy('discount');
                      document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                  >
                    View Top Discounts
                  </button>
                </div>
                <div className="deals-rail">
                  {flashDeals.map((item) => (
                    <div
                      key={item.id}
                      className="deal-mini-card"
                      onClick={() => setActiveProduct(item)}
                    >
                      <div className="deal-mini-img-wrap">
                        <span className="discount-tag tabular">{item.discountPercent}% OFF</span>
                        <img src={item.image} alt={item.title} />
                      </div>
                      <div className="deal-mini-title">{item.title}</div>
                      <div className="deal-mini-price-row">
                        <span className="price-now tabular">{formatINR(item.price)}</span>
                        <span className="price-mrp tabular">{formatINR(item.mrp)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Catalog with Faceted Filters */}
            <section id="catalog-section" className="catalog-layout">
              <aside className={`filters-panel ${mobileFiltersOpen ? 'open-mobile' : ''}`}>
                <div className="filters-head">
                  <h2><SlidersHorizontal size={15} /> Filters</h2>
                  <button type="button" className="clear-filters-btn" onClick={resetFilters}>
                    Clear all
                  </button>
                </div>

                <div className="filter-group">
                  <h3 className="filter-group-title">Category</h3>
                  <div className="filter-cat-list">
                    {CATEGORIES.map((c) => {
                      const count =
                        c.id === 'All'
                          ? products.length
                          : products.filter((p) => p.category === c.id).length;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className={`filter-cat-btn ${selectedCategory === c.id ? 'active' : ''}`}
                          onClick={() => setSelectedCategory(c.id)}
                        >
                          <span>{c.label}</span>
                          <span className="tabular" style={{ opacity: 0.65 }}>{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="filter-group">
                  <h3 className="filter-group-title">Max Price</h3>
                  <input
                    type="range"
                    className="price-range-input"
                    min={2000}
                    max={90000}
                    step={1000}
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(Number(e.target.value))}
                  />
                  <div className="price-range-labels tabular">
                    <span>₹2,000</span>
                    <strong>Up to {formatINR(maxPrice)}</strong>
                  </div>
                </div>

                <div className="filter-group">
                  <h3 className="filter-group-title">Customer Rating</h3>
                  {[4.5, 4, 0].map((r) => (
                    <label key={r} className="filter-check">
                      <input
                        type="radio"
                        name="min-rating"
                        checked={minRating === r}
                        onChange={() => setMinRating(r)}
                      />
                      <span>{r === 0 ? 'All ratings' : `${r}★ & above`}</span>
                    </label>
                  ))}
                </div>

                <div className="filter-group">
                  <h3 className="filter-group-title">Discount</h3>
                  {[40, 20, 0].map((d) => (
                    <label key={d} className="filter-check">
                      <input
                        type="radio"
                        name="min-discount"
                        checked={minDiscount === d}
                        onChange={() => setMinDiscount(d)}
                      />
                      <span>{d === 0 ? 'Any discount' : `${d}% or more`}</span>
                    </label>
                  ))}
                </div>

                <div className="filter-group">
                  <label className="filter-check" style={{ fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => setInStockOnly(e.target.checked)}
                    />
                    <span>Exclude Out of Stock</span>
                  </label>
                </div>
              </aside>

              <div className="catalog-main">
                <div className="catalog-toolbar">
                  <div className="catalog-heading-row">
                    <h2>
                      {searchQuery.trim()
                        ? `Results for "${searchQuery.trim()}"`
                        : selectedCategory === 'All'
                        ? 'All Products'
                        : selectedCategory}
                    </h2>
                    <span className="catalog-count tabular">
                      Showing {filteredProducts.length} of {products.length} items
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="mobile-filter-btn"
                      onClick={() => setMobileFiltersOpen((o) => !o)}
                    >
                      <SlidersHorizontal size={14} /> Filters
                    </button>
                    <div className="sort-bar">
                      <span className="sort-label">Sort By</span>
                      {[
                        { id: 'popular', label: 'Popularity' },
                        { id: 'price-asc', label: 'Price -- Low to High' },
                        { id: 'price-desc', label: 'Price -- High to Low' },
                        { id: 'rating', label: 'Rating' },
                        { id: 'discount', label: 'Discount' },
                      ].map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className={`sort-pill ${sortBy === s.id ? 'active' : ''}`}
                          onClick={() => setSortBy(s.id)}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {productsLoading ? (
                  <div className="empty-state">
                    <Sparkles size={32} color="#2874f0" style={{ margin: '0 auto' }} />
                    <h3>Loading BazaarKart catalog...</h3>
                    <p>Fetching today's best deals for you.</p>
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <div className="empty-state">
                    <h3>No products match your filters</h3>
                    <p>Try broadening your search query or adjusting the price slider.</p>
                    <button type="button" className="btn-blue" onClick={resetFilters}>
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="product-grid">
                    {filteredProducts.map((p) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        pincode={pincode}
                        isWishlisted={wishlistSet.has(p.id)}
                        onOpenDetail={setActiveProduct}
                        onToggleWishlist={handleToggleWishlist}
                        onAddToCart={handleAddToCart}
                        onBuyNow={handleBuyNow}
                      />
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {/* ==================== WISHLIST VIEW ==================== */}
        {activeView === 'wishlist' && (
          <section>
            <div className="view-header-card">
              <h1>My Wishlist ({wishlistItems.length})</h1>
              <button type="button" className="btn-blue" onClick={() => setActiveView('home')}>
                Continue Shopping
              </button>
            </div>
            {!user ? (
              <div className="section-card empty-state">
                <Heart size={42} color="#94a3b8" style={{ margin: '0 auto' }} />
                <h3>Sign in to see your saved wishlist</h3>
                <p>Keep track of price drops and favorite finds in one place.</p>
                <button type="button" className="btn-blue" onClick={ensureSignedIn}>
                  Sign in with Google
                </button>
              </div>
            ) : wishlistItems.length === 0 ? (
              <div className="section-card empty-state">
                <Heart size={42} color="#94a3b8" style={{ margin: '0 auto' }} />
                <h3>Your wishlist is empty</h3>
                <p>Tap the heart icon on any product to save it here for later.</p>
                <button type="button" className="btn-blue" onClick={() => setActiveView('home')}>
                  Explore Deals
                </button>
              </div>
            ) : (
              <div className="section-card">
                <div className="product-grid">
                  {wishlistItems
                    .map((w) => productsMap.get(w.productId))
                    .filter(Boolean)
                    .map((p) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        pincode={pincode}
                        isWishlisted
                        onOpenDetail={setActiveProduct}
                        onToggleWishlist={handleToggleWishlist}
                        onAddToCart={handleAddToCart}
                        onBuyNow={handleBuyNow}
                      />
                    ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ==================== ORDERS VIEW ==================== */}
        {activeView === 'orders' && (
          <section>
            <div className="view-header-card">
              <h1>My Orders ({orders.length})</h1>
              <button type="button" className="btn-blue" onClick={() => setActiveView('home')}>
                Shop More Deals
              </button>
            </div>
            {!user ? (
              <div className="section-card empty-state">
                <Package size={42} color="#94a3b8" style={{ margin: '0 auto' }} />
                <h3>Sign in to view your orders</h3>
                <p>Track deliveries, download summaries, or manage recent purchases.</p>
                <button type="button" className="btn-blue" onClick={ensureSignedIn}>
                  Sign in with Google
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="section-card empty-state">
                <Package size={42} color="#94a3b8" style={{ margin: '0 auto' }} />
                <h3>No orders placed yet</h3>
                <p>Your confirmed orders and delivery estimates will appear here.</p>
                <button type="button" className="btn-blue" onClick={() => setActiveView('home')}>
                  Start Shopping
                </button>
              </div>
            ) : (
              orders.map((order) => (
                <article key={order.id} className="order-card">
                  <div className="order-head">
                    <div>
                      <strong>Order #{order.orderNumber}</strong> · Placed {formatShortDate(order.createdAt)}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span
                        className={`status-badge ${order.status === 'Cancelled' ? 'cancelled' : 'confirmed'}`}
                      >
                        {order.status}
                      </span>
                      <strong className="tabular">{formatINR(order.total)}</strong>
                    </div>
                  </div>
                  {(order.items || []).map((item, idx) => (
                    <div key={`${item.productId}-${idx}`} className="order-item-row">
                      <img src={item.image} alt={item.title} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{item.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {item.variant} · Qty {item.quantity}
                        </div>
                      </div>
                      <div className="tabular" style={{ fontWeight: 700 }}>
                        {formatINR(item.unitPrice * item.quantity)}
                      </div>
                    </div>
                  ))}
                  <div className="order-foot">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {order.status === 'Cancelled'
                        ? 'Order cancelled'
                        : `Expected delivery: ${order.estimatedDelivery}`} ·{' '}
                      {order.shippingAddress?.city}, {order.shippingAddress?.pincode} · {order.paymentMethod}
                    </span>
                    {order.status === 'Confirmed' && (
                      <button
                        type="button"
                        className="text-link-btn danger"
                        onClick={() => handleCancelOrder(order.id)}
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                </article>
              ))
            )}
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div className="footer-col">
              <div className="brand-wordmark" style={{ color: '#fff', marginBottom: 8 }}>BazaarKart</div>
              <p style={{ color: '#aebbd1', lineHeight: 1.55 }}>
                Your everyday destination for flagship electronics, running shoes, minimalist apparel,
                cameras, and kitchen upgrades — delivered fast across India with transparent pricing.
              </p>
            </div>
            <div className="footer-col">
              <h4>Shop Categories</h4>
              <button type="button" onClick={() => { setSelectedCategory('Mobiles'); setActiveView('home'); window.scrollTo(0, 0); }}>Mobiles &amp; 5G</button>
              <button type="button" onClick={() => { setSelectedCategory('Laptops'); setActiveView('home'); window.scrollTo(0, 0); }}>Laptops &amp; Ultrabooks</button>
              <button type="button" onClick={() => { setSelectedCategory('Audio'); setActiveView('home'); window.scrollTo(0, 0); }}>Headphones &amp; Audio</button>
              <button type="button" onClick={() => { setSelectedCategory('Fashion'); setActiveView('home'); window.scrollTo(0, 0); }}>Fashion &amp; Footwear</button>
            </div>
            <div className="footer-col">
              <h4>Customer Care</h4>
              <button type="button" onClick={() => setActiveView('orders')}>Track My Order</button>
              <button type="button" onClick={() => setActiveView('wishlist')}>Saved Wishlist</button>
              <button type="button" onClick={() => setCartOpen(true)}>Shopping Cart</button>
              <button type="button" onClick={() => setPincodeModalOpen(true)}>Check Pincode</button>
            </div>
            <div className="footer-col">
              <h4>Promo Codes</h4>
              <p><Tag size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} /><strong>BAZAAR10</strong> — 10% off up to ₹2,000</p>
              <p><Tag size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} /><strong>SAVE500</strong> — ₹500 off above ₹5,000</p>
              <p style={{ marginTop: 8, color: '#93a4bf' }}>Free delivery on orders ₹499+</p>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© {new Date().getFullYear()} BazaarKart Retail. All rights reserved.</span>
            <span>Demo storefront · Safe simulated checkout</span>
          </div>
        </div>
      </footer>

      {/* Pincode Modal */}
      {pincodeModalOpen && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Set delivery pincode" onClick={() => setPincodeModalOpen(false)}>
          <div className="modal-panel narrow" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Choose your delivery location</h3>
              <button type="button" className="icon-close-btn" onClick={() => setPincodeModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ marginTop: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
                Enter your 6-digit Indian pincode to check accurate delivery estimates and Cash on Delivery availability.
              </p>
              <form
                style={{ display: 'flex', gap: 8 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (/^\d{6}$/.test(pincodeDraft)) {
                    setPincode(pincodeDraft);
                    setPincodeModalOpen(false);
                    pushToast(`Delivery pincode updated to ${pincodeDraft}`, 'success');
                  }
                }}
              >
                <input
                  className="text-input"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="e.g. 560038"
                  value={pincodeDraft}
                  onChange={(e) => setPincodeDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <button type="submit" className="btn-blue" disabled={pincodeDraft.length !== 6}>
                  Apply
                </button>
              </form>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                {[
                  { city: 'Bengaluru', pin: '560038' },
                  { city: 'Mumbai', pin: '400001' },
                  { city: 'New Delhi', pin: '110001' },
                  { city: 'Hyderabad', pin: '500081' },
                ].map((c) => (
                  <button
                    key={c.pin}
                    type="button"
                    className="variant-chip"
                    onClick={() => {
                      setPincode(c.pin);
                      setPincodeModalOpen(false);
                      pushToast(`Delivering to ${c.city} (${c.pin})`, 'success');
                    }}
                  >
                    {c.city} · {c.pin}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Product Detail Modal */}
      {activeProduct && (
        <ProductDetailModal
          product={productsMap.get(activeProduct.id) || activeProduct}
          user={user}
          pincode={pincode}
          onUpdatePincode={(pin) => {
            setPincode(pin);
            pushToast(`Delivery updated for ${pin}`);
          }}
          isWishlisted={wishlistSet.has(activeProduct.id)}
          reviews={reviews}
          onClose={() => setActiveProduct(null)}
          onToggleWishlist={handleToggleWishlist}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
          onSubmitReview={handleSubmitReview}
          onDeleteReview={handleDeleteReview}
        />
      )}

      {/* Cart Drawer */}
      {cartOpen && (
        <CartDrawer
          cartItems={cartItems}
          productsMap={productsMap}
          appliedCoupon={appliedCoupon}
          onApplyCoupon={setAppliedCoupon}
          onClose={() => setCartOpen(false)}
          onUpdateQuantity={handleUpdateCartQty}
          onRemoveItem={handleRemoveCartItem}
          onMoveToWishlist={handleMoveToWishlist}
          user={user}
          onSignIn={ensureSignedIn}
          onCheckout={() => {
            setCartOpen(false);
            setCheckoutMode({
              items: cartItems.map((i) => ({
                productId: i.productId,
                variant: i.variant,
                quantity: i.quantity,
              })),
              clearCart: true,
            });
          }}
        />
      )}

      {/* Checkout Modal */}
      {checkoutMode && user && (
        <CheckoutModal
          items={checkoutMode.items}
          productsMap={productsMap}
          addresses={addresses}
          pincode={pincode}
          couponCode={appliedCoupon}
          user={user}
          onClose={() => setCheckoutMode(null)}
          onSaveAddress={handleSaveAddress}
          onDeleteAddress={handleDeleteAddress}
          onPlaceOrder={handlePlaceOrder}
        />
      )}

      {/* Order Confirmation Modal */}
      {confirmedOrder && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Order confirmed" onClick={() => setConfirmedOrder(null)}>
          <div className="modal-panel narrow" onClick={(e) => e.stopPropagation()}>
            <div className="modal-body" style={{ textAlign: 'center', padding: '32px 24px' }}>
              <CheckCircle2 size={54} color="#26a541" style={{ margin: '0 auto 12px' }} />
              <h2 style={{ fontFamily: 'var(--font-display)', margin: '0 0 6px' }}>Order Confirmed!</h2>
              <p style={{ color: 'var(--text-secondary)', margin: '0 0 14px', fontSize: 13.5 }}>
                Order <strong>#{confirmedOrder.orderNumber}</strong> for{' '}
                <strong className="tabular">{formatINR(confirmedOrder.total)}</strong> has been placed.
                Estimated delivery: <strong>{confirmedOrder.estimatedDelivery}</strong>.
              </p>
              {confirmedOrder.totalSavings > 0 && (
                <div style={{ background: '#e8f5e9', color: '#1b5e20', padding: '8px 12px', borderRadius: 8, fontSize: 13, fontWeight: 700, marginBottom: 18 }}>
                  You saved {formatINR(confirmedOrder.totalSavings)} on this order!
                </div>
              )}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn-blue"
                  onClick={() => {
                    setConfirmedOrder(null);
                    setActiveView('orders');
                  }}
                >
                  View My Orders
                </button>
                <button
                  type="button"
                  className="variant-chip"
                  onClick={() => setConfirmedOrder(null)}
                >
                  Continue Shopping
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="toast-container" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
