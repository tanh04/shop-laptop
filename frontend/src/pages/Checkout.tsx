import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { getCart } from '../utils/cart';
import type { CartItem } from '../utils/cart';
import { resolveProductImage } from '../utils/helper';

const SHIPPING_FEE = 30000;
const BUY_NOW_KEY = 'buy_now_item';

type Address = {
  id: number;
  receiver_name: string;
  phone: string;
  province: string;
  ward: string;
  detail: string | null;
};

const Checkout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState<CartItem[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'momo'>('cod');
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [voucherCode, setVoucherCode] = useState(() => (location.state as { voucherCode?: string } | null)?.voucherCode ?? '');
  const [voucherDiscount, setVoucherDiscount] = useState(0);
  const [voucherError, setVoucherError] = useState('');

  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formProvince, setFormProvince] = useState('');
  const [formWard, setFormWard] = useState('');
  const [formDetail, setFormDetail] = useState('');

  const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
  const apiHost = apiBaseUrl.replace(/\/api\/?$/, '');
  const token = localStorage.getItem('auth_token');

  useEffect(() => {
    const buyNowRaw = sessionStorage.getItem(BUY_NOW_KEY);
    const buyNowItem = buyNowRaw
      ? (() => {
        try {
          return JSON.parse(buyNowRaw) as CartItem;
        } catch {
          return null;
        }
      })()
      : null;

    const list = buyNowItem ? [buyNowItem] : getCart();
    setItems(list);

    if (list.length === 0) {
      navigate('/cart', { replace: true });
      return;
    }
    if (!token) {
      navigate('/auth?redirect=/checkout', { replace: true });
      return;
    }
  }, [navigate, token]);

  useEffect(() => {
    const code = (voucherCode || '').trim().toUpperCase();
    if (!code || items.length === 0) {
      setVoucherDiscount(0);
      setVoucherError('');
      return;
    }
    const controller = new AbortController();
    const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    (async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/vouchers/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, subtotal }),
          signal: controller.signal
        });
        const json = (await res.json()) as { data?: { code: string; discount_amount: number }; message?: string };
        if (!res.ok || !json.data) throw new Error(json.message || 'Voucher không hợp lệ.');
        setVoucherCode(json.data.code);
        setVoucherDiscount(Number(json.data.discount_amount ?? 0));
        setVoucherError('');
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
        setVoucherDiscount(0);
        setVoucherError((e as Error).message);
      }
    })();
    return () => controller.abort();
  }, [apiBaseUrl, items, voucherCode]);

  useEffect(() => {
    if (!token) return;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${apiBaseUrl}/addresses`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Không tải được địa chỉ');
        const json = (await res.json()) as { data: Address[] };
        setAddresses(json.data || []);
        if (json.data?.length && !selectedAddressId) setSelectedAddressId(json.data[0].id);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [apiBaseUrl, token]);

  const saveAddress = async () => {
    if (!formName.trim() || !formPhone.trim() || !formProvince.trim() || !formWard.trim()) {
      setError('Vui lòng nhập đủ: Họ tên, SĐT, Tỉnh/TP, Phường/Xã.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${apiBaseUrl}/addresses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          receiver_name: formName.trim(),
          phone: formPhone.trim(),
          province: formProvince.trim(),
          ward: formWard.trim(),
          detail: formDetail.trim() || undefined
        })
      });
      const data = (await res.json()) as { data?: Address; message?: string };
      if (!res.ok) throw new Error(data.message || 'Thêm địa chỉ thất bại');
      setAddresses((prev) => [data.data!, ...prev]);
      setSelectedAddressId(data.data!.id);
      setShowAddressModal(false);
      setFormName('');
      setFormPhone('');
      setFormProvince('');
      setFormWard('');
      setFormDetail('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const placeOrder = async () => {
    if (!selectedAddressId) {
      setError('Vui lòng chọn hoặc thêm địa chỉ nhận hàng.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${apiBaseUrl}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          addressId: selectedAddressId,
          paymentMethod,
          voucherCode: voucherError ? undefined : (voucherCode || '').trim().toUpperCase() || undefined,
          items: items.map((i) => ({ productId: i.id, price: i.price, quantity: i.quantity }))
        })
      });
      const data = (await res.json()) as {
        data?: { order?: { code: string }; payUrl?: string };
        message?: string;
      };
      if (!res.ok) throw new Error(data.message || 'Đặt hàng thất bại');

      if (data.data?.payUrl) {
        window.location.href = data.data.payUrl;
        return;
      }

      if (sessionStorage.getItem(BUY_NOW_KEY)) {
        sessionStorage.removeItem(BUY_NOW_KEY);
      } else {
        localStorage.removeItem('cart_items');
      }
      navigate('/checkout/return?success=1&code=' + encodeURIComponent(data.data?.order?.code || ''));
    } catch (e) {
      const msg = (e as Error).message;
      const isConfigError = /chưa được cấu hình|\.env|cấu hình/i.test(msg) && !/10\.?000\.?000|tối đa/i.test(msg);
      if (isConfigError) {
        setError('Thanh toán MoMo tạm thời chưa khả dụng. Vui lòng chọn thanh toán khi nhận hàng (COD).');
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const discountAmount = voucherError ? 0 : Math.max(0, Math.min(subtotal, voucherDiscount));
  const grandTotal = Math.max(0, subtotal - discountAmount) + SHIPPING_FEE;
  const formatPrice = (n: number) => `${n.toLocaleString('vi-VN')}₫`;

  if (items.length === 0 && !token) return null;

  return (
    <section className="checkout-page">
      <h1 className="checkout-title">Thanh toán đơn hàng</h1>

      <div className="checkout-grid">
        <div className="checkout-main">
          <div className="checkout-block">
            <h2 className="checkout-block-title">Sản phẩm đặt hàng</h2>
            <ul className="checkout-product-list">
              {items.map((item) => (
                <li key={item.id} className="checkout-product-item">
                  <img
                    src={resolveProductImage(item.thumbnail, apiHost) || `${apiHost}/uploads/products/no-image.jpg`}
                    alt={item.name}
                    className="checkout-product-img"
                  />
                  <div className="checkout-product-info">
                    <span className="checkout-product-name">{item.name}</span>
                    <span className="checkout-product-meta">
                      {formatPrice(item.price)} × {item.quantity}
                    </span>
                  </div>
                  <span className="checkout-product-total">{formatPrice(item.price * item.quantity)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="checkout-block">
            <h2 className="checkout-block-title">Địa chỉ nhận hàng</h2>
            {loading ? (
              <p>Đang tải địa chỉ...</p>
            ) : addresses.length === 0 ? (
              <p className="checkout-no-address">Chưa có địa chỉ. Vui lòng thêm mới.</p>
            ) : (
              <div className="checkout-address-list">
                {addresses.map((addr) => (
                  <label key={addr.id} className="checkout-address-item">
                    <input
                      type="radio"
                      name="address"
                      checked={selectedAddressId === addr.id}
                      onChange={() => setSelectedAddressId(addr.id)}
                    />
                    <span>
                      {addr.receiver_name}, {addr.phone} — {addr.ward}, {addr.province}
                      {addr.detail ? ` — ${addr.detail}` : ''}
                    </span>
                  </label>
                ))}
              </div>
            )}
            <button type="button" className="checkout-btn-secondary" onClick={() => setShowAddressModal(true)}>
              Thêm địa chỉ mới
            </button>
          </div>

          <div className="checkout-block">
            <h2 className="checkout-block-title">Phương thức thanh toán</h2>
            <label className="checkout-payment-option">
              <input
                type="radio"
                name="payment"
                checked={paymentMethod === 'cod'}
                onChange={() => setPaymentMethod('cod')}
              />
              <span className="checkout-payment-label">Thanh toán khi nhận hàng (COD)</span>
              <span className="checkout-payment-desc">Thanh toán tiền mặt trực tiếp khi nhân viên giao hàng</span>
            </label>
            <label className="checkout-payment-option">
              <input
                type="radio"
                name="payment"
                checked={paymentMethod === 'momo'}
                onChange={() => setPaymentMethod('momo')}
              />
              <span className="checkout-payment-label">MoMo E-Wallet</span>
              <span className="checkout-payment-desc">Thanh toán qua ứng dụng MoMo, thẻ ghi nợ/ATM nội địa và thẻ tín dụng quốc tế</span>
            </label>
          </div>
        </div>

        <aside className="checkout-sidebar">
          <div className="checkout-summary">
            <h3 className="checkout-summary-title">Tổng cộng</h3>
            <div className="checkout-summary-row">
              <span>Tạm tính</span>
              <span>{formatPrice(subtotal)}</span>
            </div>
            {voucherCode && !voucherError && discountAmount > 0 && (
              <div className="checkout-summary-row">
                <span>Voucher ({voucherCode})</span>
                <span>-{formatPrice(discountAmount)}</span>
              </div>
            )}
            <div className="checkout-summary-row">
              <span>Phí giao hàng</span>
              <span>{formatPrice(SHIPPING_FEE)}</span>
            </div>
            <div className="checkout-summary-row checkout-summary-total">
              <span>Tổng cộng:</span>
              <strong>{formatPrice(grandTotal)}</strong>
            </div>
            {error && <p className="checkout-error">{error}</p>}
            <button
              type="button"
              className="checkout-btn-primary"
              onClick={placeOrder}
              disabled={submitting || !selectedAddressId}
            >
              {paymentMethod === 'cod' ? 'Đặt hàng COD' : 'Thanh toán MoMo'}
            </button>
          </div>
        </aside>
      </div>

      {showAddressModal && (
        <div className="checkout-modal-backdrop" onClick={() => setShowAddressModal(false)}>
          <div className="checkout-modal" onClick={(e) => e.stopPropagation()}>
            <h3 className="checkout-modal-title">Địa chỉ mới</h3>
            <div className="checkout-form">
              <label>
                Họ và tên
                <input type="text" value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="Nguyễn Văn A" />
              </label>
              <label>
                Số điện thoại
                <input type="tel" value={formPhone} onChange={(e) => setFormPhone(e.target.value)} placeholder="0912345678" />
              </label>
              <label>
                Tỉnh/Thành phố
                <input type="text" value={formProvince} onChange={(e) => setFormProvince(e.target.value)} placeholder="Hà Nội" />
              </label>
              <label>
                Phường/Xã
                <input type="text" value={formWard} onChange={(e) => setFormWard(e.target.value)} placeholder="Phường, quận, đường..." />
              </label>
              <label>
                Địa chỉ cụ thể
                <input type="text" value={formDetail} onChange={(e) => setFormDetail(e.target.value)} placeholder="Số nhà, ngõ..." />
              </label>
            </div>
            <div className="checkout-modal-actions">
              <button type="button" className="checkout-btn-secondary" onClick={() => setShowAddressModal(false)}>
                Trở lại
              </button>
              <button type="button" className="checkout-btn-save" onClick={saveAddress} disabled={submitting}>
                Lưu
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default Checkout;
