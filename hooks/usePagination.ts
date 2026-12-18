import { useMemo, useState } from 'react'

export function usePagination<T>(items: T[], initialPageSize = 25) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(initialPageSize)

  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  const clampedPage = Math.min(page, pageCount)
  const pageStart = (clampedPage - 1) * pageSize
  const paged = useMemo(
    () => items.slice(pageStart, pageStart + pageSize),
    [items, pageStart, pageSize]
  )

  function changePageSize(size: number) {
    setPageSize(size)
    setPage(1)
  }

  return {
    paged,
    page: clampedPage,
    pageCount,
    pageSize,
    pageStart,
    setPage,
    setPageSize: changePageSize,
  }
}
