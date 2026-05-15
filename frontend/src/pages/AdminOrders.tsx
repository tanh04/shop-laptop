import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';

type OrderRow = {
  id: number;
  code: string;
  status: string;
  total: number;
  shipping_fee: number;
  grand_total: number;
  payment_method: string;
  payment_status: string;
  created_at: string;
  customer_name: string;
  customer_email: string;
};

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
const formatVnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
const statusLabel: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
  unpaid: 'Chưa thanh toán',
  paid: 'Đã thanh toán'
};

const AdminOrders = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem('auth_token');
  const authUser = localStorage.getItem('auth_user') ? (() => { try { return JSON.parse(localStorage.getItem('auth_user')!) as { role?: string }; } catch { return null; } })() : null;

  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!token) { navigate('/auth?redirect=/admin/orders'); return; }
    if (authUser?.role !== 'admin') { setError('Chỉ quản trị viên mới truy cập được.'); setLoading(false); return; }
    const load = async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/admin/orders`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) { setError('Không tải được đơn hàng.'); return; }
        const j = await res.json();
        setOrders(Array.isArray(j.data) ? j.data : []);
      } catch { setError('Lỗi kết nối.'); } finally { setLoading(false); }
    };
    load();
  }, [token, authUser?.role, navigate]);

  if (loading) return <section className="admin-page"><p className="admin-loading">Đang tải...</p></section>;
  if (error) return <section className="admin-page"><p className="admin-error">{error}</p></section>;

  const q = searchQuery.trim().toLowerCase();
  const filteredOrders = q ? orders.filter((o) =>
    (o.code && o.code.toLowerCase().includes(q)) ||
    (o.customer_name && o.customer_name.toLowerCase().includes(q)) ||
    (o.customer_email && o.customer_email.toLowerCase().includes(q))
  ) : orders;

  return (
    <section className="admin-page admin-products-page">
      <div className="admin-products-head">
        <h1 className="admin-products-title"><span className="admin-products-title-icon">📋</span>Quản lý đơn hàng</h1>
        <div className="admin-products-head-actions">
          <input
            type="text"
            className="admin-search-input"
            placeholder="Tìm theo mã đơn, tên, email khách hàng..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>
      <div className="admin-products-table-wrap">
        <table className="admin-products-table">
          <thead>
            <tr>
              <th>Mã đơn</th>
              <th>Ngày đặt</th>
              <th>Khách hàng</th>
              <th>Tổng tiền</th>
              <th>Thanh toán</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr><td colSpan={7} className="admin-products-empty">{orders.length === 0 ? 'Chưa có đơn hàng' : 'Không tìm thấy kết quả.'}</td></tr>
            ) : (
              filteredOrders.map((o) => (
                <tr key={o.id}>
                  <td className="admin-table-code">#{o.code}</td>
                  <td>{o.created_at ? new Date(o.created_at).toLocaleString('vi-VN') : '—'}</td>
                  <td>{o.customer_name}<br /><small>{o.customer_email}</small></td>
                  <td className="admin-products-price">{formatVnd(o.grand_total)}</td>
                  <td>{o.payment_method === 'momo' ? 'MoMo' : 'COD'}</td>
                  <td><span className={`admin-table-status admin-table-status-${o.status}`}>{statusLabel[o.status] || o.status}</span></td>
                  <td>
                    {o.status !== 'completed' && o.status !== 'cancelled' ? (
                      <Link to={`/admin/orders/${o.id}`} className="admin-products-action admin-products-action--view" title="Xem chi tiết">👁</Link>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default AdminOrders;
