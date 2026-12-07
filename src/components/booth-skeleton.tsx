// Placeholder with the shape of the booth, shown until the real one is ready.
export function BoothSkeleton() {
  return <div role="status">
    <span className="sr-only">Opening the photo booth…</span>
    <div aria-hidden>
      <div className="skeleton skeleton-heading" />
      <div className="booth-grid">
        <div className="studio">
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-screen" />
          <div className="skeleton-row">{[0, 1, 2, 3].map((slot) => <div key={slot} className="skeleton skeleton-slot" />)}</div>
          <div className="skeleton skeleton-button" />
        </div>
        <div className="print-panel">
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-stage" />
          <div className="skeleton skeleton-button" />
        </div>
      </div>
    </div>
  </div>;
}
