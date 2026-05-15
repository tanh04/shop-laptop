export const helperText = 'This frontend follows your requested folder structure.';

/** Chuẩn hóa URL ảnh sản phẩm. Ảnh lưu ở dist/uploads/products → truy cập qua /uploads/products/... */
export function resolveProductImage(
  thumbnail: string | null | undefined,
  apiHost: string
): string {
  if (!thumbnail || !String(thumbnail).trim()) return '';
  const t = String(thumbnail).trim();
  if (/^https?:\/\//i.test(t)) return t;
  const normalized = t.replace(/^\/+/, '');
  if (normalized.toLowerCase().startsWith('uploads/')) return `${apiHost}/${normalized}`;
  return `${apiHost}/uploads/products/${normalized}`;
}
