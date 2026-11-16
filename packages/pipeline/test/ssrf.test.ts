import { describe, expect, test } from "bun:test";
import { isBlockedAddress } from "../src/ssrf";

describe("isBlockedAddress", () => {
  test("blocks loopback, private, link-local, CGNAT and test ranges", () => {
    for (const address of [
      "0.0.0.0",
      "10.1.2.3",
      "100.64.0.1",
      "127.0.0.1",
      "169.254.1.1",
      "172.16.5.4",
      "192.0.0.1",
      "192.0.2.5",
      "192.168.1.10",
      "198.18.0.1",
      "198.51.100.7",
      "203.0.113.9",
      "224.0.0.1",
      "::1",
      "fd00::1",
      "fe80::1",
    ]) {
      expect(isBlockedAddress(address)).toBe(true);
    }
  });

  test("allows public addresses, including NASA's 192.0.66.0/24", () => {
    for (const address of [
      "152.19.134.47",
      "192.0.66.108",
      "192.0.43.10",
      "207.241.224.2",
      "13.227.192.42",
      "2600:1400::1",
    ]) {
      expect(isBlockedAddress(address)).toBe(false);
    }
  });
});
