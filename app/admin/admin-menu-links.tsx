"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminMenu, isCurrent } from "@/lib/admin-menu";

// The links of the admin menu (R29), with the current page marked and the
// number of applications to review beside Applications.
export function AdminMenuLinks({ toReview }: { toReview: number }) {
  const pathname = usePathname();
  return adminMenu.map((item) => (
    <Link key={item.href} href={item.href} aria-current={isCurrent(item, pathname) ? "page" : undefined}>
      {item.label}
      {item.href === "/admin" && toReview > 0 ? (
        <>
          {" "}
          <span className="count">
            {toReview}
            <span className="visually-hidden"> to review</span>
          </span>
        </>
      ) : null}
    </Link>
  ));
}
