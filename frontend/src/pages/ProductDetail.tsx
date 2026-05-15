import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { addToCart } from '../utils/cart';
import { resolveProductImage } from '../utils/helper';

type ApiProductDetail = {
  id: number;
  name: string;
  brand?: string;
  category?: string;
  price: number;
  salePrice?: number | null;
  stock?: number;
  thumbnail: string;
  description?: string | null;
  specs?: Record<string, string | null>;
};

type ProductReviewItem = {
  stars: number;
  content: string;
  createdAt: string;
  userName: string;
};

const ProductDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [product, setProduct] = useState<ApiProductDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [reviews, setReviews] = useState<{ list: ProductReviewItem[]; averageStars: number; total: number }>({ list: [], averageStars: 0, total: 0 });

  const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
  const apiHost = apiBaseUrl.replace(/\/api\/?$/, '');

  useEffect(() => {
    if (!id) return;

    const controller = new AbortController();

    const loadDetail = async () => {
      try {
        setLoading(true);
        setError('');

        const response = await fetch(`${apiBaseUrl}/products/${id}`, { signal: controller.signal });
        const data = (await response.json()) as { data?: ApiProductDetail; message?: string };

        if (!response.ok || !data.data) {
          throw new Error(data.message || 'Không thể tải chi tiết sản phẩm.');
        }

        setProduct(data.data);
      } catch (detailError) {
        if ((detailError as Error).name !== 'AbortError') {
          setError((detailError as Error).message);
        }
      } finally {
        setLoading(false);
      }
    };

    loadDetail();

    return () => controller.abort();
  }, [apiBaseUrl, id]);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const loadReviews = async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/products/${id}/reviews`, { signal: controller.signal });
        const json = (await res.json()) as { data?: { list: ProductReviewItem[]; averageStars: number; total: number } };
        if (res.ok && json.data) {
          setReviews({
            list: json.data.list.map((r) => ({ ...r, createdAt: r.createdAt ?? '' })),
            averageStars: json.data.averageStars ?? 0,
            total: json.data.total ?? 0
          });
        }
      } catch (_e) {
        if ((_e as Error).name !== 'AbortError') {
          setReviews({ list: [], averageStars: 0, total: 0 });
        }
      }
    };
    loadReviews();
    return () => controller.abort();
  }, [apiBaseUrl, id]);

  useEffect(() => {
    if (product?.stock != null && product.stock > 0 && quantity > product.stock) {
      setQuantity(product.stock);
    }
  }, [product?.stock, quantity]);

  const maxQty = Math.max(1, product?.stock ?? 1);
  const effectiveQty = Math.min(quantity, maxQty);

  const handleAddToCart = async () => {
    if (!product) return;
    const token = localStorage.getItem('auth_token');
    if (token) {
      try {
        const res = await fetch(`${apiBaseUrl}/auth/profile`, { headers: { Authorization: `Bearer ${token}` } });
        const json = (await res.json()) as { data?: { email_verified?: boolean } };
        if (res.ok && json.data?.email_verified === false) {
          alert('Vui lòng xác thực email để thêm sản phẩm vào giỏ hàng. Kiểm tra hộp thư hoặc spam.');
          return;
        }
      } catch {
        // Nếu lỗi mạng vẫn cho thêm giỏ
      }
    }
    addToCart({
      id: product.id,
      name: product.name,
      price: product.salePrice ?? product.price,
      thumbnail: product.thumbnail,
      quantity: effectiveQty
    });
    alert('Đã thêm sản phẩm vào giỏ hàng.');
  };

  const handleBuyNow = async () => {
    if (!product) return;
    const token = localStorage.getItem('auth_token');
    if (token) {
      try {
        const res = await fetch(`${apiBaseUrl}/auth/profile`, { headers: { Authorization: `Bearer ${token}` } });
        const json = (await res.json()) as { data?: { email_verified?: boolean } };
        if (res.ok && json.data?.email_verified === false) {
          alert('Vui lòng xác thực email để mua hàng. Kiểm tra hộp thư hoặc spam.');
          return;
        }
      } catch {
        // Nếu lỗi mạng vẫn cho tiếp tục
      }
    }
    sessionStorage.setItem(
      'buy_now_item',
      JSON.stringify({
        id: product.id,
        name: product.name,
        price: product.salePrice ?? product.price,
        thumbnail: product.thumbnail,
        quantity: effectiveQty
      })
    );
    navigate('/checkout');
  };

  if (loading) {
    return (
      <section className="product-detail-page">
        <p>Đang tải thông tin sản phẩm...</p>
      </section>
    );
  }

  if (error || !product) {
    return (
      <section className="product-detail-page">
        <p>{error || 'Không tìm thấy sản phẩm.'}</p>
        <button type="button" onClick={() => navigate(-1)}>
          Quay lại
        </button>
      </section>
    );
  }

  const displayPrice = product.salePrice ?? product.price;

  const specsEntries = product.specs
    ? Object.entries(product.specs).filter(([, value]) => Boolean(value))
    : [];

  return (
    <section className="product-detail-page">
      <div className="product-detail-header">
        <button type="button" className="back-btn" onClick={() => navigate(-1)}>
          ← Quay lại
        </button>
      </div>

      <div className="product-detail-layout">
        <div className="product-detail-image">
          <img src={resolveProductImage(product.thumbnail, apiHost) || product.thumbnail} alt={product.name} />
        </div>

        <div className="product-detail-main">
          <h1 className="product-detail-title">{product.name}</h1>
          <p className="product-detail-meta">
            Hãng: {product.brand || 'Đang cập nhật'} • Danh mục: {product.category || 'Đang cập nhật'}
          </p>

          <div className="product-detail-price-box">
            <p className="product-detail-price">{displayPrice.toLocaleString('vi-VN')} đ</p>
            {product.salePrice && product.salePrice < product.price && (
              <p className="product-detail-old-price">{product.price.toLocaleString('vi-VN')} đ</p>
            )}
          </div>

          <div className="product-detail-actions">
            <div className="quantity-control">
              <span>Số lượng</span>
              <div className="quantity-input">
                <button
                  type="button"
                  onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={maxQty}
                  value={quantity}
                  onChange={(event) => {
                    const value = Number(event.target.value) || 1;
                    setQuantity(Math.max(1, Math.min(maxQty, value)));
                  }}
                />
                <button
                  type="button"
                  disabled={quantity >= maxQty}
                  onClick={() => setQuantity((prev) => Math.min(maxQty, prev + 1))}
                >
                  +
                </button>
              </div>
              {maxQty < 100 && <span className="product-detail-stock-note">Còn {maxQty} sản phẩm</span>}
            </div>

            <div className="action-buttons">
              <button type="button" className="btn-add-cart" onClick={handleAddToCart}>
                Thêm vào giỏ hàng
              </button>
              <button type="button" className="btn-buy-now" onClick={handleBuyNow}>
                Mua ngay
              </button>
            </div>
          </div>
        </div>
      </div>

      <section className="product-detail-section">
        <h2>Thông số kỹ thuật</h2>
        {specsEntries.length === 0 && <p>Thông số kỹ thuật đang được cập nhật.</p>}
        {specsEntries.length > 0 && (
          <table className="specs-table">
            <tbody>
              {specsEntries.map(([key, value]) => (
                <tr key={key}>
                  <th>{key}</th>
                  <td>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="product-detail-section">
        <h2>Mô tả</h2>
        <p>{product.description || 'Mô tả sản phẩm đang được cập nhật.'}</p>
      </section>

      <section className="product-detail-section product-detail-reviews">
        <h2>Đánh giá sản phẩm</h2>
        {reviews.total === 0 ? (
          <p className="product-detail-reviews-empty">Chưa có đánh giá nào.</p>
        ) : (
          <>
            <div className="product-detail-reviews-summary">
              <span className="product-detail-reviews-average">{reviews.averageStars.toFixed(1)}</span>
              <span className="product-detail-reviews-stars" aria-label={`${reviews.averageStars} sao`}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <span key={star} className={reviews.averageStars >= star ? 'product-detail-review-star active' : 'product-detail-review-star'}>
                    ★
                  </span>
                ))}
              </span>
              <span className="product-detail-reviews-count">({reviews.total} đánh giá)</span>
            </div>
            <ul className="product-detail-reviews-list">
              {reviews.list.map((r, idx) => (
                <li key={idx} className="product-detail-review-item">
                  <div className="product-detail-review-item-head">
                    <span className="product-detail-review-item-name">{r.userName}</span>
                    <span className="product-detail-review-item-stars" aria-label={`${r.stars} sao`}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <span key={s} className={r.stars >= s ? 'active' : ''}>★</span>
                      ))}
                    </span>
                    {r.createdAt && (
                      <span className="product-detail-review-item-date">
                        {new Date(r.createdAt).toLocaleDateString('vi-VN')}
                      </span>
                    )}
                  </div>
                  <p className="product-detail-review-item-content">{r.content}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </section>
  );
};

export default ProductDetail;

