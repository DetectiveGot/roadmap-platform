import { useQuery } from "@tanstack/react-query";
import type { ArrangeInput, Arrangement } from "./arrange";

/**
 * Arranges a group in the background. This is not a request to the backend, but
 * `useQuery` gives the same loading, error and "Try again" as one. It also
 * remembers the result, so going back to a group is instant. A new status does
 * not change the input, so the cards stay where they are.
 */
export function useArrangement(input: ArrangeInput) {
  return useQuery({
    queryKey: ["graph-arrangement", input],
    queryFn: ({ signal }) => arrangeInBackground(input, signal),
    staleTime: Infinity,
    retry: false,
  });
}

function arrangeInBackground(input: ArrangeInput, signal: AbortSignal) {
  return new Promise<Arrangement>((resolve, reject) => {
    const worker = new Worker(new URL("./arrange.worker.ts", import.meta.url));
    const stop = () => {
      worker.terminate();
      reject(new Error("The graph is no longer needed"));
    };
    const finish = () => {
      worker.terminate();
      signal.removeEventListener("abort", stop);
    };
    signal.addEventListener("abort", stop, { once: true });
    worker.onmessage = (event: MessageEvent<Arrangement>) => {
      finish();
      resolve(event.data);
    };
    worker.onerror = () => {
      finish();
      reject(new Error("The graph could not be arranged"));
    };
    worker.postMessage(input);
  });
}
