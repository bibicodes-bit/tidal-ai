"use client";
import { createContext, useContext } from "react";
import { useApi } from "@/lib/use-api";

export interface MeProfile {
  owner: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Me {
  kind: "guest" | "email" | "wallet";
  signedIn: boolean;
  email: string | null;
  wallet: string | null;
  profile: MeProfile | null;
  needsUsername: boolean;
  emailAuthAvailable: boolean;
}

const Ctx = createContext<{
  me: Me | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setProfile: (p: MeProfile) => void;
}>({
  me: null,
  loading: true,
  refresh: async () => undefined,
  setProfile: () => undefined,
});

/** Who is signed in (guest, email or wallet) and their profile. */
export function MeProvider({ children }: { children: React.ReactNode }) {
  const { data, loading, refresh, setData } = useApi<Me>("/api/me");
  return (
    <Ctx.Provider
      value={{
        me: data,
        loading,
        refresh,
        setProfile: (profile) =>
          data && setData({ ...data, profile, needsUsername: false }),
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useMe() {
  return useContext(Ctx);
}
