export function formatINR(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function getDeliveryEstimate(pincode, baseDays = 2) {
  const clean = String(pincode || '').replace(/\D/g, '');
  if (clean.length !== 6) return null;
  const firstDigit = Number(clean[0]);
  const extra = [1, 4, 5, 6].includes(firstDigit) ? 0 : [2, 3, 7].includes(firstDigit) ? 1 : 2;
  const days = Math.max(1, baseDays + extra);
  const target = new Date();
  target.setDate(target.getDate() + days);
  const formatted = target.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return {
    days,
    label: days === 1 ? `Tomorrow, ${formatted}` : `By ${formatted}`,
    codAvailable: firstDigit !== 0,
  };
}

export function makeCartDocId(uid, productId, variant) {
  const safeVariant = String(variant || 'standard')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  return `${uid}_${productId}_${safeVariant || 'std'}`;
}

export function computeCoupon(code, subtotal) {
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) return { valid: false, code: '', discount: 0, message: '' };
  if (normalized === 'BAZAAR10') {
    const discount = Math.min(Math.round(subtotal * 0.1), 2000);
    return {
      valid: true,
      code: normalized,
      discount,
      message: `10% instant savings applied (−${formatINR(discount)})`,
    };
  }
  if (normalized === 'SAVE500') {
    if (subtotal >= 5000) {
      return {
        valid: true,
        code: normalized,
        discount: 500,
        message: 'Flat ₹500 off applied!',
      };
    }
    return {
      valid: false,
      code: '',
      discount: 0,
      message: `Add ${formatINR(5000 - subtotal)} more to unlock SAVE500`,
    };
  }
  return {
    valid: false,
    code: '',
    discount: 0,
    message: 'Invalid coupon. Try BAZAAR10 or SAVE500',
  };
}

export function formatShortDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}
