import { isRouteErrorResponse, useRouteError } from "react-router-dom";

export function RouteErrorBoundary() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : "The application could not render this view.";

  return (
    <div className="error-box">
      <p>{message}</p>
      <button className="button secondary" onClick={() => window.location.reload()}>
        Try again
      </button>
    </div>
  );
}
