"use client";

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { User } from "@/types";
import { useRouter } from "next/navigation";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({
  initialUser,
  children,
}: {
  initialUser?: User | null;
  children: ReactNode;
}) {
  const [user, setUser] = useState<User | null>(initialUser ?? null);
  // `undefined` means the server has not told us yet (shell mount): stay in
  // loading instead of briefly treating the user as signed out.
  const [isLoading, setIsLoading] = useState(initialUser === undefined);
  const router = useRouter();

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setUser(json.data?.user ?? null);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialUser !== undefined) return;

    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    async function load() {
      attempts++;
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const json = res.ok ? await res.json() : null;
        const nextUser = json?.data?.user ?? null;
        if (!active) return;
        // A transient null/failed response must not flip a signed-in user
        // to "Sign in" — retry before settling as signed out.
        if (!nextUser && attempts < 3) {
          retry = setTimeout(load, 500);
          return;
        }
        setUser(nextUser);
        setIsLoading(false);
      } catch {
        if (!active) return;
        if (attempts < 3) {
          retry = setTimeout(load, 500);
          return;
        }
        setUser(null);
        setIsLoading(false);
      }
    }

    load();

    return () => {
      active = false;
      if (retry) clearTimeout(retry);
    };
  }, [initialUser]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      router.push("/login");
      router.refresh();
    }
  }, [router]);

  return (
    <AuthContext.Provider value={{ user, isLoading, setUser, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
