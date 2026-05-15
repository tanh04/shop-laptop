import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

type Order = {
  id: number;
  code: string;
  status: string;
  total: number;
  shipping_fee: number;
  grand_total: number;
  payment_method: string;
  payment_status: string;
  created_at: string;
};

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

const Orders = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const token = localStorage.getItem('auth_token');

  const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';

  useEffect(() => {
    if (!token) {
      navigate('/auth?redirect=/orders');
      return;
    }
    const load = async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/orders`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Không tải được đơn hàng');
        const json = (await res.json()) as { data: Order[] };
        setOrders(json.data || []);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [token, apiBaseUrl, navigate]);

  const formatPrice = (n: number) =>
    `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Math.round(n))}đ`;
  const getStatusLabel = (s: string) => statusLabel[s] || s;

  if (!token) return null;

  return (
    <section className="orders-page">
      <h1 className="orders-title">Đơn hàng của tôi</h1>
      <p className="orders-subtitle">Quản lý và theo dõi các đơn hàng của bạn</p>

      {loading && <p className="orders-loading">Đang tải...</p>}
      {error && <p className="orders-error">{error}</p>}

      {!loading && !error && orders.length === 0 && (
        <p className="orders-empty">Bạn chưa có đơn hàng nào.</p>
      )}

      {!loading && !error && orders.length > 0 && (
        <div className="orders-list">
          {orders.map((order) => (
            <div key={order.id} className="orders-card">
              <div className="orders-card-block">
                <p className="orders-card-label">Mã đơn</p>
                <p className="orders-card-code">{order.code}</p>
              </div>

              <div className="orders-card-block">
                <p className="orders-card-label">Trạng thái</p>
                <span className={`orders-card-status orders-status-${order.status}`}>
                  {getStatusLabel(order.status)}
                </span>
              </div>

              <div className="orders-card-block orders-card-total-wrap">
                <p className="orders-card-label">Tổng tiền</p>
                <span className="orders-card-total">{formatPrice(order.grand_total)}</span>
              </div>

              <button
                type="button"
                className="orders-card-detail"
                onClick={() => navigate(`/orders/${order.id}`)}
                aria-label="Xem chi tiết"
              >
                →
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default Orders;
