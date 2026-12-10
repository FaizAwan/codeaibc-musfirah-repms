/**
 * Commander City Real Estate - Password Safety Module (js/crypto.js)
 *
 * Beginner Note:
 * Never store plain-text passwords! This file creates a random "salt"
 * for every user and hashes (salt + password) using SHA-256.
 * It uses the browser's built-in Web Crypto API when available and
 * falls back to a pure-JS SHA-256 implementation so opening via file://
 * always works safely.
 */
(function (global) {
  "use strict";

  function generateSalt(byteLength = 16) {
    const bytes = new Uint8Array(byteLength);
    if (global.crypto && typeof global.crypto.getRandomValues === "function") {
      global.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < byteLength; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  // Pure-JS SHA-256 fallback (for environments where crypto.subtle is unavailable)
  function sha256Fallback(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    const lengthProperty = "length";
    let i, j;
    let result = "";
    const words = [];
    const asciiBitLength = ascii[lengthProperty] * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;

    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (i = 0; i < 313; i += candidate) {
          isComposite[i] = candidate;
        }
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    ascii += "\x80";
    while ((ascii[lengthProperty] % 64) - 56) ascii += "\x00";
    for (i = 0; i < ascii[lengthProperty]; i++) {
      j = ascii.charCodeAt(i);
      if (j >> 8) return "";
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words[lengthProperty]] = (asciiBitLength / maxWord) | 0;
    words[words[lengthProperty]] = asciiBitLength;

    for (j = 0; j < words[lengthProperty]; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (i = 0; i < 8; i++) {
        hash[i] = (hash[i] + oldHash[i]) | 0;
      }
    }

    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  async function sha256Hex(text) {
    if (global.crypto && global.crypto.subtle && typeof TextEncoder !== "undefined") {
      try {
        const data = new TextEncoder().encode(text);
        const digest = await global.crypto.subtle.digest("SHA-256", data);
        return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      } catch (_err) {
        // Fall back if subtle fails in restricted context
      }
    }
    const utf8 = unescape(encodeURIComponent(text));
    return sha256Fallback(utf8);
  }

  async function hashPassword(password, salt) {
    const cleanSalt = salt || generateSalt();
    // Multiple rounds of hashing make brute-force guessing much slower
    let hash = await sha256Hex(`${cleanSalt}:${password}`);
    for (let i = 0; i < 5; i++) {
      hash = await sha256Hex(`${cleanSalt}:${hash}`);
    }
    return { salt: cleanSalt, hash };
  }

  async function verifyPassword(password, salt, expectedHash) {
    const result = await hashPassword(password, salt);
    if (result.hash.length !== expectedHash.length) return false;
    let diff = 0;
    for (let i = 0; i < result.hash.length; i++) {
      diff |= result.hash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
    }
    return diff === 0;
  }

  global.ZBCrypto = {
    generateSalt,
    hashPassword,
    verifyPassword,
  };
})(window);
