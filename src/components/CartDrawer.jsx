import React, { useState } from 'react';
import { X, Minus, Plus, ShoppingBag, Tag, Heart, Trash2 } from 'lucide-react';
import { computeCoupon, formatINR } from '../utils/format.js';

export default function CartDrawer({
  cartItems,
  productsMap,
  appliedCoupon,
  onApplyCoupon,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onMoveToWishlist,
  onCheckout,
  user,
  onSignIn,
}) {
  const [couponInput, setCouponInput] = useState(appliedCoupon || '');
  const [couponMsg, setCouponMsg] = useState('');

  const enriched = cartItems
    .map((item) => ({ ...item, product: productsMap.get(item.productId) }))
    .filter((item) => item.product);

  const mrpTotal = enriched.reduce((sum, i) => sum + i.product.mrp * i.quantity, 0);
  const subtotal = enriched.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
  const productDiscount = Math.max(0, mrpTotal - subtotal);
  const couponResult = computeCoupon(appliedCoupon, subtotal);
  const deliveryFee = subtotal === 0 || subtotal >= 499 ? 0 : 49;
  const total = Math.max(0, subtotal - couponResult.discount + deliveryFee);
  const totalSavings = productDiscount + couponResult.discount + (subtotal >= 499 ? 49 : 0);

  function handleApplyCoupon(e) {
    e.preventDefault();
    const res = computeCoupon(couponInput, subtotal);
    setCouponMsg(res.message);
    if (res.valid) {
      onApplyCoupon(res.code);
    } else {
      onApplyCoupon('');
    }
  }

  return (
    <div className="overlay drawer-mode" role="dialog" aria-modal="true" aria-label="Shopping cart" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>My Cart ({enriched.reduce((n, i) => n + i.quantity, 0)})</h2>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close cart">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {!user ? (
            <div className="empty-state">
              <ShoppingBag size={44} color="#94a3b8" style={{ margin: '0 auto' }} />
              <h3>Sign in to view your cart</h3>
              <p>Keep your saved items synced across devices and check out in seconds.</p>
              <button type="button" className="btn-blue" onClick={onSignIn}>
                Sign in with Google
              </button>
            </div>
          ) : enriched.length === 0 ? (
            <div className="empty-state">
              <ShoppingBag size={44} color="#94a3b8" style={{ margin: '0 auto' }} />
              <h3>Your cart is empty</h3>
              <p>Explore today's flash deals and add something you love.</p>
              <button type="button" className="btn-blue" onClick={onClose}>
                Continue Shopping
              </button>
            </div>
          ) : (
            <>
              {enriched.map((item) => (
                <div key={item.id} className="cart-item">
                  <img src={item.product.image} alt={item.product.title} />
                  <div className="cart-item-info">
                    <h4 className="cart-item-title">{item.product.title}</h4>
                    <div className="cart-item-variant">Variant: {item.variant}</div>
                    <div className="price-block">
                      <span className="price-now tabular" style={{ fontSize: 15 }}>
                        {formatINR(item.product.price)}
                      </span>
                      <span className="price-mrp tabular">{formatINR(item.product.mrp)}</span>
                      <span className="price-off tabular">{item.product.discountPercent}% off</span>
                    </div>
                    <div className="qty-row">
                      <div className="qty-stepper">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() => onUpdateQuantity(item, item.quantity - 1)}
                        >
                          <Minus size={12} />
                        </button>
                        <span className="tabular">{item.quantity}</span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={item.quantity >= Math.min(10, item.product.stock || 10)}
                          onClick={() => onUpdateQuantity(item, item.quantity + 1)}
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="text-link-btn"
                          onClick={() => onMoveToWishlist(item)}
                          title="Save to Wishlist"
                        >
                          <Heart size={13} style={{ verticalAlign: '-2px' }} /> Save
                        </button>
                        <button
                          type="button"
                          className="text-link-btn danger"
                          onClick={() => onRemoveItem(item.id)}
                        >
                          <Trash2 size={13} style={{ verticalAlign: '-2px' }} /> Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              <form onSubmit={handleApplyCoupon} style={{ marginTop: 12 }}>
                <label className="field-label" htmlFor="cart-coupon-input">
                  <Tag size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                  Apply Promo Code
                </label>
                <div className="coupon-row">
                  <input
                    id="cart-coupon-input"
                    type="text"
                    className="text-input"
                    placeholder="Try BAZAAR10 or SAVE500"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  />
                  <button type="submit" className="btn-blue">
                    Apply
                  </button>
                </div>
                {(couponMsg || couponResult.valid) && (
                  <div
                    style={{
                      fontSize: 12,
                      color: couponResult.valid ? 'var(--brand-green-dark)' : 'var(--danger)',
                      fontWeight: 600,
                    }}
                  >
                    {couponResult.valid ? couponResult.message : couponMsg}
                  </div>
                )}
              </form>
            </>
          )}
        </div>

        {user && enriched.length > 0 && (
          <div className="modal-foot">
            <div className="summary-row">
              <span>Price ({enriched.reduce((n, i) => n + i.quantity, 0)} items)</span>
              <span className="tabular">{formatINR(mrpTotal)}</span>
            </div>
            <div className="summary-row savings">
              <span>Discount</span>
              <span className="tabular">−{formatINR(productDiscount)}</span>
            </div>
            {couponResult.discount > 0 && (
              <div className="summary-row savings">
                <span>Coupon ({couponResult.code})</span>
                <span className="tabular">−{formatINR(couponResult.discount)}</span>
              </div>
            )}
            <div className="summary-row">
              <span>Delivery Charges</span>
              <span className="tabular" style={{ color: deliveryFee === 0 ? 'var(--brand-green)' : undefined }}>
                {deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}
              </span>
            </div>
            <div className="summary-row total">
              <span>Total Amount</span>
              <span className="tabular">{formatINR(total)}</span>
            </div>
            {totalSavings > 0 && (
              <div style={{ fontSize: 12, color: 'var(--brand-green-dark)', fontWeight: 700, marginTop: 4 }}>
                You will save {formatINR(totalSavings)} on this order
              </div>
            )}
            <button id="cart-checkout-btn" type="button" className="btn-primary-full" onClick={onCheckout}>
              PROCEED TO CHECKOUT
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
