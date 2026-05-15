import { Outlet, useNavigate, useLocation, Link } from 'react-router-dom';

const AdminLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const path = location.pathname;

  const logout = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    navigate('/');
    window.location.reload();
  };

  const authUserJson = localStorage.getItem('auth_user');
  const authUser = authUserJson ? (() => { try { return JSON.parse(authUserJson) as { name?: string }; } catch { return null; } })() : null;
  const displayName = authUser?.name || 'Admin';

  const nav = [
    { to: '/admin', label: 'Dashboard', icon: '📊' },
    { to: '/admin/products', label: 'Sản phẩm', icon: '📦' },
    { to: '/admin/orders', label: 'Đơn hàng', icon: '📋' },
    { to: '/admin/vouchers', label: 'Voucher', icon: '🎫' },
    { to: '/admin/brands', label: 'Hãng sản phẩm', icon: '🏷️' },
    { to: '/admin/banners', label: 'Banner', icon: '🖼️' },
    { to: '/admin/users', label: 'Người dùng', icon: '👥' }
  ];

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <h2 className="admin-sidebar-title">Admin Panel</h2>
        <nav className="admin-sidebar-nav">
          {nav.map((item) => {
            const isActive = item.to === '/admin' ? path === '/admin' : path.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`admin-sidebar-link ${isActive ? 'active' : ''}`}
              >
                <span className="admin-sidebar-icon">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="admin-sidebar-link"
          >
            <span className="admin-sidebar-icon">🌐</span>
            <span>Xem website</span>
          </a>
          <button type="button" className="admin-sidebar-link admin-sidebar-logout" onClick={logout}>
            <span className="admin-sidebar-icon">🚪</span>
            <span>Đăng xuất</span>
          </button>
        </nav>
      </aside>
      <div className="admin-main">
        <header className="admin-main-header">
          <span className="admin-main-greeting">Xin chào, {displayName}</span>
        </header>
        <div className="admin-main-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
};

export default AdminLayout;
