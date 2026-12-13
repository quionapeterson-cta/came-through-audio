import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { basketStorageKey, basketPacks, basketTotal, parseBasket } from "@/lib/sound-packs";

/**
 * The Sound Pack basket (founder, 2026-12-13): the packs a buyer has added, kept in this browser for this account, so a
 * reload, a filter change or a trip to Stripe and back never empties it. It holds ids only: the pack's title and price
 * are always read from `sound-packs.ts`, so a basket cannot carry a price of its own.
 */
export function useSoundPackBasket() {
  const { user } = useAuth();
  const key = basketStorageKey(user?.id);
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    setIds(parseBasket(window.localStorage.getItem(key)));
  }, [key]);

  const write = useCallback(
    (next: string[]) => {
      setIds(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // A browser that refuses storage keeps the basket for this visit only.
      }
    },
    [key],
  );

  const add = useCallback(
    (id: string) => {
      if (ids.includes(id)) return;
      write(basketPacks([...ids, id]).map((pack) => pack.id));
    },
    [ids, write],
  );

  const remove = useCallback((id: string) => write(ids.filter((row) => row !== id)), [ids, write]);
  const clear = useCallback(() => write([]), [write]);

  const packs = basketPacks(ids);
  return { ids: packs.map((pack) => pack.id), packs, count: packs.length, total: basketTotal(packs), add, remove, clear };
}
