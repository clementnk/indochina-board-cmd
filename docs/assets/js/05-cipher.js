// INDOCHINA-2025 // BOARD_CMD — 05-cipher.js
// Optional CIPHER mode for the dispatch feed (default OFF): length- and whitespace-preserving machine-code noise;
// hover (desktop) or tap (touch) reveals an announcement; the real text stays in data-raw-text.
(function (root) {
  'use strict';
  const BC = root.BC = root.BC || {};


  const CIPHER_PREF_KEY = 'boardcmd.feed.cipher';

  const CIPHER_TOKENS = [
    '0x4F', '9C', '//', 'Δ#8@!', '10110', '0xA3', 'FF', 'λ7%', '01101',
    '0x1E', '::', 'Ω$9', '0x7B', 'C4', '#8F', '11001', '0x00', 'μ*2',
    'E7', '0xD2', 'Σ&4', '01010', '0x5A', 'B8', '!=', '0xF1', 'Φ@6',
    '10011', '0x3C', '7D', '>>', '0x8E', 'Ψ#1', '0x29', 'A0', '<<',
  ];

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function nextRand(state) {
    let x = state.v | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    state.v = x >>> 0;
    return state.v;
  }

  function noiseRun(length, rng) {
    const out = [];
    while (out.length < length) {
      const chars = Array.from(CIPHER_TOKENS[nextRand(rng) % CIPHER_TOKENS.length]);
      for (let i = 0; i < chars.length && out.length < length; i++) out.push(chars[i]);
    }
    return out.join('');
  }

  /** Deterministic ciphertext with the same code-point length and whitespace rhythm as the input. */
  function generateCipherNoise(rawText, seed = '') {
    const text = String(rawText ?? '');
    if (!text) return '';
    const rng = { v: (hashString(`${seed}|${text}`) || 0x5d26cafe) >>> 0 };
    return text.split('\n').map((line) => line.split(/(\s+)/).map((part) => {
      if (!part) return '';
      if (/^\s+$/.test(part)) return part;
      return noiseRun(Array.from(part).length, rng);
    }).join('')).join('\n');
  }

  function loadCipherPref() {
    try {
      return localStorage.getItem(CIPHER_PREF_KEY) === 'on';
    } catch {
      return false;
    }
  }

  function saveCipherPref(on) {
    try {
      localStorage.setItem(CIPHER_PREF_KEY, on ? 'on' : 'off');
    } catch { /* storage unavailable (private mode) */ }
  }

  function show(el, reveal) {
    const raw = el.dataset.rawText || '';
    el.textContent = reveal ? raw : generateCipherNoise(raw, el.dataset.cipherId || '');
    el.classList.toggle('masked', !reveal);
  }

  /** Apply (or remove) the cipher across every `.ann-text[data-raw-text]` under `root`. */
  function applyCipher(root, enabled) {
    if (!root) return;
    for (const el of root.querySelectorAll('.ann-text[data-raw-text]')) {
      if (!enabled) {
        el.textContent = el.dataset.rawText || '';
        el.classList.remove('masked');
        continue;
      }
      show(el, el.dataset.pinned === '1');
      if (el.dataset.cipherBound === '1') continue;
      el.dataset.cipherBound = '1';
      el.addEventListener('mouseenter', () => {
        if (document.body.classList.contains('cipher-on')) show(el, true);
      });
      el.addEventListener('mouseleave', () => {
        if (document.body.classList.contains('cipher-on') && el.dataset.pinned !== '1') show(el, false);
      });
      el.addEventListener('click', () => {
        if (!document.body.classList.contains('cipher-on')) return;
        el.dataset.pinned = el.dataset.pinned === '1' ? '0' : '1';
        show(el, el.dataset.pinned === '1');
      });
    }
  }

  BC.cipher = { CIPHER_PREF_KEY, generateCipherNoise, loadCipherPref, saveCipherPref, applyCipher };
})(typeof window !== 'undefined' ? window : globalThis);
