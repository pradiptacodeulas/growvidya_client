import { useState, useEffect, useRef, useCallback } from 'react';

const defaultGetItemKey = (item) => item?.id ?? item?._id;

const isAbortError = (err) =>
  err?.name === 'AbortError' ||
  err?.name === 'CanceledError' ||
  err?.code === 'ERR_CANCELED';

/**
 * Reusable server-level infinite scroll hook.
 * - Fetches true server-paginated batches (`page=1..N, limit=pageSize`)
 * - Protects against out-of-order/stale responses via sequence ID + AbortController
 * - Deduplicates appended items by key to handle live server insertions safely
 * - Uses a callback ref sentinel so IntersectionObserver binds immediately after loading transitions
 */
export function useServerInfiniteScroll({
  fetchPage,
  deps = [],
  pageSize = 12,
  enabled = true,
  debounceMs = 0,
  getItemKey = defaultGetItemKey,
  onError = null,
}) {
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [loadMoreError, setLoadMoreError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [sentinelEl, setSentinelEl] = useState(null);

  const fetchPageRef = useRef(fetchPage);
  const getItemKeyRef = useRef(getItemKey);
  const onErrorRef = useRef(onError);
  const pageRef = useRef(1);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const loadingRef = useRef(Boolean(enabled));
  const resetSeqRef = useRef(0);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    fetchPageRef.current = fetchPage;
  }, [fetchPage]);

  useEffect(() => {
    getItemKeyRef.current = getItemKey;
  }, [getItemKey]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const executeBatch = useCallback(
    async (targetPage, isAppend) => {
      if (isAppend) {
        if (loadingMoreRef.current || loadingRef.current || !hasMoreRef.current) {
          return;
        }
        loadingMoreRef.current = true;
        setLoadingMore(true);
        setLoadMoreError(null);
      } else {
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
        }
        resetSeqRef.current += 1;
        loadingMoreRef.current = false;
        loadingRef.current = true;
        setLoading(true);
        setLoadingMore(false);
        setError(null);
        setLoadMoreError(null);
      }

      const activeSeq = resetSeqRef.current;
      const controller = new AbortController();
      if (!isAppend) {
        abortControllerRef.current = controller;
      }

      try {
        const result = await fetchPageRef.current({
          page: targetPage,
          limit: pageSize,
          signal: controller.signal,
        });

        if (activeSeq !== resetSeqRef.current) {
          return;
        }

        const batchItems = Array.isArray(result?.items) ? result.items : [];
        const hasTotal = result?.total !== undefined && result?.total !== null && !Number.isNaN(Number(result.total));
        const resolvedTotal = hasTotal ? Number(result.total) : batchItems.length;
        const resolvedTotalPages =
          result?.totalPages !== undefined && result?.totalPages !== null
            ? Number(result.totalPages)
            : Math.ceil(resolvedTotal / pageSize) || 1;

        if (result?.meta !== undefined) {
          setMeta(result.meta);
        }

        let nextLength = batchItems.length;
        if (isAppend) {
          setItems((prev) => {
            const seen = new Set();
            const merged = [];
            for (const existing of prev) {
              const key = getItemKeyRef.current(existing);
              if (key !== undefined && key !== null) seen.add(String(key));
              merged.push(existing);
            }
            for (const incoming of batchItems) {
              const key = getItemKeyRef.current(incoming);
              if (key !== undefined && key !== null) {
                const strKey = String(key);
                if (seen.has(strKey)) continue;
                seen.add(strKey);
              }
              merged.push(incoming);
            }
            nextLength = merged.length;
            return merged;
          });
        } else {
          const seen = new Set();
          const uniqueBatch = [];
          for (const incoming of batchItems) {
            const key = getItemKeyRef.current(incoming);
            if (key !== undefined && key !== null) {
              const strKey = String(key);
              if (seen.has(strKey)) continue;
              seen.add(strKey);
            }
            uniqueBatch.push(incoming);
          }
          nextLength = uniqueBatch.length;
          setItems(uniqueBatch);
        }

        let nextHasMore;
        if (isAppend && batchItems.length === 0) {
          nextHasMore = false;
        } else if (typeof result?.hasMore === 'boolean') {
          nextHasMore = result.hasMore;
        } else if (result?.totalPages !== undefined && result?.totalPages !== null) {
          nextHasMore = targetPage < resolvedTotalPages;
        } else if (hasTotal) {
          nextHasMore = nextLength < resolvedTotal;
        } else {
          nextHasMore = batchItems.length >= pageSize;
        }

        pageRef.current = targetPage;
        hasMoreRef.current = nextHasMore;
        setPage(targetPage);
        setTotal(resolvedTotal);
        setHasMore(nextHasMore);
      } catch (err) {
        if (isAbortError(err) || activeSeq !== resetSeqRef.current) {
          return;
        }
        const message =
          err?.response?.data?.message || err?.message || 'Failed to load records.';
        if (isAppend) {
          setLoadMoreError(message);
        } else {
          setItems([]);
          setTotal(0);
          setHasMore(false);
          hasMoreRef.current = false;
          setError(message);
        }
        if (typeof onErrorRef.current === 'function') {
          onErrorRef.current(err, { isAppend });
        }
      } finally {
        if (activeSeq === resetSeqRef.current) {
          if (isAppend) {
            loadingMoreRef.current = false;
            setLoadingMore(false);
          } else {
            loadingRef.current = false;
            setLoading(false);
          }
        }
      }
    },
    [pageSize]
  );

  // Reset & fetch page 1 whenever enabled, reloadTick, or any caller dependency changes
  const depsKey = JSON.stringify(deps);
  useEffect(() => {
    if (!enabled) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      resetSeqRef.current += 1;
      loadingRef.current = false;
      loadingMoreRef.current = false;
      hasMoreRef.current = false;
      const timer = setTimeout(() => {
        setLoading(false);
        setLoadingMore(false);
        setHasMore(false);
      }, 0);
      return () => clearTimeout(timer);
    }

    const delay = Math.max(0, Number(debounceMs) || 0);
    const timer = setTimeout(() => {
      executeBatch(1, false);
    }, delay);

    return () => {
      clearTimeout(timer);
    };
  }, [enabled, debounceMs, reloadTick, depsKey, executeBatch]);

  // Cleanup any in-flight request on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const loadMore = useCallback(() => {
    if (!enabled || loadingRef.current || loadingMoreRef.current || !hasMoreRef.current) {
      return;
    }
    executeBatch(pageRef.current + 1, true);
  }, [enabled, executeBatch]);

  const retryLoadMore = useCallback(() => {
    setLoadMoreError(null);
    loadMore();
  }, [loadMore]);

  const reload = useCallback(() => {
    setReloadTick((prev) => prev + 1);
  }, []);

  // Attach IntersectionObserver to the mounted sentinel element
  useEffect(() => {
    if (!enabled || !sentinelEl || !hasMore || loading || loadingMore || loadMoreError) {
      return undefined;
    }
    if (typeof IntersectionObserver === 'undefined') {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      {
        rootMargin: '250px 0px',
        threshold: 0.01,
      }
    );

    observer.observe(sentinelEl);
    return () => {
      observer.disconnect();
    };
  }, [enabled, sentinelEl, hasMore, loading, loadingMore, loadMoreError, loadMore]);

  const sentinelRef = useCallback((node) => {
    setSentinelEl(node);
  }, []);

  return {
    items,
    setItems,
    meta,
    total,
    page,
    hasMore,
    loading,
    loadingMore,
    error,
    loadMoreError,
    sentinelRef,
    loadMore,
    reload,
    retryLoadMore,
  };
}

export default useServerInfiniteScroll;
