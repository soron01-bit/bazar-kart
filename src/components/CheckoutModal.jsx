import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, CheckCircle2, CreditCard, Smartphone, Banknote } from 'lucide-react';
import { computeCoupon, formatINR } from '../utils/format.js';

export default function CheckoutModal({
  items,
  productsMap,
  addresses,
  pincode,
  couponCode,
  user,
  onClose,
  onSaveAddress,
  onDeleteAddress,
  onPlaceOrder,
}) {
  const [selectedAddressId, setSelectedAddressId] = useState(addresses[0]?.id || 'new');
  const [showNewForm, setShowNewForm] = useState(addresses.length === 0);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [placing, setPlacing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [fullName, setFullName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState(pincode || '560001');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [label, setLabel] = useState('Home');

  useEffect(() => {
    if (addresses.length > 0 && selectedAddressId === 'new' && !showNewForm) {
      setSelectedAddressId(addresses[0].id);
    }
  }, [addresses, selectedAddressId, showNewForm]);

  const enriched = items
    .map((item) => ({ ...item, product: productsMap.get(item.productId) }))
    .filter((i) => i.product);

  const mrpTotal = enriched.reduce((sum, i) => sum + i.product.mrp * i.quantity, 0);
  const subtotal = enriched.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
  const productDiscount = Math.max(0, mrpTotal - subtotal);
  const couponResult = computeCoupon(couponCode, subtotal);
  const deliveryFee = subtotal >= 499 ? 0 : 49;
  const total = Math.max(0, subtotal - couponResult.discount + deliveryFee);

  async function handleAddAddress(e) {
    e.preventDefault();
    setErrorMsg('');
    if (!/^[+]?[0-9][0-9 -]{8,13}[0-9]$/.test(phone.trim())) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!/^[0-9]{6}$/.test(pin.trim())) {
      setErrorMsg('Please enter a valid 6-digit pincode.');
      return;
    }
    try {
      const createdId = await onSaveAddress({
        fullName: fullName.trim(),
        phone: phone.trim(),
        pincode: pin.trim(),
        line1: line1.trim(),
        line2: line2.trim(),
        city: city.trim(),
        state: stateName.trim(),
        label,
        isDefault: addresses.length === 0,
      });
      setSelectedAddressId(createdId);
      setShowNewForm(false);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not save address.');
    }
  }

  async function handleConfirmOrder() {
    setErrorMsg('');
    const chosenAddress = addresses.find((a) => a.id === selectedAddressId);
    if (!chosenAddress) {
      setErrorMsg('Please select or save a delivery address before placing your order.');
      return;
    }
    setPlacing(true);
    try {
      await onPlaceOrder({
        items: enriched.map((i) => ({
          productId: i.productId,
          variant: i.variant || 'Standard',
          quantity: i.quantity,
        })),
        shippingAddress: {
          fullName: chosenAddress.fullName,
          phone: chosenAddress.phone,
          pincode: chosenAddress.pincode,
          line1: chosenAddress.line1,
          line2: chosenAddress.line2 || '',
          city: chosenAddress.city,
          state: chosenAddress.state,
          label: chosenAddress.label || 'Home',
        },
        paymentMethod,
        couponCode: couponResult.valid ? couponResult.code : '',
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Could not place order. Please try again.');
    } finally {
      setPlacing(false);
    }
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Checkout" onClick={onClose}>
      <div className="modal-panel checkout" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Secure Checkout</h2>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close checkout">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {errorMsg && (
            <div className="inline-alert error" style={{ marginTop: 0, marginBottom: 14 }}>
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="checkout-grid">
            <div>
              <div className="checkout-step-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <h4 style={{ margin: 0 }}>
                    <span className="step-num">1</span> Delivery Address
                  </h4>
                  {!showNewForm && (
                    <button
                      type="button"
                      className="text-link-btn"
                      style={{ color: 'var(--brand-blue)' }}
                      onClick={() => setShowNewForm(true)}
                    >
                      <Plus size={13} style={{ verticalAlign: '-2px' }} /> Add New
                    </button>
                  )}
                </div>

                {addresses.map((addr) => (
                  <label
                    key={addr.id}
                    className={`address-option ${selectedAddressId === addr.id && !showNewForm ? 'selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name="shipping-addr"
                      checked={selectedAddressId === addr.id && !showNewForm}
                      onChange={() => {
                        setSelectedAddressId(addr.id);
                        setShowNewForm(false);
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>
                        {addr.fullName}{' '}
                        <span
                          style={{
                            fontSize: 10,
                            background: '#eef2f6',
                            padding: '2px 6px',
                            borderRadius: 4,
                            marginLeft: 4,
                            textTransform: 'uppercase',
                          }}
                        >
                          {addr.label}
                        </span>
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} — {addr.pincode}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Phone: {addr.phone}</div>
                    </div>
                    <button
                      type="button"
                      className="text-link-btn danger"
                      aria-label="Delete address"
                      onClick={(e) => {
                        e.preventDefault();
                        onDeleteAddress(addr.id);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </label>
                ))}

                {showNewForm && (
                  <form onSubmit={handleAddAddress} style={{ marginTop: 10, display: 'grid', gap: 10 }}>
                    <div className="form-grid-2">
                      <div>
                        <label className="field-label">Full Name</label>
                        <input
                          className="text-input"
                          required
                          maxLength={80}
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Aditi Sharma"
                        />
                      </div>
                      <div>
                        <label className="field-label">Mobile Number</label>
                        <input
                          className="text-input"
                          required
                          maxLength={15}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="9876543210"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="field-label">House / Flat / Street Address</label>
                      <input
                        className="text-input"
                        required
                        maxLength={180}
                        value={line1}
                        onChange={(e) => setLine1(e.target.value)}
                        placeholder="14 MG Road, Indiranagar"
                      />
                    </div>
                    <div>
                      <label className="field-label">Landmark (Optional)</label>
                      <input
                        className="text-input"
                        maxLength={180}
                        value={line2}
                        onChange={(e) => setLine2(e.target.value)}
                        placeholder="Near Metro Station"
                      />
                    </div>
                    <div className="form-grid-2">
                      <div>
                        <label className="field-label">City</label>
                        <input
                          className="text-input"
                          required
                          maxLength={60}
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Bengaluru"
                        />
                      </div>
                      <div>
                        <label className="field-label">State</label>
                        <input
                          className="text-input"
                          required
                          maxLength={60}
                          value={stateName}
                          onChange={(e) => setStateName(e.target.value)}
                          placeholder="Karnataka"
                        />
                      </div>
                    </div>
                    <div className="form-grid-2">
                      <div>
                        <label className="field-label">Pincode</label>
                        <input
                          className="text-input"
                          required
                          inputMode="numeric"
                          maxLength={6}
                          value={pin}
                          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="560038"
                        />
                      </div>
                      <div>
                        <label className="field-label">Address Type</label>
                        <select className="select-input" value={label} onChange={(e) => setLabel(e.target.value)}>
                          <option value="Home">Home</option>
                          <option value="Work">Work</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="submit" className="btn-blue">
                        Save &amp; Use Address
                      </button>
                      {addresses.length > 0 && (
                        <button type="button" className="text-link-btn" onClick={() => setShowNewForm(false)}>
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>

              <div className="checkout-step-box">
                <h4>
                  <span className="step-num">2</span> Payment Method
                </h4>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                  Demo storefront checkout — no real money is charged.
                </div>
                {[
                  { id: 'UPI', label: 'UPI (GPay, PhonePe, Paytm)', icon: Smartphone },
                  { id: 'Card', label: 'Credit / Debit / ATM Card', icon: CreditCard },
                  { id: 'Cash on Delivery', label: 'Cash on Delivery', icon: Banknote },
                ].map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <label key={opt.id} className={`pay-option ${paymentMethod === opt.id ? 'selected' : ''}`}>
                      <input
                        type="radio"
                        name="pay-method"
                        checked={paymentMethod === opt.id}
                        onChange={() => setPaymentMethod(opt.id)}
                      />
                      <Icon size={18} color="#2874f0" />
                      <span style={{ fontWeight: 600, fontSize: 13 }}>{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="checkout-step-box">
                <h4>
                  <span className="step-num">3</span> Order Summary ({enriched.length})
                </h4>
                <div style={{ maxHeight: 220, overflowY: 'auto', marginBottom: 12 }}>
                  {enriched.map((i) => (
                    <div key={`${i.productId}-${i.variant}`} style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                      <img
                        src={i.product.image}
                        alt={i.product.title}
                        style={{ width: 48, height: 48, objectFit: 'contain', background: 'var(--bg-subtle)', borderRadius: 6, padding: 3 }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {i.product.title}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {i.variant} · Qty {i.quantity}
                        </div>
                        <div style={{ fontSize: 12.5, fontWeight: 700 }} className="tabular">
                          {formatINR(i.product.price * i.quantity)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="summary-row">
                  <span>MRP Total</span>
                  <span className="tabular">{formatINR(mrpTotal)}</span>
                </div>
                <div className="summary-row savings">
                  <span>Product Discount</span>
                  <span className="tabular">−{formatINR(productDiscount)}</span>
                </div>
                {couponResult.discount > 0 && (
                  <div className="summary-row savings">
                    <span>Promo ({couponResult.code})</span>
                    <span className="tabular">−{formatINR(couponResult.discount)}</span>
                  </div>
                )}
                <div className="summary-row">
                  <span>Delivery</span>
                  <span style={{ color: deliveryFee === 0 ? 'var(--brand-green)' : undefined }}>
                    {deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}
                  </span>
                </div>
                <div className="summary-row total">
                  <span>Payable</span>
                  <span className="tabular">{formatINR(total)}</span>
                </div>

                <button
                  id="checkout-place-order-btn"
                  type="button"
                  className="btn-primary-full"
                  disabled={placing || showNewForm || !selectedAddressId}
                  onClick={handleConfirmOrder}
                >
                  {placing ? 'Placing Order...' : `PLACE ORDER · ${formatINR(total)}`}
                </button>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
                  <CheckCircle2 size={13} color="#26a541" /> 100% Buyer Protection &amp; Easy Returns
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
