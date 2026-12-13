import { useCallback, useEffect, useSyncExternalStore } from "react";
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
  // Every caller reads the stored basket, so the cards and the bar can never disagree about what is in the cart.
  const raw = useSyncExternalStore(
    (notify) => listen(key, notify),
    () => window.localStorage.getItem(key),
    () => null,
  );
  const ids = parseBasket(raw);

  const write = useCallback(
    (next: string[]) => {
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
      const current = parseBasket(window.localStorage.getItem(key));
      if (current.includes(id)) return;
      write(basketPacks([...current, id]).map((pack) => pack.id));
    },
    [key, write],
  );

  const remove = useCallback(
    (id: string) => write(parseBasket(window.localStorage.getItem(key)).filter((row) => row !== id)),
    [key, write],
  );
  const clear = useCallback(() => write([]), [write]);

  const packs = basketPacks(ids);
  return { ids: packs.map((pack) => pack.id), packs, count: packs.length, total: basketTotal(packs), add, remove, clear };
}

/** Every listener for one account's basket, notified whenever it is written, from this tab or another. */
const listeners = new Map<string, Set<() => void>>();

function listen(key: string, notify: () => void): () => void {
  const set = listeners.get(key) ?? new Set<() => void>();
  listeners.set(key, set);
  const fire = () => set.forEach((fn) => fn());
  const onStorage = (e: StorageEvent) => {
    if (e.key === key) fire();
  };
  // Notify once after subscribing, so a write made before the first render is read by every caller.
  set.add(notify);
  set.add(fire);
  window.addEventListener("storage", onStorage);
  notify();
  return () => {
    set.delete(notify);
    set.delete(fire);
    if (!set.size) listeners.delete(key);
    window.removeEventListener("storage", onStorage);
  };
}
