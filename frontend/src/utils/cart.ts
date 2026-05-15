export type CartItem = {
  id: number;
  name: string;
  price: number;
  thumbnail: string;
  quantity: number;
};

const CART_KEY = 'cart_items';

const readCart = (): CartItem[] => {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
};

export const getCart = (): CartItem[] => readCart();

export const updateQuantity = (productId: number, quantity: number) => {
  if (quantity < 1) return;
  const cart = readCart();
  const index = cart.findIndex((item) => item.id === productId);
  if (index >= 0) {
    cart[index].quantity = quantity;
    writeCart(cart);
  }
};

export const removeItem = (productId: number) => {
  const cart = readCart().filter((item) => item.id !== productId);
  writeCart(cart);
};

export const removeItems = (productIds: number[]) => {
  const set = new Set(productIds);
  const cart = readCart().filter((item) => !set.has(item.id));
  writeCart(cart);
};

const writeCart = (items: CartItem[]) => {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
};

export const addToCart = (item: Omit<CartItem, 'quantity'> & { quantity?: number }) => {
  const quantity = item.quantity ?? 1;
  const cart = readCart();
  const existingIndex = cart.findIndex((cartItem) => cartItem.id === item.id);

  if (existingIndex >= 0) {
    cart[existingIndex].quantity += quantity;
  } else {
    cart.push({
      ...item,
      quantity
    });
  }

  writeCart(cart);
};

