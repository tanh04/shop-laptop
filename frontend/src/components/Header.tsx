import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const Header = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const authUserJson = localStorage.getItem('auth_user');
  const authUser = authUserJson ? (() => { try { return JSON.parse(authUserJson) as { name?: string; role?: string }; } catch { return null; } })() : null;
  const displayName = authUser?.name || 'Tài khoản';
  const isAdmin = authUser?.role === 'admin';

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountMenuOpen(false);
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  const logout = () => {
    setAccountMenuOpen(false);
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    navigate('/');
    window.location.reload();
  };

  return (
    <>
      <header className="topbar">
        <button className="menu-toggle" onClick={() => setIsMenuOpen(true)} type="button" aria-label="Open menu">
          ☰
        </button>
        <h1 className="brand" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
          Laptop Shop
        </h1>
        {isAdmin ? (
          <div className="auth-actions auth-actions--admin">
            <button type="button" className="auth-btn auth-btn-logout" onClick={logout}>
              Đăng xuất
            </button>
          </div>
        ) : (
          <div className="auth-actions">
            {!authUserJson ? (
              <>
                <button className="auth-btn" type="button" onClick={() => navigate('/auth')}>Đăng nhập</button>
                <button className="auth-btn auth-btn-primary" type="button" onClick={() => navigate('/auth')}>Đăng ký</button>
              </>
            ) : (
              <div className="account-dropdown" ref={accountRef}>
                <button
                  type="button"
                  className="auth-btn account-name-btn"
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="true"
                >
                  {displayName} ▾
                </button>
                {accountMenuOpen && (
                  <div className="account-menu">
                    <button
                      type="button"
                      className="account-menu-item"
                      onClick={() => { setAccountMenuOpen(false); setIsMenuOpen(false); navigate('/profile'); }}
                    >
                      Hồ sơ cá nhân
                    </button>
                    <button type="button" className="account-menu-item" onClick={logout}>
                      Đăng xuất
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </header>

      <div className={`backdrop ${isMenuOpen ? 'show' : ''}`} onClick={() => setIsMenuOpen(false)} />
      <aside className={`side-menu ${isMenuOpen ? 'open' : ''}`}>
        <div className="side-menu-head">
          <strong>{isAdmin ? 'Menu Admin' : 'Menu'}</strong>
          <button type="button" onClick={() => setIsMenuOpen(false)} className="close-menu">
            ✕
          </button>
        </div>
        <ul>
          {isAdmin ? (
            <>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { navigate('/'); setIsMenuOpen(false); }}>
                  🏠 Trang chủ
                </button>
              </li>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { navigate('/admin'); setIsMenuOpen(false); }}>
                  📊 Thống kê
                </button>
              </li>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { navigate('/admin/products'); setIsMenuOpen(false); }}>
                  📦 Quản lý Sản phẩm
                </button>
              </li>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { setIsMenuOpen(false); logout(); }}>
                  Đăng xuất
                </button>
              </li>
            </>
          ) : authUserJson ? (
            <>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { navigate('/profile'); setIsMenuOpen(false); }}>
                  👤 Hồ sơ cá nhân
                </button>
              </li>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { navigate('/cart'); setIsMenuOpen(false); }}>
                  🛒 Giỏ hàng
                </button>
              </li>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { navigate('/orders'); setIsMenuOpen(false); }}>
                  📋 Lịch sử mua hàng
                </button>
              </li>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { setIsMenuOpen(false); logout(); }}>
                  Đăng xuất
                </button>
              </li>
            </>
          ) : (
            <>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { navigate('/auth'); setIsMenuOpen(false); }}>
                  🔑 Đăng nhập
                </button>
              </li>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { navigate('/auth'); setIsMenuOpen(false); }}>
                  📝 Đăng ký
                </button>
              </li>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { navigate('/cart'); setIsMenuOpen(false); }}>
                  🛒 Giỏ hàng
                </button>
              </li>
              <li>
                <button type="button" className="side-menu-link" onClick={() => { navigate('/orders'); setIsMenuOpen(false); }}>
                  📋 Lịch sử mua hàng
                </button>
              </li>
            </>
          )}
        </ul>
      </aside>
    </>
  );
};

export default Header;
