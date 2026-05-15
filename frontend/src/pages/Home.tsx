import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { addToCart } from '../utils/cart';
import { resolveProductImage } from '../utils/helper';

type ApiProduct = {
  id: number;
  name: string;
  price: number;
  salePrice?: number | null;
  brand: string;
  category: string;
  thumbnail: string;
};

type SortOption = 'latest' | 'priceAsc' | 'priceDesc' | 'nameAsc';

type BannerItem = {
  id: number;
  title: string;
  image_url: string;
  link_url: string;
  position: string;
  sort_order: number;
};

const PAGE_SIZE = 15;

const Home = () => {
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [selectedBannerIndex, setSelectedBannerIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('Tất cả');
  const [sortBy, setSortBy] = useState<SortOption>('latest');
  const [emailVerified, setEmailVerified] = useState<boolean | null>(null);
  const navigate = useNavigate();
  const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
  const apiHost = apiBaseUrl.replace(/\/api\/?$/, '');
  const token = localStorage.getItem('auth_token');

  const resolveBannerImage = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    return `${apiHost}${url.startsWith('/') ? url : `/${url}`}`;
  };

  const handleBannerClick = (linkUrl: string) => {
    const link = (linkUrl || '').trim();
    if (!link) return;
    if (link.startsWith('http')) {
      window.open(link, '_blank');
    } else {
      navigate(link.startsWith('/') ? link : `/${link}`);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    const loadData = async () => {
      try {
        setLoading(true);
        setError('');

        const [productsRes, bannersRes] = await Promise.all([
          fetch(`${apiBaseUrl}/products`, { signal: controller.signal }),
          fetch(`${apiBaseUrl}/banners`, { signal: controller.signal })
        ]);

        if (!productsRes.ok) throw new Error('Cannot fetch API data');
        const productsData = (await productsRes.json()) as { data: ApiProduct[] };
        setProducts(productsData.data);

        if (bannersRes.ok) {
          const bannersData = (await bannersRes.json()) as { data: BannerItem[] };
          setBanners(Array.isArray(bannersData.data) ? bannersData.data : []);
        }
      } catch (fetchError) {
        if ((fetchError as Error).name !== 'AbortError') {
          setError('Không thể tải dữ liệu từ backend.');
        }
      } finally {
        setLoading(false);
      }
    };

    loadData();

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!token) {
      setEmailVerified(null);
      return;
    }
    fetch(`${apiBaseUrl}/auth/profile`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((j: { data?: { email_verified?: boolean } }) => {
        if (j.data && typeof j.data.email_verified === 'boolean') setEmailVerified(j.data.email_verified);
        else setEmailVerified(true);
      })
      .catch(() => setEmailVerified(true));
  }, [token, apiBaseUrl]);

  const brands = ['Tất cả', ...Array.from(new Set(products.map((product) => product.brand).filter(Boolean)))];

  const filteredProducts = products
    .filter((product) => {
      const matchesBrand = selectedBrand === 'Tất cả' || product.brand === selectedBrand;
      const normalizedName = product.name.toLowerCase();
      const normalizedKeyword = searchText.trim().toLowerCase();
      const matchesSearch = !normalizedKeyword || normalizedName.includes(normalizedKeyword);
      return matchesBrand && matchesSearch;
    })
    .sort((productA, productB) => {
      const priceA = productA.salePrice ?? productA.price;
      const priceB = productB.salePrice ?? productB.price;

      if (sortBy === 'priceAsc') {
        return priceA - priceB;
      }

      if (sortBy === 'priceDesc') {
        return priceB - priceA;
      }

      if (sortBy === 'nameAsc') {
        return productA.name.localeCompare(productB.name, 'vi');
      }

      return productB.id - productA.id;
    });

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const startIndex = (page - 1) * PAGE_SIZE;
  const pagedProducts = filteredProducts.slice(startIndex, startIndex + PAGE_SIZE);

  const changePage = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages) {
      return;
    }
    setPage(nextPage);
  };

  const changeBrand = (brand: string) => {
    setSelectedBrand(brand);
    setPage(1);
  };

  const changeSort = (nextSort: SortOption) => {
    setSortBy(nextSort);
    setPage(1);
  };

  const currentBanner = banners.length > 0 ? banners[selectedBannerIndex % banners.length] : null;
  const subBanners = banners.length <= 1 ? [] : banners.slice(0, 4);

  const handleAddToCart = (item: ApiProduct) => {
    const displayPrice = item.salePrice ?? item.price;
    if (token && emailVerified === false) {
      alert('Vui lòng xác thực email để thêm sản phẩm vào giỏ hàng. Kiểm tra hộp thư hoặc spam.');
      return;
    }
    addToCart({
      id: item.id,
      name: item.name,
      price: displayPrice,
      thumbnail: item.thumbnail
    });
  };

  return (
    <section className="home-page">
      {token && emailVerified === false && (
        <div className="home-verify-banner">
          Vui lòng xác thực email để thêm sản phẩm vào giỏ và đặt hàng. Kiểm tra hộp thư (hoặc spam) và bấm link xác nhận trong email đăng ký.
        </div>
      )}
      {banners.length > 0 && (
        <>
          <div
            className="hero-banner"
            role="button"
            tabIndex={0}
            onClick={() => handleBannerClick(currentBanner?.link_url ?? '')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleBannerClick(currentBanner?.link_url ?? ''); }}
            style={{ cursor: currentBanner?.link_url ? 'pointer' : 'default' }}
          >
            <img src={resolveBannerImage(currentBanner?.image_url ?? '')} alt={currentBanner?.title ?? 'Banner'} />
          </div>

          {subBanners.length > 0 && (
            <div className="sub-banners">
              {subBanners.map((b, i) => (
                <button
                  type="button"
                  key={b.id}
                  className={`sub-banner-thumb ${i === selectedBannerIndex ? 'active' : ''}`}
                  onClick={() => setSelectedBannerIndex(i)}
                  aria-label={`Chọn banner ${i + 1}`}
                >
                  <img src={resolveBannerImage(b.image_url)} alt={b.title || `Banner ${i + 1}`} />
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <section className="products-section">
        <div className="filter-panel">
          <div className="search-row">
            <input
              type="text"
              className="search-input"
              placeholder="Tìm sản phẩm..."
              value={searchText}
              onChange={(event) => {
                setSearchText(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <p className="filter-label">Lọc theo thương hiệu</p>
          <div className="brand-filters">
            {brands.map((brand) => (
              <button
                type="button"
                key={brand}
                className={selectedBrand === brand ? 'filter-btn active' : 'filter-btn'}
                onClick={() => changeBrand(brand)}
              >
                {brand}
              </button>
            ))}
          </div>

          <p className="filter-label">Sắp xếp theo</p>
          <div className="sort-filters">
            <button
              type="button"
              className={sortBy === 'latest' ? 'filter-btn active' : 'filter-btn'}
              onClick={() => changeSort('latest')}
            >
              Mới nhất
            </button>
            <button
              type="button"
              className={sortBy === 'priceAsc' ? 'filter-btn active' : 'filter-btn'}
              onClick={() => changeSort('priceAsc')}
            >
              Giá: Thấp → Cao
            </button>
            <button
              type="button"
              className={sortBy === 'priceDesc' ? 'filter-btn active' : 'filter-btn'}
              onClick={() => changeSort('priceDesc')}
            >
              Giá: Cao → Thấp
            </button>
            <button
              type="button"
              className={sortBy === 'nameAsc' ? 'filter-btn active' : 'filter-btn'}
              onClick={() => changeSort('nameAsc')}
            >
              Tên A-Z
            </button>
          </div>
        </div>

        <h2 className="section-title">Danh sách laptop</h2>
        {loading && <p>Đang tải sản phẩm...</p>}
        {error && <p>{error}</p>}

        {!loading && !error && (
          <>
            <div className="product-grid">
              {pagedProducts.map((item) => {
                const displayPrice = item.salePrice ?? item.price;

                const isHot = Boolean(item.salePrice && item.salePrice < item.price);

                return (
                  <article key={item.id} className="product-card">
                    <div className="product-card-image-wrap">
                      {isHot && <span className="product-badge-hot">Hot</span>}
                      <img
                        src={resolveProductImage(item.thumbnail, apiHost) || `${apiHost}/uploads/products/no-image.jpg`}
                        alt={item.name}
                      />
                    </div>
                    <h3>{item.name}</h3>
                    <p className="product-meta">
                      {item.brand} • {item.category}
                    </p>
                    <div className="product-prices">
                      {item.salePrice && item.salePrice < item.price && (
                        <p className="product-old-price">{item.price.toLocaleString('vi-VN')} đ</p>
                      )}
                      <p className="product-price">{displayPrice.toLocaleString('vi-VN')} đ</p>
                    </div>
                    <div className="product-card-actions">
                      <button
                        type="button"
                        className="view-btn"
                        onClick={() => navigate(`/products/${item.id}`)}
                      >
                        Xem chi tiết
                      </button>
                      <button
                        type="button"
                        className="add-cart-btn"
                        onClick={() => handleAddToCart(item)}
                      >
                        Thêm giỏ
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="pagination">
              <button type="button" onClick={() => changePage(page - 1)} disabled={page === 1}>
                ‹
              </button>
              {Array.from({ length: totalPages }).map((_, index) => {
                const pageNumber = index + 1;
                return (
                  <button
                    type="button"
                    key={pageNumber}
                    className={page === pageNumber ? 'active' : ''}
                    onClick={() => changePage(pageNumber)}
                  >
                    {pageNumber}
                  </button>
                );
              })}
              <button type="button" onClick={() => changePage(page + 1)} disabled={page === totalPages}>
                ›
              </button>
            </div>
          </>
        )}
      </section>
    </section>
  );
};

export default Home;
