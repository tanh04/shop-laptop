import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { CartItem } from '../utils/cart';
import { getCart, updateQuantity, removeItem, removeItems } from '../utils/cart';
import { resolveProductImage } from '../utils/helper';

const CART_KEY = 'cart_items';

const Cart = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<CartItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [voucherCode, setVoucherCode] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<string | null>(null);
  const [voucherError, setVoucherError] = useState('');
  const [voucherDiscount, setVoucherDiscount] = useState(0);
  const [voucherLoading, setVoucherLoading] = useState(false);

  const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
  const apiHost = apiBaseUrl.replace(/\/api\/?$/, '');

  const loadCart = useCallback(() => {
    setItems(getCart());
  }, []);

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  useEffect(() => {
    if (searchParams.get('status') === 'success') {
      localStorage.removeItem(CART_KEY);
      loadCart();
      navigate('/checkout/return?success=1', { replace: true });
    }
  }, [searchParams, loadCart, navigate]);

  useEffect(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      items.forEach((item) => next.add(item.id));
      return next;
    });
  }, [items]);

  const handleQuantityChange = (productId: number, delta: number) => {
    const item = items.find((i) => i.id === productId);
    if (!item) return;
    const nextQty = Math.max(1, item.quantity + delta);
    updateQuantity(productId, nextQty);
    loadCart();
  };

  const handleRemove = (productId: number) => {
    removeItem(productId);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(productId);
      return next;
    });
    loadCart();
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((i) => i.id)));
    }
  };

  const handleRemoveSelected = () => {
    if (selectedIds.size === 0) return;
    removeItems(Array.from(selectedIds));
    setSelectedIds(new Set());
    loadCart();
  };

  const handleApplyVoucher = async () => {
    const code = voucherCode.trim().toUpperCase();
    if (!code) {
      setVoucherError('Vui lòng nhập mã voucher.');
      return;
    }
    setVoucherLoading(true);
    setVoucherError('');
    try {
      const res = await fetch(`${apiBaseUrl}/vouchers/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotal: totalPayment })
      });
      const json = (await res.json()) as { data?: { code: string; discount_amount: number }; message?: string };
      if (!res.ok || !json.data) throw new Error(json.message || 'Voucher không hợp lệ.');
      setAppliedVoucher(json.data.code);
      setVoucherDiscount(Number(json.data.discount_amount ?? 0));
    } catch (e) {
      setAppliedVoucher(null);
      setVoucherDiscount(0);
      setVoucherError((e as Error).message);
    } finally {
      setVoucherLoading(false);
    }
  };

  const selectedItems = items.filter((i) => selectedIds.has(i.id));
  const totalPayment = selectedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const totalAfterVoucher = Math.max(0, totalPayment - (appliedVoucher ? voucherDiscount : 0));

  const formatPrice = (n: number) => `${n.toLocaleString('vi-VN')}₫`;

  if (items.length === 0) {
    return (
      <section className="cart-page">
        <h1 className="cart-title">Giỏ Hàng</h1>
        <hr className="cart-divider" />
        <p className="cart-empty">Giỏ hàng trống. Hãy thêm sản phẩm từ trang chủ.</p>
        <button type="button" className="cart-btn-primary" onClick={() => navigate('/')}>
          Về trang chủ
        </button>
      </section>
    );
  }

  return (
    <section className="cart-page">
      <h1 className="cart-title">Giỏ Hàng</h1>
      <hr className="cart-divider" />

      <div className="cart-table-wrap">
        <table className="cart-table">
          <thead>
            <tr>
              <th className="cart-th-product">
                <input
                  type="checkbox"
                  checked={items.length > 0 && selectedIds.size === items.length}
                  onChange={toggleSelectAll}
                  aria-label="Chọn tất cả"
                />
                <span>Sản Phẩm</span>
              </th>
              <th className="cart-th-price">Đơn Giá</th>
              <th className="cart-th-qty">Số Lượng</th>
              <th className="cart-th-amount">Số Tiền</th>
              <th className="cart-th-action">Thao Tác</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td className="cart-td-product">
                  <div className="cart-td-product-inner">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(item.id)}
                      onChange={() => toggleSelect(item.id)}
                      aria-label={`Chọn ${item.name}`}
                    />
                    <img
                      src={resolveProductImage(item.thumbnail, apiHost) || `${apiHost}/uploads/products/no-image.jpg`}
                      alt={item.name}
                      className="cart-product-img"
                    />
                    <span className="cart-product-name">{item.name}</span>
                  </div>
                </td>
                <td className="cart-td-price">{formatPrice(item.price)}</td>
                <td className="cart-td-qty">
                  <div className="cart-qty-control">
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(item.id, -1)}
                      disabled={item.quantity <= 1}
                      aria-label="Giảm số lượng"
                    >
                      −
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(item.id, 1)}
                      aria-label="Tăng số lượng"
                    >
                      +
                    </button>
                  </div>
                </td>
                <td className="cart-td-amount">{formatPrice(item.price * item.quantity)}</td>
                <td className="cart-td-action">
                  <button
                    type="button"
                    className="cart-link-delete"
                    onClick={() => handleRemove(item.id)}
                  >
                    Xóa
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cart-voucher">
        <label className="cart-voucher-label">Mã Giảm Giá</label>
        <input
          type="text"
          className="cart-voucher-input"
          placeholder="Nhập mã voucher (vd: BAVE20)"
          value={voucherCode}
          onChange={(e) => setVoucherCode(e.target.value)}
        />
        <button type="button" className="cart-btn-apply" onClick={handleApplyVoucher}>
          {voucherLoading ? '...' : 'Áp Dụng'}
        </button>
      </div>
      {voucherError && <p className="cart-voucher-error">{voucherError}</p>}
      {appliedVoucher && !voucherError && (
        <p className="cart-voucher-success">
          Đã áp dụng <strong>{appliedVoucher}</strong> (giảm {formatPrice(voucherDiscount)})
        </p>
      )}

      <div className="cart-footer">
        <div className="cart-footer-left">
          <label className="cart-select-all">
            <input
              type="checkbox"
              checked={items.length > 0 && selectedIds.size === items.length}
              onChange={toggleSelectAll}
            />
            Chọn Tất cả ({items.length})
          </label>
          <button type="button" className="cart-link-delete" onClick={handleRemoveSelected}>
            Xóa
          </button>
        </div>
        <div className="cart-footer-right">
          <span className="cart-total-label">
            Tổng thanh toán ({selectedItems.length} sản phẩm):{' '}
            <strong className="cart-total-value">{formatPrice(totalAfterVoucher)}</strong>
          </span>
          <button
            type="button"
            className="cart-btn-buy"
            onClick={() => {
              sessionStorage.removeItem('buy_now_item');
              if (selectedItems.length > 0) {
                navigate('/checkout', { state: { voucherCode: appliedVoucher ?? undefined } });
              }
            }}
            disabled={selectedItems.length === 0}
          >
            MUA HÀNG
          </button>
        </div>
      </div>
    </section>
  );
};

export default Cart;
