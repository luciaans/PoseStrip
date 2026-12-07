import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return <main id="main" className="shell content-page prose"><h1>Page unavailable</h1><p>This page may have moved.</p><Link className={cn(buttonVariants())} href="/booth/">Open photo booth</Link></main>;
}
