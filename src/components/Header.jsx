import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  ShoppingCart,
  Heart,
  MapPin,
  Package,
  LogOut,
  X,
  ChevronDown,
  Sparkles,
  User,
} from 'lucide-react';
import { CATEGORIES } from '../data/catalogSeed.js';
import { formatINR } from '../utils/format.js';

export default function Header({
  user,
  activeView,
  onNavigate,
  pincode,
  onOpenPincode,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  products,
  onSelectProduct,
  cartCount,
  wishlistCount,
  onOpenCart,
  onSignIn,
  onSignOut,
}) {
  const [searchFocused, setSearchFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const searchRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const trimmed = searchQuery.trim().toLowerCase();
  const suggestions = trimmed
    ? products
        .filter(
          (p) =>
            p.title.toLowerCase().includes(trimmed) ||
            p.brand.toLowerCase().includes(trimmed) ||
            p.category.toLowerCase().includes(trimmed)
        )
        .slice(0, 6)
    : [];

  function handleSubmit(e) {
    e.preventDefault();
    setSearchFocused(false);
    onNavigate('home');
    const el = document.getElementById('catalog-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <header className="site-header">
      <div className="container header-inner">
        <button
          id="brand-home-btn"
          type="button"
          className="brand-btn"
          onClick={() => {
            onNavigate('home');
            onSelectCategory('All');
            onSearchChange('');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <span className="brand-wordmark">BazaarKart</span>
          <span className="brand-sub">
            Explore <span>Plus</span> <Sparkles size={10} color="#ffe500" />
          </span>
        </button>

        <button
          id="header-pincode-btn"
          type="button"
          className="pincode-btn"
          onClick={onOpenPincode}
          aria-label="Change delivery pincode"
        >
          <MapPin size={16} />
          <span className="pincode-text">
            <span className="pincode-label">Deliver to</span>
            <span className="pincode-value tabular">{pincode}</span>
          </span>
        </button>

        <div className="search-wrap" ref={searchRef}>
          <form className="search-box" onSubmit={handleSubmit}>
            <select
              id="header-category-select"
              aria-label="Filter category"
              className="search-cat-select"
              value={selectedCategory}
              onChange={(e) => {
                onSelectCategory(e.target.value);
                onNavigate('home');
              }}
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id === 'All' ? 'All' : c.label}
                </option>
              ))}
            </select>
            <input
              id="header-search-input"
              type="search"
              className="search-input"
              placeholder="Search for mobiles, laptops, sneakers, coffee makers..."
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (activeView !== 'home') onNavigate('home');
              }}
              onFocus={() => setSearchFocused(true)}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear"
                aria-label="Clear search"
                onClick={() => onSearchChange('')}
              >
                <X size={16} />
              </button>
            )}
            <button id="header-search-submit" type="submit" className="search-submit" aria-label="Search">
              <Search size={18} />
            </button>
          </form>

          {searchFocused && trimmed && suggestions.length > 0 && (
            <div className="search-dropdown" role="listbox">
              {suggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="search-suggestion"
                  onClick={() => {
                    setSearchFocused(false);
                    onSelectProduct(item);
                  }}
                >
                  <img src={item.image} alt={item.title} />
                  <div className="search-sug-info">
                    <div className="search-sug-title">{item.title}</div>
                    <div className="search-sug-meta">
                      {item.brand} · {item.category}
                    </div>
                  </div>
                  <span className="search-sug-price tabular">{formatINR(item.price)}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <nav className="header-actions" aria-label="Account and cart navigation">
          {!user ? (
            <button id="header-signin-btn" type="button" className="nav-login-btn" onClick={onSignIn}>
              Sign in with Google
            </button>
          ) : (
            <div className="user-menu-wrap" ref={menuRef}>
              <button
                id="header-user-menu-btn"
                type="button"
                className="nav-action-btn"
                onClick={() => setMenuOpen((o) => !o)}
              >
                {user.photoURL ? (
                  <img src={user.photoURL} alt={user.displayName || 'User'} className="user-avatar-sm" />
                ) : (
                  <User size={18} />
                )}
                <span className="nav-action-label">
                  {(user.displayName || 'Account').split(' ')[0]}
                </span>
                <ChevronDown size={14} />
              </button>
              {menuOpen && (
                <div className="user-dropdown">
                  <div className="user-dd-head">
                    <div className="user-dd-name">{user.displayName || 'BazaarKart Shopper'}</div>
                    <div className="user-dd-email">{user.email}</div>
                  </div>
                  <button
                    type="button"
                    className="user-dd-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate('orders');
                    }}
                  >
                    <Package size={16} /> My Orders
                  </button>
                  <button
                    type="button"
                    className="user-dd-item"
                    onClick={() => {
                      setMenuOpen(false);
                      onNavigate('wishlist');
                    }}
                  >
                    <Heart size={16} /> Wishlist ({wishlistCount})
                  </button>
                  <button
                    type="button"
                    className="user-dd-item danger"
                    onClick={() => {
                      setMenuOpen(false);
                      onSignOut();
                    }}
                  >
                    <LogOut size={16} /> Sign Out
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            id="header-wishlist-btn"
            type="button"
            className={`nav-action-btn ${activeView === 'wishlist' ? 'active' : ''}`}
            onClick={() => onNavigate('wishlist')}
            aria-label="Wishlist"
          >
            <Heart size={18} />
            {wishlistCount > 0 && <span className="badge-count tabular">{wishlistCount}</span>}
            <span className="nav-action-label">Wishlist</span>
          </button>

          <button
            id="header-orders-btn"
            type="button"
            className={`nav-action-btn ${activeView === 'orders' ? 'active' : ''}`}
            onClick={() => onNavigate('orders')}
            aria-label="My Orders"
          >
            <Package size={18} />
            <span className="nav-action-label">Orders</span>
          </button>

          <button
            id="header-cart-btn"
            type="button"
            className="nav-action-btn"
            onClick={onOpenCart}
            aria-label="Open shopping cart"
          >
            <ShoppingCart size={18} />
            {cartCount > 0 && <span className="badge-count tabular">{cartCount}</span>}
            <span className="nav-action-label">Cart</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
