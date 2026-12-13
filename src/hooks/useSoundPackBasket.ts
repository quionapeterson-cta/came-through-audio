import { useCallback, useSyncExternalStore } from "react";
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
    () => `${version[key] ?? 0}:${window.localStorage.getItem(key)}`,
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
      // Bumped on every write, so a second tab hears about a change even when the stored text comes out the same.
      version[key] = (version[key] ?? 0) + 1;
      listeners.get(key)?.forEach((fn) => fn());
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
/**
 * A counter per basket, changed on every write. React only draws again when the value a store returns has changed, so the
 * raw text is not enough: adding a pack the text already has, or writing the same text back, would leave the cart still.
 */
const version: Record<string, number> = {};

function listen(key: string, notify: () => void): () => void {
  const set = listeners.get(key) ?? new Set<() => void>();
  listeners.set(key, set);
  set.add(notify);
  const onStorage = (e: StorageEvent) => {
    // Another tab wrote this basket: count it as a change here too.
    if (e.key === key) set.forEach((fn) => fn());
  };
  window.addEventListener("storage", onStorage);
  return () => {
    set.delete(notify);
    if (!set.size) listeners.delete(key);
    window.removeEventListener("storage", onStorage);
  };
}
