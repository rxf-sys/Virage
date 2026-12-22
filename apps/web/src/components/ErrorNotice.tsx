interface ErrorNoticeProps {
  error: Error;
  onRetry?: () => void;
}

export function ErrorNotice({ error, onRetry }: ErrorNoticeProps) {
  return (
    <div className="notice notice--error" role="alert">
      <span>{error.message}</span>
      {onRetry && (
        <button type="button" className="btn" onClick={() => onRetry()}>
          Erneut versuchen
        </button>
      )}
    </div>
  );
}
