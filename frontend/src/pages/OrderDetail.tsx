import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { resolveProductImage } from '../utils/helper';

type OrderItem = {
  id: number;
  product_id: number;
  price: number;
  quantity: number;
  subtotal: number;
  product_name: string;
  thumbnail: string | null;
  brand_name: string | null;
};

type OrderDetail = {
  id: number;
  code: string;
  status: string;
  total: number;
  shipping_fee: number;
  grand_total: number;
  payment_method: string;
  payment_status: string;
  created_at: string;
  receiver_name?: string;
  phone?: string;
  shipping_address?: string;
  email?: string;
  items: OrderItem[];
};

type OrderReview = { product_id: number; stars: number; content: string; created_at?: string };

const statusLabel: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  completed: 'Hoàn thành',
  cancelled: 'Đã Hủy',
  paid: 'Đã thanh toán',
  unpaid: 'Chờ thanh toán',
  failed: 'Thất bại'
};

const OrderDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [reviews, setReviews] = useState<OrderReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);
  const [reviewModal, setReviewModal] = useState<{ productId: number; productName: string } | null>(null);
  const [reviewStars, setReviewStars] = useState(5);
  const [reviewContent, setReviewContent] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const token = localStorage.getItem('auth_token');

  const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
  const apiHost = apiBaseUrl.replace(/\/api\/?$/, '');

  const resolveImageUrl = (thumbnail: string | null) =>
    resolveProductImage(thumbnail, apiHost) || `${apiHost}/uploads/products/no-image.jpg`;

  const loadOrder = async () => {
    if (!id || !token) return;
    try {
      const res = await fetch(`${apiBaseUrl}/orders/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Không tải được đơn hàng');
      const json = (await res.json()) as { data: OrderDetail };
      setOrder(json.data);
      if (json.data.status === 'completed') {
        const revRes = await fetch(`${apiBaseUrl}/orders/${id}/reviews`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (revRes.ok) {
          const revJson = (await revRes.json()) as { data: OrderReview[] };
          setReviews(revJson.data || []);
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!token) {
      navigate('/auth?redirect=/orders');
      return;
    }
    if (!id) return;
    loadOrder();
  }, [id, token, apiBaseUrl, navigate]);

  const handleCancelOrder = async () => {
    if (!id || !token || !order || order.status !== 'pending') return;
    if (!window.confirm('Bạn có chắc muốn yêu cầu hủy đơn hàng này?')) return;
    setCancelLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/orders/${id}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = (await res.json()) as { message?: string };
      if (!res.ok) throw new Error(json.message || 'Hủy đơn hàng thất bại');
      setOrder((prev) => (prev ? { ...prev, status: 'cancelled' } : null));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCancelLoading(false);
    }
  };

  const handleOpenReview = (productId: number, productName: string) => {
    setReviewModal({ productId, productName });
    setReviewStars(5);
    setReviewContent('');
    setReviewError('');
  };

  const handleSubmitReview = async () => {
    if (!reviewModal || !id || !token) return;
    if (reviewStars < 1 || reviewStars > 5 || !String(reviewContent).trim()) {
      setReviewError('Vui lòng điền đầy đủ thông tin đánh giá và số sao đánh giá.');
      return;
    }
    setReviewSubmitting(true);
    setReviewError('');
    try {
      const res = await fetch(`${apiBaseUrl}/orders/${id}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ productId: reviewModal.productId, stars: reviewStars, content: reviewContent.trim() })
      });
      const json = (await res.json()) as { message?: string };
      if (!res.ok) throw new Error(json.message || 'Gửi đánh giá thất bại');
      setReviews((prev) => [...prev.filter((r) => r.product_id !== reviewModal.productId), { product_id: reviewModal.productId, stars: reviewStars, content: reviewContent.trim() }]);
      setReviewModal(null);
    } catch (e) {
      setReviewError((e as Error).message);
    } finally {
      setReviewSubmitting(false);
    }
  };

  const hasReview = (productId: number) => reviews.some((r) => r.product_id === productId);
  const getReview = (productId: number) => reviews.find((r) => r.product_id === productId);

  const formatPrice = (n: number) => `${n.toLocaleString('vi-VN')}₫`;
  const getStatusLabel = (s: string) => statusLabel[s] || s;

  if (!token) return null;

  if (loading) return <section className="order-detail-page"><p>Đang tải...</p></section>;
  if (error || !order) {
    return (
      <section className="order-detail-page">
        <p className="orders-error">{error || 'Không tìm thấy đơn hàng.'}</p>
        <button type="button" className="checkout-btn-secondary" onClick={() => navigate('/orders')}>
          Quay lại đơn hàng
        </button>
      </section>
    );
  }

  return (
    <section className="order-detail-page">
      <button type="button" className="order-detail-back" onClick={() => navigate('/orders')}>
        ← Quay lại
      </button>

      <div className="order-detail-card">
        <h2 className="order-detail-heading">MÃ ĐƠN HÀNG: {order.code}</h2>
        <div className="order-detail-summary">
          {(order.receiver_name != null || order.phone != null || order.shipping_address || order.email) && (
            <div className="order-detail-shipping">
              <p className="order-detail-shipping-title">Thông tin nhận hàng</p>
              {order.receiver_name && <p><strong>Người nhận:</strong> {order.receiver_name}</p>}
              {order.shipping_address && <p><strong>Địa chỉ:</strong> {order.shipping_address}</p>}
              {order.phone && <p><strong>Số điện thoại:</strong> {order.phone}</p>}
              {order.email && <p><strong>Email:</strong> {order.email}</p>}
            </div>
          )}
          <div className="order-detail-row">
            <span>Trạng thái đơn hàng</span>
            <span className={`order-detail-badge order-status-${order.status}`}>
              {getStatusLabel(order.status)}
            </span>
          </div>
          <div className="order-detail-row">
            <span>Tổng tiền sản phẩm</span>
            <strong>{formatPrice(order.total)}</strong>
          </div>
          <div className="order-detail-row order-detail-total">
            <span>Tổng thanh toán</span>
            <strong>{formatPrice(order.grand_total)}</strong>
          </div>
          {order.status === 'pending' && (
            <button
              type="button"
              className="order-detail-cancel-btn"
              onClick={handleCancelOrder}
              disabled={cancelLoading}
            >
              {cancelLoading ? 'Đang xử lý...' : 'Hủy đơn'}
            </button>
          )}
        </div>
      </div>

      <h3 className="order-detail-products-title">Sản phẩm</h3>
      <ul className="order-detail-products">
        {order.items.map((item) => (
          <li key={item.id} className="order-detail-product">
            <img
              src={resolveImageUrl(item.thumbnail)}
              alt={item.product_name}
              className="order-detail-product-img"
              onError={(event) => {
                event.currentTarget.src = `${apiHost}/uploads/products/no-image.jpg`;
              }}
            />
            <div className="order-detail-product-info">
              <span className="order-detail-product-name">{item.product_name}</span>
              {item.brand_name && (
                <span className="order-detail-product-brand">Brand: {item.brand_name}</span>
              )}
              <span className="order-detail-product-meta">
                Số lượng: {item.quantity} × {formatPrice(item.price)} = {formatPrice(item.subtotal)}
              </span>
              {order.status === 'completed' && (
                <div className="order-detail-product-review">
                  {hasReview(item.product_id) ? (
                    <span className="order-detail-reviewed">
                      Đã đánh giá {getReview(item.product_id)?.stars} sao
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="order-detail-review-btn"
                      onClick={() => handleOpenReview(item.product_id, item.product_name)}
                    >
                      Đánh giá
                    </button>
                  )}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {reviewModal && (
        <div className="order-detail-modal-overlay" onClick={() => setReviewModal(null)}>
          <div className="order-detail-modal" onClick={(e) => e.stopPropagation()}>
            <h3 className="order-detail-modal-title">Đánh giá sản phẩm</h3>
            <p className="order-detail-modal-product">{reviewModal.productName}</p>
            <div className="order-detail-modal-stars">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  className={`order-detail-star ${reviewStars >= star ? 'active' : ''}`}
                  onClick={() => setReviewStars(star)}
                >
                  ★
                </button>
              ))}
            </div>
            <label className="order-detail-modal-label">Nội dung đánh giá (bắt buộc)</label>
            <textarea
              className="order-detail-modal-textarea"
              value={reviewContent}
              onChange={(e) => setReviewContent(e.target.value)}
              placeholder="Viết đánh giá của bạn..."
              rows={4}
            />
            {reviewError && <p className="order-detail-modal-error">{reviewError}</p>}
            <div className="order-detail-modal-actions">
              <button type="button" className="order-detail-modal-cancel" onClick={() => setReviewModal(null)}>
                Hủy
              </button>
              <button
                type="button"
                className="order-detail-modal-submit"
                onClick={handleSubmitReview}
                disabled={reviewSubmitting}
              >
                {reviewSubmitting ? 'Đang gửi...' : 'Gửi đánh giá'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default OrderDetailPage;
