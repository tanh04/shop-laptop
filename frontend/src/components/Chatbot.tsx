import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api';
const ZALO_URL = import.meta.env.VITE_ZALO_URL ?? 'https://zalo.me/0359860761';

function resolveProductImage(thumbnail: string, host: string): string {
  if (!thumbnail) return '';
  if (thumbnail.startsWith('http')) return thumbnail;
  return `${host.replace(/\/api\/?$/, '')}/uploads/products/${encodeURIComponent(thumbnail.split('/').pop() || thumbnail)}`;
}

type Product = {
  id: number;
  name: string;
  brand: string;
  category: string;
  price: number;
  salePrice: number | null;
  thumbnail: string;
  specs?: { ram?: string | null; cpu?: string | null };
};

type ChatMessage = {
  role: 'user' | 'bot';
  text: string;
  products?: Product[];
};

const MIN_WIDTH = 320;
const MIN_HEIGHT = 300;
const MAX_WIDTH = 600;
const MAX_HEIGHT_PCT = 0.85;
const DEFAULT_WIDTH = 380;
const DEFAULT_HEIGHT = 480;

const Chatbot = () => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [panelSize, setPanelSize] = useState({ w: DEFAULT_WIDTH, h: DEFAULT_HEIGHT });
  const [resizing, setResizing] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const resizeStartRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: MouseEvent) => {
      const start = resizeStartRef.current;
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      let w = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, start.w + dx));
      let h = Math.min(window.innerHeight * MAX_HEIGHT_PCT, Math.max(MIN_HEIGHT, start.h + dy));
      setPanelSize({ w, h });
    };
    const onUp = () => {
      setResizing(false);
      resizeStartRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizing]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setLoading(true);
    try {
      const res = await fetch(`${apiBaseUrl}/chatbot/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });
      const json = (await res.json()) as { data?: { message?: string; products?: Product[] } };
      const data = json.data;
      const reply = data?.message ?? 'Mình chưa hiểu. Bạn thử nói rõ hơn hoặc nhắn Zalo nhé.';
      const products = data?.products ?? [];
      setMessages((prev) => [...prev, { role: 'bot', text: reply, products }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'bot', text: 'Lỗi kết nối. Bạn thử lại hoặc nhắn Zalo nhé.', products: [] }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const formatPrice = (p: number) => new Intl.NumberFormat('vi-VN').format(p) + '₫';

  return (
    <div className="chatbot-floating-wrap">
      <a
        href={ZALO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="chatbot-zalo-circle"
        title="Chat Zalo"
        aria-label="Chat Zalo"
      >
        Zalo
      </a>
      <button
        type="button"
        className="chatbot-toggle"
        onClick={() => setOpen((o) => !o)}
        title="Chat tư vấn"
        aria-label="Mở chat"
      >
        💬
      </button>
      {open && (
        <div
          className="chatbot-panel"
          style={{ width: panelSize.w, height: panelSize.h, minWidth: MIN_WIDTH, minHeight: MIN_HEIGHT }}
        >
          <div className="chatbot-header">
            <span>Chatbot tư vấn laptop</span>
            <a href={ZALO_URL} target="_blank" rel="noopener noreferrer" className="chatbot-zalo-btn">
              Chat Zalo
            </a>
          </div>
          <div className="chatbot-messages" ref={listRef}>
            {messages.length === 0 && (
              <div className="chatbot-msg chatbot-msg-bot">
                <p className="chatbot-msg-text">
                  Chào bạn! Bạn có thể hỏi ram/cpu là gì, hoặc nói loại máy (gaming, văn phòng, đồ họa), hãng hay mức giá để mình gợi ý danh sách phù hợp nhé.
                </p>
              </div>
            )}
            {messages.map((msg, i) => (
              <div key={i} className={`chatbot-msg chatbot-msg-${msg.role}`}>
                <p className="chatbot-msg-text">{msg.text}</p>
                {msg.products && msg.products.length > 0 && (
                  <div className="chatbot-products">
                    {msg.products.map((p) => (
                      <button
                        type="button"
                        key={p.id}
                        className="chatbot-product-card"
                        onClick={() => {
                          navigate(`/products/${p.id}`);
                          setOpen(false);
                        }}
                      >
                        {p.thumbnail && (
                          <img
                            src={resolveProductImage(p.thumbnail, apiBaseUrl)}
                            alt=""
                            className="chatbot-product-img"
                          />
                        )}
                        <div className="chatbot-product-info">
                          <span className="chatbot-product-name">{p.name}</span>
                          <span className="chatbot-product-meta">{p.brand} • {p.category}</span>
                          {(p.specs?.ram || p.specs?.cpu) && (
                            <span className="chatbot-product-specs">
                              {[p.specs.ram, p.specs.cpu].filter(Boolean).join(' • ')}
                            </span>
                          )}
                          <span className="chatbot-product-price">
                            {p.salePrice != null ? formatPrice(p.salePrice) : formatPrice(p.price)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="chatbot-msg chatbot-msg-bot">
                <p className="chatbot-msg-text">Đang tìm kiếm...</p>
              </div>
            )}
          </div>
          <div className="chatbot-input-wrap">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && send()}
              placeholder="Nhập câu hỏi hoặc từ khóa..."
              className="chatbot-input"
            />
            <button type="button" className="chatbot-send" onClick={send} disabled={loading}>
              Gửi
            </button>
          </div>
          <div
            className="chatbot-resize-handle"
            title="Kéo để thay đổi kích thước"
            onMouseDown={(e) => {
              e.preventDefault();
              setResizing(true);
              resizeStartRef.current = { x: e.clientX, y: e.clientY, w: panelSize.w, h: panelSize.h };
            }}
          />
        </div>
      )}
    </div>
  );
};

export default Chatbot;
