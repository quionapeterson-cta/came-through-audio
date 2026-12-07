import { useCallback, useEffect, useRef, useState } from "react";
import {
  readCountIn,
  startCountIn,
  writeCountIn,
  type CountInChoice,
  type CountInRun,
} from "@/lib/count-in";

/**
 * The shared count-in for every recorder (founder, 2026-12-07): one hook, so the piano idea, the voice memo and the
 * demo stems all count the same way. `begin()` must be called synchronously in the tap that starts the take — it opens
 * the audio graph right there — and its `finished` promise is awaited after any microphone work.
 */
export function useCountIn() {
  const [beats, setBeats] = useState<CountInChoice>(() => readCountIn());
  const [countDown, setCountDown] = useState(0);
  const runRef = useRef<CountInRun | null>(null);

  const change = useCallback((next: CountInChoice) => {
    setBeats(next);
    writeCountIn(next);
  }, []);

  const begin = useCallback(() => {
    const run = startCountIn(beats, { onBeat: setCountDown });
    runRef.current = run;
    return run;
  }, [beats]);

  const cancel = useCallback(() => {
    runRef.current?.cancel();
    runRef.current = null;
  }, []);

  useEffect(
    () => () => {
      runRef.current?.cancel();
      runRef.current = null;
    },
    [],
  );

  return { beats, change, countDown, begin, cancel };
}
