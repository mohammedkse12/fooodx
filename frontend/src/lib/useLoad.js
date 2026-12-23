import { useCallback, useEffect, useState } from 'react'

// يستدعي دالة تجلب بيانات عند فتح الصفحة، ويوفر reload للتحديث اليدوي
export function useLoad(fetcher) {
  const [state, setState] = useState({ data: null, error: '', loading: true })
  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: '' }))
    return fetcher()
      .then((data) => setState({ data, error: '', loading: false }))
      .catch((err) => setState({ data: null, error: err.message, loading: false }))
  }, [fetcher])
  useEffect(() => {
    load()
  }, [load])
  return { ...state, reload: load }
}
