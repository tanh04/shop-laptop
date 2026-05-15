import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

const VerifyEmail = () => {
  const [searchParams] = useSearchParams();
  const [message, setMessage] = useState('Đang xác minh email...');
  const [error, setError] = useState('');

  const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';

  useEffect(() => {
    const token = searchParams.get('token') ?? '';

    if (!token) {
      setError('Thiếu token xác minh.');
      setMessage('');
      return;
    }

    const verify = async () => {
      try {
        const response = await fetch(`${apiBaseUrl}/auth/verify-email?token=${encodeURIComponent(token)}`);
        const data = (await response.json()) as { message?: string };

        if (!response.ok) {
          throw new Error(data.message || 'Xác minh thất bại.');
        }

        setMessage(data.message || 'Xác minh thành công. Bạn có thể đăng nhập.');
      } catch (verifyError) {
        setError((verifyError as Error).message);
        setMessage('');
      }
    };

    verify();
  }, [apiBaseUrl, searchParams]);

  return (
    <section className="auth-page">
      <div className="auth-card">
        <h2>Xác nhận email</h2>
        {message && <p className="auth-message">{message}</p>}
        {error && <p className="auth-error">{error}</p>}
        <a href="/auth" className="go-auth-link">Đi đến trang đăng nhập</a>
      </div>
    </section>
  );
};

export default VerifyEmail;
