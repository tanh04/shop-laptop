import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { resolveProductImage } from '../utils/helper';

type OrderItem = {
  id: number;
  product_id: number;
  price: number;
  quantity: number;
  subtotal: number;
  product_name: string;
  thumbnail: string | null;
  brand_name: string;
};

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
  receiver_name: string;
  phone: string;
  shipping_address: string;
  customer_name: string;
  customer_email: string;
  items: OrderItem[];
};

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
const apiHost = apiBaseUrl.replace(/\/api\/?$/, '');
const formatVnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
const statusLabel: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy'
};

const AdminOrderDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const token = localStorage.getItem('auth_token');
  const authUser = localStorage.getItem('auth_user') ? (() => { try { return JSON.parse(localStorage.getItem('auth_user')!) as { role?: string }; } catch { return null; } })() : null;

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!token) { navigate('/auth?redirect=/admin/orders'); return; }
    if (authUser?.role !== 'admin') { setError('Chỉ quản trị viên.'); setLoading(false); return; }
    if (!id) { setLoading(false); return; }
    const load = async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/admin/orders/${id}`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.status === 404) { setError('Không tìm thấy đơn hàng.'); return; }
        if (!res.ok) { setError('Không tải được đơn hàng.'); return; }
        const j = await res.json();
        setOrder(j.data);
      } catch { setError('Lỗi kết nối.'); } finally { setLoading(false); }
    };
    load();
  }, [token, authUser?.role, navigate, id]);

  const updateStatus = async (status: string) => {
    if (!token || !id || !order) return;
    setUpdating(true);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/orders/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status })
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { alert(j.message || 'Cập nhật thất bại.'); return; }
      setOrder((prev) => prev ? { ...prev, status } : null);
    } catch { alert('Lỗi kết nối.'); } finally { setUpdating(false); }
  };

  const cancelOrder = async () => {
    if (!token || !id || !order || !window.confirm('Bạn có chắc muốn hủy đơn hàng này?')) return;
    setUpdating(true);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/orders/${id}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { alert(j.message || 'Hủy đơn thất bại.'); return; }
      setOrder((prev) => prev ? { ...prev, status: 'cancelled' } : null);
    } catch { alert('Lỗi kết nối.'); } finally { setUpdating(false); }
  };

  if (loading) return <section className="admin-page"><p className="admin-loading">Đang tải...</p></section>;
  if (error || !order) return <section className="admin-page"><p className="admin-error">{error || 'Không có dữ liệu.'}</p><Link to="/admin/orders">← Danh sách đơn hàng</Link></section>;

  const canChangeStatus = !['cancelled', 'completed'].includes(order.status);
  const canCancel = order.status !== 'cancelled' && order.status !== 'completed';

  return (
    <section className="admin-page">
      <div className="admin-products-head">
        <h1 className="admin-title">Đơn hàng #{order.code}</h1>
        <Link to="/admin/orders" className="admin-products-back-btn">← Danh sách đơn hàng</Link>
      </div>

      <div className="admin-order-detail-block">
        <h2 className="admin-section-title">Thông tin đơn hàng</h2>
        <p><strong>Khách hàng:</strong> {order.customer_name} — {order.customer_email}</p>
        <p><strong>Người nhận:</strong> {order.receiver_name}</p>
        <p><strong>Số điện thoại:</strong> {order.phone}</p>
        <p><strong>Địa chỉ:</strong> {order.shipping_address}</p>
        <p><strong>Trạng thái:</strong> <span className={`admin-table-status admin-table-status-${order.status}`}>{statusLabel[order.status] || order.status}</span></p>
        <p><strong>Tổng tiền:</strong> {formatVnd(order.grand_total)} (Thanh toán: {order.payment_method === 'momo' ? 'MoMo' : 'COD'})</p>

        {canChangeStatus && (
          <div className="admin-order-detail-actions">
            {order.status === 'pending' && <button type="button" className="admin-btn admin-btn-primary" disabled={updating} onClick={() => updateStatus('confirmed')}>Xác nhận</button>}
            {['pending', 'confirmed'].includes(order.status) && <button type="button" className="admin-btn" disabled={updating} onClick={() => updateStatus('shipping')}>Đang giao</button>}
            {['pending', 'confirmed', 'shipping'].includes(order.status) && <button type="button" className="admin-btn" disabled={updating} onClick={() => updateStatus('completed')}>Hoàn thành</button>}
          </div>
        )}
        {canCancel && (
          <button type="button" className="admin-btn admin-btn-danger" disabled={updating} onClick={cancelOrder}>Hủy đơn hàng (Admin)</button>
        )}
      </div>

      <div className="admin-order-detail-block">
        <h2 className="admin-section-title">Sản phẩm</h2>
        <ul className="admin-order-detail-items">
          {order.items.map((item) => (
            <li key={item.id} className="admin-order-detail-item">
              <img src={resolveProductImage(item.thumbnail, apiHost) || ''} alt="" className="admin-order-detail-item-img" />
              <div>
                <strong>{item.product_name}</strong>
                {item.brand_name && <span> — {item.brand_name}</span>}
                <br />
                <span>{item.quantity} × {formatVnd(item.price)} = {formatVnd(item.subtotal)}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default AdminOrderDetail;
