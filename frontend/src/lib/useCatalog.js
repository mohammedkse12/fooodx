import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'

// يجلب منتجات كل المصانع والتصنيفات (متاحة للزوار أيضاً)
export function useCatalog() {
  const [state, setState] = useState({ status: 'loading', products: [], categories: [], error: '' })

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading', error: '' }))
    try {
      const [products, categories] = await Promise.all([api.getCatalog(), api.getCategories()])
      setState({ status: 'ready', products, categories, error: '' })
    } catch (err) {
      setState((s) => ({ ...s, status: 'error', error: err.message }))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return { ...state, reload: load }
}
