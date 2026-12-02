import type { Metadata } from "next";
import Link from "next/link";
import { commerce } from "@/commerce";
import { CatalogHydrator } from "@/components/CatalogHydrator";
import { DialogBox } from "@/components/DialogBox";
import { Hud } from "@/components/Hud";
import { InteractPrompt } from "@/components/InteractPrompt";
import { Joystick } from "@/components/Joystick";
import { ProductModal } from "@/components/ProductModal";
import { SettingsPanel } from "@/components/SettingsPanel";
import { StoreDirectory } from "@/components/StoreDirectory";
import { SurfboardConfigurator } from "@/components/SurfboardConfigurator";
import { SurfSession } from "@/components/SurfSession";
import { WorldClient } from "./World";
import styles from "./page.module.css";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const products = await commerce.listProducts();

  return (
    <main className={styles.main}>
      <h1 className="sr-only">SURFBIT Beach Town</h1>
      <CatalogHydrator products={products} />
      <Link href="/shop" prefetch={false} className={`sb-btn sb-btn--secondary ${styles.shopLink}`}>
        Browse the shop
      </Link>
      <p id="world-instructions" className="sr-only">
        Use the arrow keys or WASD to walk. Press E, Space, or Enter to interact when prompted.
        Press Tab to reach the game controls.
      </p>
      <WorldClient className={styles.world}>
        <Hud />
      </WorldClient>
      <StoreDirectory />
      <SettingsPanel />
      <div className={styles.worldControls}>
        <Joystick />
        <InteractPrompt />
      </div>
      <DialogBox />
      <ProductModal />
      <SurfboardConfigurator />
      <SurfSession />
      <noscript>
        <div className={styles.fallback}>
          <div className={`sb-panel ${styles.notice}`}>
            <p>Enable JavaScript to explore the beach town.</p>
            <Link href="/shop" prefetch={false} className="sb-btn sb-btn--secondary">
              Browse the shop
            </Link>
          </div>
        </div>
      </noscript>
    </main>
  );
}
