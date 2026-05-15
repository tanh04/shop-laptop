import { FormEvent, useState } from 'react';

const Auth = () => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';

  const submitAuth = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setMessage('');
    setError('');

    try {
      const endpoint = mode === 'register' ? `${apiBaseUrl}/auth/register` : `${apiBaseUrl}/auth/login`;

      const payload =
        mode === 'register'
          ? { name, email, phone, password }
          : { email, password };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = (await response.json()) as {
        message?: string;
        data?: { token: string; user: { name: string; email: string } };
      };

      if (!response.ok) {
        throw new Error(data.message || 'Có lỗi xảy ra.');
      }

      if (mode === 'register') {
        setMessage(data.message || 'Đăng ký thành công. Hãy xác nhận email trước khi đăng nhập.');
        setPassword('');
      } else {
        if (data.data?.token) {
          localStorage.setItem('auth_token', data.data.token);
          localStorage.setItem('auth_user', JSON.stringify(data.data.user));
        }
        window.location.href = '/';
      }
    } catch (submitError) {
      setError((submitError as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-card">
        <div className="auth-tabs">
          <button
            type="button"
            className={mode === 'login' ? 'auth-tab active' : 'auth-tab'}
            onClick={() => {
              setMode('login');
              setError('');
              setMessage('');
            }}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'auth-tab active' : 'auth-tab'}
            onClick={() => {
              setMode('register');
              setError('');
              setMessage('');
            }}
          >
            Đăng ký
          </button>
        </div>

        <form onSubmit={submitAuth} className="auth-form">
          {mode === 'register' && (
            <label>
              Họ tên
              <input value={name} onChange={(event) => setName(event.target.value)} required />
            </label>
          )}

          <label>
            Email
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>

          {mode === 'register' && (
            <label>
              Số điện thoại
              <input value={phone} onChange={(event) => setPhone(event.target.value)} />
            </label>
          )}

          <label>
            Mật khẩu
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>

          {message && <p className="auth-message">{message}</p>}
          {error && <p className="auth-error">{error}</p>}

          <button type="submit" className="auth-submit" disabled={submitting}>
            {submitting ? 'Đang xử lý...' : mode === 'register' ? 'Tạo tài khoản' : 'Đăng nhập'}
          </button>
        </form>
      </div>
    </section>
  );
};

export default Auth;
