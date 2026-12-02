/* Prime Growth 360 — encrypted vault.
 * All business data is encrypted with AES-256-GCM before it touches storage.
 * The key is derived from the owner's passcode with PBKDF2-SHA256 (310,000 rounds)
 * and is never stored: without the passcode the saved data is unreadable.
 * Works in browsers and in Node 18+ (globalThis.crypto) for tests. */
(function (root) {
  'use strict';

  var ITERATIONS = 310000;
  var VERSION = 1;
  var subtle = root.crypto && root.crypto.subtle;
  var enc = new TextEncoder();
  var dec = new TextDecoder();

  function toB64(buf) {
    var bytes = new Uint8Array(buf);
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(str) {
    var bin = atob(str);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function random(n) { return root.crypto.getRandomValues(new Uint8Array(n)); }

  function available() { return !!subtle; }

  /** Derive a non-extractable AES-GCM key from a passcode and salt. */
  function deriveKey(passcode, salt, iterations) {
    return subtle.importKey('raw', enc.encode(String(passcode)), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return subtle.deriveKey(
        { name: 'PBKDF2', salt: salt, iterations: iterations || ITERATIONS, hash: 'SHA-256' },
        base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }

  /** Encrypt any JSON value with a session ({key, salt, iterations}). Returns a storable vault object. */
  function seal(session, value) {
    var iv = random(12);
    return subtle.encrypt({ name: 'AES-GCM', iv: iv }, session.key, enc.encode(JSON.stringify(value))).then(function (ct) {
      return { app: 'pg360', v: VERSION, kdf: 'PBKDF2-SHA256', iter: session.iterations, salt: toB64(session.salt), iv: toB64(iv), ct: toB64(ct) };
    });
  }

  /** Create a new session (fresh salt) for a passcode. */
  function createSession(passcode, iterations) {
    var salt = random(16);
    var it = iterations || ITERATIONS;
    return deriveKey(passcode, salt, it).then(function (key) { return { key: key, salt: salt, iterations: it }; });
  }

  function isVault(obj) { return !!obj && obj.app === 'pg360' && typeof obj.ct === 'string' && typeof obj.salt === 'string'; }

  /** Open a vault with a passcode. Resolves { session, data }; rejects with code 'BAD_PASSCODE'. */
  function open(vault, passcode) {
    if (!isVault(vault)) return Promise.reject(new Error('Not a Prime Growth 360 vault'));
    var salt = fromB64(vault.salt);
    var it = vault.iter || ITERATIONS;
    return deriveKey(passcode, salt, it).then(function (key) {
      return subtle.decrypt({ name: 'AES-GCM', iv: fromB64(vault.iv) }, key, fromB64(vault.ct)).then(function (plain) {
        return { session: { key: key, salt: salt, iterations: it }, data: JSON.parse(dec.decode(plain)) };
      }, function () {
        var err = new Error('Wrong passcode');
        err.code = 'BAD_PASSCODE';
        throw err;
      });
    });
  }

  /** Passcode rules: at least 6 characters. Returns an error message or ''. */
  function checkPasscode(p) {
    p = String(p || '');
    if (p.length < 6) return 'Use at least 6 characters.';
    if (/^(\d)\1+$/.test(p) || p === '123456' || p === '654321') return 'This passcode is too easy to guess.';
    return '';
  }

  /** Random token for linking a Google Sheet (hex). */
  function token(bytes) {
    return Array.prototype.map.call(random(bytes || 18), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  var api = {
    ITERATIONS: ITERATIONS,
    available: available,
    createSession: createSession,
    seal: seal,
    open: open,
    isVault: isVault,
    checkPasscode: checkPasscode,
    token: token,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CRM = root.CRM || {};
  root.CRM.secure = api;
})(typeof window !== 'undefined' ? window : globalThis);
