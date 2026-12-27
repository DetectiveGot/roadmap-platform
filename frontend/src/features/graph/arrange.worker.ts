import { arrange, type ArrangeInput } from "./arrange";

/** Runs beside the page, so arranging a large group does not freeze it. */
self.onmessage = (event: MessageEvent<ArrangeInput>) => {
  self.postMessage(arrange(event.data));
};
