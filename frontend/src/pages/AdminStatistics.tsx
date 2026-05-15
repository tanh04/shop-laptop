import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { resolveProductImage } from '../utils/helper';

type RecentOrder = {
  id: number;
  code: string;
  grand_total: number;
  status: string;
  customer_name: string;
  customer_avatar: string | null;
  product_name: string;
  brand_name: string;
};

type TopProduct = {
  id: number;
  name: string;
  thumbnail: string | null;
  price: number;
  sale_price: number | null;
  total_sold: number;
};

type OutOfStockProduct = { id: number; name: string; price: number };
type LowStockProduct = { id: number; name: string; price: number; stock: number };

type Stats = {
  totalCustomers: number;
  totalProducts: number;
  totalRevenue: number;
  totalOrdersSuccess: number;
  totalInventory: number;
  recentOrders: RecentOrder[];
  topProducts: TopProduct[];
  outOfStockProducts?: OutOfStockProduct[];
  lowStockProducts?: LowStockProduct[];
};

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
const apiHost = apiBaseUrl.replace(/\/api\/?$/, '');
const resolveImage = (thumbnail: string | null | undefined) => resolveProductImage(thumbnail, apiHost);
const PLACEHOLDER_IMG = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"%3E%3Crect fill="%23f3f4f6" width="48" height="48"/%3E%3Ctext x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" fill="%239ca3af" font-size="10"%3E?%3C/text%3E%3C/svg%3E';

const formatVnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;

const orderStatusLabel: Record<string, string> = {
  pending: 'Đang chờ xử lý',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
  unpaid: 'Chưa thanh toán',
  paid: 'Đã thanh toán',
  failed: 'Thất bại'
};

const AdminStatistics = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem('auth_token');
  const authUserJson = localStorage.getItem('auth_user');
  const authUser = authUserJson ? (() => { try { return JSON.parse(authUserJson) as { role?: string }; } catch { return null; } })() : null;

  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      navigate('/auth?redirect=/admin');
      return;
    }
    if (authUser?.role !== 'admin') {
      setError('Chỉ quản trị viên mới truy cập được.');
      setLoading(false);
      return;
    }
    const load = async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/admin/statistics`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.status === 403) {
          setError('Chỉ quản trị viên mới truy cập được.');
          return;
        }
        if (!res.ok) throw new Error('Không tải được thống kê');
        const json = (await res.json()) as { data: Stats };
        setStats(json.data);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [token, authUser?.role, navigate]);

  if (!token) return null;
  if (loading) return <section className="admin-page"><p className="admin-loading">Đang tải thống kê...</p></section>;
  if (error) return <section className="admin-page"><p className="admin-error">{error}</p></section>;
  if (!stats) return null;

  return (
    <section className="admin-page">
      <h1 className="admin-title">Dashboard</h1>

      <div className="admin-cards">
        <div className="admin-card admin-card--blue">
          <span className="admin-card-value">{stats.totalOrdersSuccess}</span>
          <span className="admin-card-label">Tổng đơn hàng</span>
        </div>
        <div className="admin-card admin-card--green">
          <span className="admin-card-value">{stats.totalProducts}</span>
          <span className="admin-card-label">Sản phẩm</span>
        </div>
        <div className="admin-card admin-card--yellow">
          <span className="admin-card-value">{stats.totalCustomers}</span>
          <span className="admin-card-label">Khách hàng</span>
        </div>
        <div className="admin-card admin-card--cyan">
          <span className="admin-card-value">{formatVnd(stats.totalRevenue)}</span>
          <span className="admin-card-label">Doanh thu</span>
        </div>
        <div className="admin-card admin-card--purple">
          <span className="admin-card-value">{stats.totalInventory}</span>
          <span className="admin-card-label">Tồn kho</span>
        </div>
      </div>

      {(stats.outOfStockProducts?.length ?? 0) > 0 && (
        <div className="admin-alert admin-alert--danger">
          <strong>▲ Cảnh báo: Sản phẩm hết hàng</strong>
          <p>Có {stats.outOfStockProducts!.length} sản phẩm đã hết hàng:</p>
          <ul>
            {stats.outOfStockProducts!.map((p) => (
              <li key={p.id}>{p.name} – {formatVnd(p.price)}</li>
            ))}
          </ul>
        </div>
      )}

      {(stats.lowStockProducts?.length ?? 0) > 0 && (
        <div className="admin-alert admin-alert--warning">
          <strong>▲ Cảnh báo: Sản phẩm sắp hết hàng</strong>
          <p>Có {stats.lowStockProducts!.length} sản phẩm sắp hết hàng (≤ 5 sản phẩm):</p>
          <ul>
            {stats.lowStockProducts!.map((p) => (
              <li key={p.id}>{p.name} – Còn {p.stock} sản phẩm – {formatVnd(p.price)}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="admin-dashboard-section">
        <h2 className="admin-section-title">Đơn đặt hàng gần đây</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Id đặt hàng</th>
                <th>Khách hàng</th>
                <th>Sản phẩm</th>
                <th>Số tiền</th>
                <th>Nhà cung cấp</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {(stats.recentOrders || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="admin-table-empty">Chưa có đơn hàng</td>
                </tr>
              ) : (
                (stats.recentOrders || []).map((order) => (
                  <tr key={order.id}>
                    <td className="admin-table-code">#{order.code}</td>
                    <td>
                      <div className="admin-table-customer">
                        <span className="admin-table-avatar">
                          {order.customer_avatar ? (
                            <img src={order.customer_avatar} alt="" />
                          ) : (
                            <span className="admin-table-avatar-placeholder">{order.customer_name.slice(0, 1).toUpperCase()}</span>
                          )}
                        </span>
                        <span>{order.customer_name}</span>
                      </div>
                    </td>
                    <td>
                      <div className="admin-table-product">
                        <span className="admin-table-product-icon">📦</span>
                        <span>{order.product_name}</span>
                      </div>
                    </td>
                    <td className="admin-table-amount">{formatVnd(order.grand_total)}</td>
                    <td>{order.brand_name}</td>
                    <td>
                      <span className={`admin-table-status admin-table-status-${order.status}`}>
                        {orderStatusLabel[order.status] || order.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="admin-dashboard-section">
        <h2 className="admin-section-title">Sản phẩm hàng đầu</h2>
        <div className="admin-top-products">
          {(stats.topProducts || []).length === 0 ? (
            <p className="admin-top-products-empty">Chưa có dữ liệu sản phẩm bán chạy</p>
          ) : (
            (stats.topProducts || []).map((p) => {
              const thumb = resolveImage(p.thumbnail);
              const displayPrice = p.sale_price != null ? p.sale_price : p.price;
              const hasSale = p.sale_price != null && p.sale_price < p.price;
              return (
                <div key={p.id} className="admin-top-product-card">
                  <div className="admin-top-product-img-wrap">
                    <img
                      src={thumb || PLACEHOLDER_IMG}
                      alt={p.name}
                      className="admin-top-product-img"
                      onError={(e) => { e.currentTarget.src = PLACEHOLDER_IMG; }}
                    />
                  </div>
                  <p className="admin-top-product-name">{p.name}</p>
                  <div className="admin-top-product-prices">
                    {hasSale && <span className="admin-top-product-old">{formatVnd(p.price)}</span>}
                    <span className="admin-top-product-price">{formatVnd(displayPrice)}</span>
                  </div>
                  {p.total_sold > 0 && <span className="admin-top-product-sold">Đã bán: {p.total_sold}</span>}
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};

export default AdminStatistics;
