import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

// Placeholder with the shape of the booth, shown until the real one is ready.
export function BoothSkeleton() {
  return <div role="status">
    <span className="sr-only">Opening the photo booth…</span>
    <div aria-hidden>
      <Skeleton className="mb-7 h-14 w-2/3 max-w-80" />
      <div className="booth-grid">
        <Card><CardContent className="flex flex-col gap-3">
          <Skeleton className="h-6 w-2/5" />
          <Skeleton className="aspect-16/10" />
          <div className="flex gap-2">{[0, 1, 2, 3].map((slot) => <Skeleton key={slot} className="size-13" />)}</div>
          <Skeleton className="h-10" />
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-3">
          <Skeleton className="h-6 w-2/5" />
          <Skeleton className="h-85" />
          <Skeleton className="h-10" />
        </CardContent></Card>
      </div>
    </div>
  </div>;
}
