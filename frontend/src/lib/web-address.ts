/*
 * The backend checks addresses too. Checking here first explains a mistake beside
 * the field. The rules are the same, except that only "https://" is accepted here.
 */

/** Without spaces around it, and with "HTTPS://" in lower case. */
export const cleanAddress = (text: string) =>
  text.trim().replace(/^https?:\/\//i, (start) => start.toLowerCase());

function isValid(address: string) {
  const [, host, port] =
    // The part before the path: maybe "name@", then a host, then maybe a port.
    /^https:\/\/(?:[^/?#@]*@)?(\[[^\]/?#]+\]|[^/?#@:[\]]+)(?::(\d+))?(?:[/?#]|$)/.exec(
      address,
    ) ?? [];
  return (
    host !== undefined &&
    (port === undefined || (Number(port) >= 1 && Number(port) <= 65535)) &&
    !/[\s\p{Cc}<>"{}|\\^`]/u.test(address) &&
    // Every "%" starts a code such as "%20".
    !/%(?![0-9a-f]{2})/i.test(address) &&
    URL.canParse(address)
  );
}

export type AddressProblem = {
  message: string;
  /** What the user probably meant. */
  suggestion?: string;
};

/** Expects an address from `cleanAddress`. Returns `null` if it can be saved. */
export function addressProblem(address: string): AddressProblem | null {
  if (!address) return { message: "Enter a web address" };
  if (address.startsWith("https://")) {
    return isValid(address)
      ? null
      : { message: "Enter a complete address, such as https://example.org" };
  }
  const suggestion = `https://${address.replace(/^http:\/\//, "")}`;
  // "mailto:" and similar are another kind of address, unlike "localhost:3000".
  const otherKind = /^(?!http:\/\/)[a-z][a-z0-9+.-]*:(?!\d)/i.test(address);
  return {
    message: "Start the address with https://",
    ...(!otherKind && isValid(suggestion) && { suggestion }),
  };
}

/** "example.org" for "https://example.org/regression". */
export function siteOf(address: string) {
  return URL.canParse(address) ? new URL(address).host : address;
}
