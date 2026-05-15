/** Nút floating Chat Zalo (không có chatbot AI). */
const ZALO_URL = import.meta.env.VITE_ZALO_URL ?? 'https://zalo.me/0359860761';

const ZaloFloat = () => {
  return (
    <div className="zalo-float-wrap">
      <a
        href={ZALO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="zalo-float-btn"
        title="Chat Zalo"
        aria-label="Chat Zalo"
      >
        Zalo
      </a>
    </div>
  );
};

export default ZaloFloat;
