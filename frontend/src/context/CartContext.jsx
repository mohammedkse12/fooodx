import { createContext, useContext, useEffect, useState } from 'react'

// السلة: قائمة { productId, quantity, selected } وتُحفظ في المتصفح
// الكمية بالصناديق، و selected تعني أن العنصر ضمن الطلب الحالي
const KEY = 'foodx-cart'
const CartContext = createContext(null)

function load() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(list) ? list.filter((i) => Number.isInteger(i.productId) && i.quantity > 0) : []
  } catch {
    return []
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(load)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(items))
    } catch {
      /* التخزين غير متاح، تبقى السلة في الذاكرة */
    }
  }, [items])

  const value = {
    items,
    count: items.reduce((sum, i) => sum + i.quantity, 0),
    // الكمية صفر أو أقل تحذف العنصر
    setQuantity: (productId, quantity) =>
      setItems((list) => {
        const q = Math.min(Math.floor(quantity), 999)
        if (q <= 0) return list.filter((i) => i.productId !== productId)
        return list.some((i) => i.productId === productId)
          ? list.map((i) => (i.productId === productId ? { ...i, quantity: q } : i))
          : [...list, { productId, quantity: q, selected: true }]
      }),
    toggle: (productId) =>
      setItems((list) => list.map((i) => (i.productId === productId ? { ...i, selected: !i.selected } : i))),
    remove: (productId) => setItems((list) => list.filter((i) => i.productId !== productId)),
    removeMany: (ids) => setItems((list) => list.filter((i) => !ids.includes(i.productId))),
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export const useCart = () => useContext(CartContext)
