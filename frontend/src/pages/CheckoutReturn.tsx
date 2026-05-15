import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
const BUY_NOW_KEY = 'buy_now_item';

const CheckoutReturn = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'success' | 'fail' | 'pending'>('pending');

  useEffect(() => {
    const success = searchParams.get('success');
    const resultCode = searchParams.get('resultCode');
    const orderId = searchParams.get('orderId');
    const codeParam = searchParams.get('code');
    const requestId = searchParams.get('requestId');
    const message = searchParams.get('message');
    const payType = searchParams.get('payType');
    const responseTime = searchParams.get('responseTime');

    // MoMo redirect URL đôi khi có thể chứa query khác (ví dụ success=1).
    // Chỉ coi success=1 là COD khi KHÔNG có dấu hiệu redirect từ MoMo.
    const isMomoReturn = Boolean(orderId || resultCode || requestId || message || payType || responseTime);

    // Có orderId từ Momo → luôn gọi API xác nhận; thiếu resultCode hoặc resultCode !== 0 → hủy đơn.
    if (orderId && isMomoReturn) {
      const code = resultCode !== null && resultCode !== undefined && resultCode !== ''
        ? Number(resultCode)
        : 99;
      const token = localStorage.getItem('auth_token');
      if (token) {
        fetch(`${apiBaseUrl}/orders/confirm-momo-redirect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ orderId, resultCode: code })
        }).catch(() => {});
      }
      if (code === 0) {
        setStatus('success');
        if (sessionStorage.getItem(BUY_NOW_KEY)) {
          sessionStorage.removeItem(BUY_NOW_KEY);
        } else {
          localStorage.removeItem('cart_items');
        }
      } else {
        setStatus('fail');
      }
      return;
    }

    if (!isMomoReturn && success === '1' && !orderId && codeParam) {
      setStatus('success');
      if (sessionStorage.getItem(BUY_NOW_KEY)) {
        sessionStorage.removeItem(BUY_NOW_KEY);
      } else {
        localStorage.removeItem('cart_items');
      }
      return;
    }

    if (isMomoReturn) {
      setStatus('pending');
    }
  }, [searchParams]);

  const orderCode = searchParams.get('code') || searchParams.get('orderId') || '';

  return (
    <section className="checkout-return-page">
      <h1 className="checkout-title">
        {status === 'success' && 'Đặt hàng thành công'}
        {status === 'fail' && 'Thanh toán thất bại'}
        {status === 'pending' && 'Đang xử lý'}
      </h1>
      {status === 'success' && (
        <>
          <p className="checkout-return-message">
            Đơn hàng của bạn đã được ghi nhận.
            {orderCode && (
              <span> Mã đơn: <strong>{orderCode}</strong></span>
            )}
          </p>
          <button type="button" className="checkout-btn-primary" onClick={() => navigate('/')}>
            Về trang chủ
          </button>
        </>
      )}
      {status === 'fail' && (
        <>
          <p className="checkout-return-message">Giao dịch MoMo không thành công. Bạn có thể thử lại hoặc chọn thanh toán COD.</p>
          <button type="button" className="checkout-btn-primary" onClick={() => navigate('/checkout')}>
            Quay lại thanh toán
          </button>
        </>
      )}
      {status === 'pending' && (
        <>
          <p className="checkout-return-message">Đang chờ xác nhận từ MoMo. Nếu đã thanh toán, đơn hàng sẽ được cập nhật trong giây lát.</p>
          <button type="button" className="checkout-btn-primary" onClick={() => navigate('/')}>
            Về trang chủ
          </button>
        </>
      )}
    </section>
  );
};

export default CheckoutReturn;
