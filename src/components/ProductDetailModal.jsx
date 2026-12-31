import React, { useState, useEffect } from 'react';
import {
  X,
  Star,
  Heart,
  ShieldCheck,
  Tag,
  Truck,
  ShoppingCart,
  Zap,
  Trash2,
  CheckCircle2,
} from 'lucide-react';
import { formatINR, formatShortDate, getDeliveryEstimate } from '../utils/format.js';

export default function ProductDetailModal({
  product,
  user,
  pincode,
  onUpdatePincode,
  isWishlisted,
  reviews,
  onClose,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
  onSubmitReview,
  onDeleteReview,
}) {
  const [selectedVariant, setSelectedVariant] = useState(
    product.variants?.[0] || 'Standard'
  );
  const [pinInput, setPinInput] = useState(pincode);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setSelectedVariant(product.variants?.[0] || 'Standard');
  }, [product]);

  useEffect(() => {
    setPinInput(pincode);
  }, [pincode]);

  const estimate = getDeliveryEstimate(pincode, product.deliveryDays || 2);
  const outOfStock = (product.stock ?? 0) <= 0;
  const productReviews = reviews.filter((r) => r.productId === product.id);

  async function handleReviewSubmit(e) {
    e.preventDefault();
    if (!reviewTitle.trim() || !reviewComment.trim()) return;
    setSubmitting(true);
    try {
      await onSubmitReview({
        productId: product.id,
        rating: reviewRating,
        title: reviewTitle.trim(),
        comment: reviewComment.trim(),
      });
      setReviewTitle('');
      setReviewComment('');
      setReviewRating(5);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={product.title} onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{product.category} › {product.brand}</h3>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close product details">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="pdp-grid">
            <div>
              <div className="pdp-img-box" style={{ position: 'relative' }}>
                {product.discountPercent > 0 && (
                  <span className="discount-tag tabular">{product.discountPercent}% OFF</span>
                )}
                <button
                  type="button"
                  aria-label="Toggle wishlist"
                  className={`wish-icon-btn ${isWishlisted ? 'saved' : ''}`}
                  onClick={() => onToggleWishlist(product)}
                >
                  <Heart size={18} fill={isWishlisted ? '#e11d48' : 'none'} />
                </button>
                <img src={product.image} alt={product.title} />
              </div>

              <div className="pdp-actions">
                <button
                  id="pdp-add-cart-btn"
                  type="button"
                  className="btn-pdp-cart"
                  disabled={outOfStock}
                  onClick={() => onAddToCart(product, selectedVariant)}
                >
                  <ShoppingCart size={18} /> ADD TO CART
                </button>
                <button
                  id="pdp-buy-now-btn"
                  type="button"
                  className="btn-pdp-buy"
                  disabled={outOfStock}
                  onClick={() => onBuyNow(product, selectedVariant)}
                >
                  <Zap size={18} /> BUY NOW
                </button>
              </div>
            </div>

            <div>
              <div className="product-brand-row">
                <span className="product-brand">{product.brand}</span>
                {product.assured && (
                  <span className="assured-badge">
                    <ShieldCheck size={12} /> BazaarKart Assured
                  </span>
                )}
              </div>

              <h1 className="pdp-title">{product.title}</h1>

              <div className="rating-row" style={{ marginBottom: 10 }}>
                <span className="rating-pill tabular">
                  {Number(product.rating || 4.5).toFixed(1)} <Star size={11} fill="#fff" />
                </span>
                <span className="rating-count tabular">
                  {Number(product.ratingCount || 0).toLocaleString('en-IN')} Ratings &amp; {productReviews.length} Reviews
                </span>
              </div>

              <div className="price-block" style={{ marginBottom: 6 }}>
                <span className="pdp-price-now tabular">{formatINR(product.price)}</span>
                <span className="price-mrp tabular" style={{ fontSize: 16 }}>
                  {formatINR(product.mrp)}
                </span>
                <span className="price-off tabular" style={{ fontSize: 15 }}>
                  {product.discountPercent}% off
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
                Inclusive of all taxes · Sold by <strong>{product.seller || 'RetailNet India'}</strong>
                {outOfStock ? ' · Out of Stock' : ` · ${product.stock} in stock`}
              </div>

              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: '0 0 14px' }}>
                {product.description}
              </p>

              {product.variants?.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <span className="field-label">Select Variant</span>
                  <div className="pdp-variants">
                    {product.variants.map((v) => (
                      <button
                        key={v}
                        type="button"
                        className={`variant-chip ${selectedVariant === v ? 'active' : ''}`}
                        onClick={() => setSelectedVariant(v)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pdp-offers">
                <div className="pdp-offer-item">
                  <Tag size={15} />
                  <span>
                    <strong>Bank Offer:</strong> Use code <strong>BAZAAR10</strong> for 10% instant off (up to ₹2,000)
                  </span>
                </div>
                <div className="pdp-offer-item">
                  <Tag size={15} />
                  <span>
                    <strong>Flat Discount:</strong> Use code <strong>SAVE500</strong> on orders of ₹5,000 and above
                  </span>
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <span className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Truck size={14} /> Check Delivery Availability
                </span>
                <form
                  className="pdp-pincode-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (/^\d{6}$/.test(pinInput)) {
                      onUpdatePincode(pinInput);
                    }
                  }}
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit pincode"
                  />
                  <button type="submit" className="btn-blue">
                    Check
                  </button>
                </form>
                {estimate && (
                  <div style={{ marginTop: 6, fontSize: 12.5, color: 'var(--brand-green-dark)', fontWeight: 600 }}>
                    FREE Delivery {estimate.label} · {estimate.codAvailable ? 'Cash on Delivery available' : 'Prepaid only'}
                  </div>
                )}
              </div>

              {product.highlights?.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <span className="field-label">Highlights</span>
                  <ul className="pdp-highlights">
                    {product.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                </div>
              )}

              {product.specs && Object.keys(product.specs).length > 0 && (
                <div>
                  <span className="field-label">Specifications</span>
                  <table className="specs-table">
                    <tbody>
                      {Object.entries(product.specs).map(([k, v]) => (
                        <tr key={k}>
                          <td>{k}</td>
                          <td>{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <section className="reviews-section">
            <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-display)', fontSize: 17 }}>
              Customer Reviews ({productReviews.length})
            </h3>

            {productReviews.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                No reviews yet. Be the first shopper to share your experience!
              </p>
            ) : (
              productReviews.map((rev) => (
                <div key={rev.id} className="review-card">
                  <div className="review-head">
                    <span className="rating-pill tabular">
                      {rev.rating} <Star size={10} fill="#fff" />
                    </span>
                    <span className="review-title">{rev.title}</span>
                  </div>
                  <p className="review-comment">{rev.comment}</p>
                  <div className="review-meta">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <strong>{rev.authorName}</strong>
                      {rev.verified && (
                        <>
                          <CheckCircle2 size={12} color="#26a541" /> Verified Buyer
                        </>
                      )}
                      · {formatShortDate(rev.createdAt)}
                    </span>
                    {user && user.uid === rev.ownerId && (
                      <button
                        type="button"
                        className="text-link-btn danger"
                        onClick={() => onDeleteReview(rev.id)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}

            <form className="review-form" onSubmit={handleReviewSubmit}>
              <div style={{ fontWeight: 800, fontSize: 14 }}>Write a Review</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="field-label" style={{ margin: 0 }}>Your Rating:</span>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`Rate ${star} stars`}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 2,
                      color: star <= reviewRating ? '#f59e0b' : '#cbd5e1',
                    }}
                    onClick={() => setReviewRating(star)}
                  >
                    <Star size={20} fill={star <= reviewRating ? '#f59e0b' : 'none'} />
                  </button>
                ))}
              </div>
              <div>
                <label className="field-label" htmlFor="review-title-input">Headline</label>
                <input
                  id="review-title-input"
                  className="text-input"
                  maxLength={120}
                  required
                  placeholder="Summarize your experience"
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="review-comment-input">Review</label>
                <textarea
                  id="review-comment-input"
                  className="text-area"
                  rows={3}
                  maxLength={1000}
                  required
                  placeholder="What did you like or dislike about this product?"
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                />
              </div>
              <div>
                <button type="submit" className="btn-blue" disabled={submitting}>
                  {submitting ? 'Posting...' : user ? 'Post Review' : 'Sign in & Post Review'}
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
