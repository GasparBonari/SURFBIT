"use client";

import Image from "next/image";
import Link from "next/link";
import { useSettings } from "@/state/settings";
import { BrandLogo } from "./BrandLogo";
import styles from "./WorldLoadingScreen.module.css";

export function WorldLoadingScreen({ failed }: { failed: boolean }) {
  const reducedMotion = useSettings((state) => state.reducedMotion);

  return (
    <div className={styles.screen} data-reduced-motion={reducedMotion ?? undefined}>
      <div className={styles.postcard}>
        <div className={styles.logo}><BrandLogo /></div>
        <div className={styles.frame}>
          <Image
            src="/assets/loading/sunset.png"
            className={`pixel ${styles.art}`}
            alt=""
            width={288}
            height={128}
            fetchPriority="high"
            loading="eager"
            unoptimized
          />
        </div>
        {failed ? (
          <div className={styles.failure}>
            <p role="alert">The beach town couldn’t load.</p>
            <div className={styles.actions}>
              <button type="button" className="sb-btn" onClick={() => window.location.reload()}>
                Try again
              </button>
              <Link href="/shop" prefetch={false} className="sb-btn sb-btn--secondary">
                Browse the shop
              </Link>
            </div>
          </div>
        ) : (
          <div className={styles.loading}>
            <p className="sb-pixel" role="status">Loading Beach Town</p>
            <div className={styles.track} aria-hidden="true">
              <div className={styles.wave} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
