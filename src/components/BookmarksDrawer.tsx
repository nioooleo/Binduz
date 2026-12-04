import { Bookmark, ExternalLink, Trash2, X } from 'lucide-react';
import { useEffect } from 'react';
import { useNewspaper } from '../contexts/NewspaperContext';
import { Article, CategoryName } from '../types/newspaper';

const FALLBACK_BOOKMARK_IMG = '/src/assets/images/hero_climate_desk_1795430987467.jpg';

export function BookmarksDrawer() {
  const {
    bookmarks,
    bookmarksDrawerOpen,
    setBookmarksDrawerOpen,
    articles,
    openArticle,
    removeBookmarkById,
  } = useNewspaper();

  useEffect(() => {
    if (!bookmarksDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBookmarksDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bookmarksDrawerOpen, setBookmarksDrawerOpen]);

  if (!bookmarksDrawerOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Saved Reading List"
      onClick={() => setBookmarksDrawerOpen(false)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-[#0f1623] h-full shadow-2xl border-l border-neutral-200 dark:border-neutral-800 flex flex-col"
      >
        <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#E1262D]" />
            <h3 className="font-display text-lg font-bold text-neutral-900 dark:text-white">
              Saved Reading List ({bookmarks.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setBookmarksDrawerOpen(false)}
            aria-label="Close saved stories"
            className="w-9 h-9 inline-flex items-center justify-center rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {bookmarks.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              No saved stories yet. Click the bookmark icon on any dispatch to save it for offline or cross-device reading.
            </p>
          ) : (
            bookmarks.map((bm) => {
              const matched = articles.find((a) => a.id === bm.articleId);
              const fallbackDateStr =
                typeof bm.savedAt === 'string' || typeof bm.savedAt === 'number'
                  ? new Date(bm.savedAt).toLocaleDateString()
                  : 'Saved';
              const readableArticle: Article = matched || {
                id: bm.articleId,
                slug: bm.articleId,
                title: bm.title,
                excerpt: bm.excerpt || bm.title,
                content: bm.excerpt || bm.title,
                category: bm.category as CategoryName,
                imageUrl: bm.imageUrl || FALLBACK_BOOKMARK_IMG,
                authorId: 'wire-desk',
                authorName: bm.sourceName || 'iconpostbd Wire Desk',
                sourceName: bm.sourceName,
                sourceUrl: bm.sourceUrl,
                publishedAt: typeof bm.savedAt === 'string' ? bm.savedAt : new Date().toISOString(),
                displayDate: bm.displayDate || fallbackDateStr,
                status: 'published',
                readMinutes: 3,
                views: 0,
                likesCount: 0,
                commentsCount: 0,
              };
              return (
                <div
                  key={bm.articleId}
                  className="p-3 rounded-md border border-neutral-200 dark:border-neutral-800 flex items-start gap-3"
                >
                  {(bm.imageUrl || FALLBACK_BOOKMARK_IMG) && (
                    <img
                      src={bm.imageUrl || FALLBACK_BOOKMARK_IMG}
                      alt={bm.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.src.endsWith(FALLBACK_BOOKMARK_IMG)) img.src = FALLBACK_BOOKMARK_IMG;
                      }}
                      className="w-16 h-14 object-cover rounded-sm shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-mono uppercase text-[#E1262D] font-bold truncate">
                      {bm.category}
                      {bm.sourceName ? ` · ${bm.sourceName}` : ''}
                    </div>
                    <h4 className="font-display text-sm font-bold text-neutral-900 dark:text-white leading-snug line-clamp-2 mt-0.5">
                      {bm.title}
                    </h4>
                    <div className="mt-2 flex items-center gap-3 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          setBookmarksDrawerOpen(false);
                          openArticle(readableArticle);
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-[#0D47FF] dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        <span>Read</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeBookmarkById(bm.articleId)}
                        className="inline-flex items-center gap-1 text-neutral-400 hover:text-[#E1262D] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

