import { expect, test } from "vitest";
import { addressProblem, cleanAddress, siteOf } from "./web-address";

// The backend's lists in workspace_service_test.go, but with "http://" refused.
const ACCEPTED = [
  "https://example.com/a%20b?q=%23#fragment",
  "https://localhost:8080/",
  "https://[::1]:443/path",
  "https://example.com:1",
  "https://[::1]:65535/path",
];
const REFUSED = [
  "",
  "http://example.com",
  "http://localhost:8080/",
  "https://",
  "https:///path",
  "https://:80/path",
  "ftp://example.com",
  "javascript:alert(1)",
  "//example.com",
  "example.com",
  "http:example.com",
  "https://example.com/a b",
  "https://example.com/%xx",
  "https://example.com/?q=%xx",
  "https://example.com:bad",
  "https://example.com/\\test",
  "https://example.com:",
  "https://[::1]:",
  "https://example.com:0",
  "https://example.com:65536",
  "https://[::1]:99999/path",
  "https://example.com:123456789012345678901",
  "https://example.com:-1",
];

test.each(ACCEPTED)("accepts %s", (address) => {
  expect(addressProblem(address)).toBeNull();
});
test.each(REFUSED)("refuses %j", (address) => {
  expect(addressProblem(address)).not.toBeNull();
});

test("accepts addresses in other languages", () => {
  expect(addressProblem("https://th.wikipedia.org/wiki/คณิตศาสตร์")).toBeNull();
});

test("removes spaces around an address and accepts capitals at the start", () => {
  expect(cleanAddress(" HTTPS://Example.com/A\n")).toBe("https://Example.com/A");
});

test("suggests https:// only when that gives a complete address", () => {
  const suggestionFor = (address: string) => addressProblem(address)?.suggestion;
  expect(suggestionFor("example.org/a")).toBe("https://example.org/a");
  expect(suggestionFor("http://example.org/a")).toBe("https://example.org/a");
  expect(suggestionFor("localhost:3000")).toBe("https://localhost:3000");
  for (const other of ["ftp://a.org", "mailto:a@b.org", "//a.org", "two words", "http://"]) {
    expect(suggestionFor(other)).toBeUndefined();
  }
});

test("shows only the site of an address", () => {
  expect(siteOf("https://example.org/regression?a=1")).toBe("example.org");
});
