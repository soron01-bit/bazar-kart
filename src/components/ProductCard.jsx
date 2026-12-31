import React from 'react';
import { Heart, ShieldCheck, ShoppingCart, Star, Zap } from 'lucide-react';
import { formatINR, getDeliveryEstimate } from '../utils/format.js';

export default function ProductCard({
  product,
  pincode,
  isWishlisted,
  onOpenDetail,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
}) {
  const estimate = getDeliveryEstimate(pincode, product.deliveryDays || 2);
  const outOfStock = (product.stock ?? 0) <= 0;
  const lowStock = !outOfStock && product.stock <= 12;

  return (
    <article className="product-card" id={`product-card-${product.id}`}>
      <div className="product-img-area" onClick={() => onOpenDetail(product)}>
        {product.discountPercent > 0 && (
          <span className="discount-tag tabular">{product.discountPercent}% OFF</span>
        )}
        <button
          type="button"
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          className={`wish-icon-btn ${isWishlisted ? 'saved' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleWishlist(product);
          }}
        >
          <Heart size={16} fill={isWishlisted ? '#e11d48' : 'none'} />
        </button>
        <img src={product.image} alt={product.title} loading="lazy" />
      </div>

      <div className="product-body">
        <div className="product-brand-row">
          <span className="product-brand">{product.brand}</span>
          {product.assured && (
            <span className="assured-badge">
              <ShieldCheck size={11} /> Assured
            </span>
          )}
        </div>

        <h3 className="product-title" onClick={() => onOpenDetail(product)}>
          {product.title}
        </h3>

        <div className="rating-row">
          <span className="rating-pill tabular">
            {Number(product.rating || 4.5).toFixed(1)} <Star size={10} fill="#fff" />
          </span>
          <span className="rating-count tabular">
            ({Number(product.ratingCount || 0).toLocaleString('en-IN')})
          </span>
        </div>

        <div className="price-block">
          <span className="price-now tabular">{formatINR(product.price)}</span>
          <span className="price-mrp tabular">{formatINR(product.mrp)}</span>
          {product.discountPercent > 0 && (
            <span className="price-off tabular">{product.discountPercent}% off</span>
          )}
        </div>

        {estimate && (
          <div className="delivery-line">
            FREE delivery <strong>{estimate.label}</strong>
          </div>
        )}

        {outOfStock ? (
          <div className="stock-low">Currently out of stock</div>
        ) : lowStock ? (
          <div className="stock-low">Only {product.stock} left in stock</div>
        ) : null}

        <div className="card-cta-row">
          <button
            type="button"
            className="btn-cart"
            disabled={outOfStock}
            onClick={() => onAddToCart(product, product.variants?.[0] || 'Standard')}
          >
            <ShoppingCart size={14} /> Add
          </button>
          <button
            type="button"
            className="btn-buy"
            disabled={outOfStock}
            onClick={() => onBuyNow(product, product.variants?.[0] || 'Standard')}
          >
            <Zap size={14} /> Buy Now
          </button>
        </div>
      </div>
    </article>
  );
}
