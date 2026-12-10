"use client";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { clusterApiUrl } from "@solana/web3.js";
import { useMemo } from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "../ui/tooltip";
import { MeProvider } from "./me-context";
import { PrefsProvider } from "./prefs-context";
import { ThemeScript } from "./theme-script";
import { useTheme } from "@/lib/theme";
import "@solana/wallet-adapter-react-ui/styles.css";

/**
 * Client providers. Wallets: an empty adapter list lets Wallet Standard
 * auto-detect installed wallets (Phantom, Solflare, Backpack, …).
 * TIDAL only reads the public key and optionally asks for a signed login
 * message — it never requests transactions, seed phrases or private keys.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const { resolved } = useTheme();
  const endpoint = useMemo(
    () =>
      process.env.NEXT_PUBLIC_SOLANA_RPC_URL ||
      clusterApiUrl(WalletAdapterNetwork.Mainnet),
    [],
  );
  return (
    <ConnectionProvider endpoint={endpoint}>
      <ThemeScript />
      <WalletProvider wallets={[]} autoConnect>
        <WalletModalProvider>
          <TooltipProvider>
            <MeProvider>
              <PrefsProvider>{children}</PrefsProvider>
            </MeProvider>
            <Toaster
              theme={resolved}
              position="bottom-right"
              toastOptions={{
                style: {
                  background: "var(--color-surface-2)",
                  border: "1px solid var(--color-border-strong)",
                  color: "var(--color-fg)",
                  borderRadius: "14px",
                },
              }}
            />
          </TooltipProvider>
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
