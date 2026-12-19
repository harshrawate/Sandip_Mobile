import { ButtonSpinner } from "./Loader";

/** "Showing X of Y" plus a 44px Load more button. Renders nothing when the list is empty. */
export function LoadMore({ shown, total, loading, error, onClick }: {
  shown: number;
  total: number;
  loading: boolean;
  error: boolean;
  onClick: () => void;
}) {
  if (total === 0 && shown === 0) return null;
  const more = shown < total;
  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      <p data-testid="showing-count" className="text-sm text-gray-600">
        Showing {shown} of {total}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          Could not load more. Your list is unchanged.
        </p>
      )}
      {more && (
        <button
          type="button"
          onClick={onClick}
          disabled={loading}
          aria-busy={loading}
          className="min-h-[44px] w-full rounded-lg border border-gray-300 bg-white px-5 text-base font-semibold disabled:opacity-60 sm:w-auto"
        >
          {loading && <ButtonSpinner />}
          {loading ? "Loading..." : error ? "Retry" : "Load more"}
        </button>
      )}
    </div>
  );
}
