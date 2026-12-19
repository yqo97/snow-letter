/* 雪夜来信 v4.1 · 入夜暗语门
   在应用启动之前先问一句暗语；同标签页内刷新 / 重试不再重复询问。
   注意：这是纯静态站的前端暗语门，能挡住随手打开和误入，但不是服务端权限控制；
   页面源码与素材仍然公开可读。 */
(function () {
  'use strict';
  const STORE_KEY = 'snow-letter:gate:v1';
  const SHA256 = '1b879216dc17755c07c11fd2b7e15dd8df5ef7f8c0a3f27e1c6f0ddb4d2c03b6';
  const FNV1A = 'da32b0b3';
  const FAIL_MSG = '暗语不对，再想一想。';
  const EMPTY_MSG = '请输入四位数字暗语。';

  let gate = null;
  let app = null;
  let form = null;
  let input = null;
  let errorEl = null;
  let unlocked = false;
  let busy = false;
  let leaving = false;
  let pending = [];
  let shakeTimer = 0;
  let leaveTimer = 0;

  function readUnlocked() {
    try { return sessionStorage.getItem(STORE_KEY) === 'open'; } catch (e) { return false; }
  }
  function remember() {
    try { sessionStorage.setItem(STORE_KEY, 'open'); } catch (e) { /* 无痕 / 禁用存储时，仅在本次页面内解锁 */ }
  }
  function toHex(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i++) out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return out;
  }
  function fnv1a(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(16).padStart(8, '0');
  }
  async function verify(value) {
    // 以 SHA-256 对四位暗语做摘要；极旧环境没有 Web Crypto 时退到一个非明文的小哈希。
    try {
      if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        const bytes = new TextEncoder().encode(value);
        const digest = await window.crypto.subtle.digest('SHA-256', bytes);
        return toHex(new Uint8Array(digest)) === SHA256;
      }
    } catch (e) { /* 继续走回退校验 */ }
    return fnv1a(value) === FNV1A;
  }

  function setError(msg) {
    if (!gate || !errorEl) return;
    errorEl.textContent = msg || '';
    const has = !!msg;
    gate.classList.toggle('has-error', has);
    if (input) {
      if (has) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
    if (has) {
      gate.classList.add('is-shaking');
      clearTimeout(shakeTimer);
      shakeTimer = setTimeout(() => { if (gate) gate.classList.remove('is-shaking'); }, 520);
    }
  }

  function whenUnlocked(cb) {
    if (typeof cb !== 'function') return;
    if (unlocked) { cb(); return; }
    pending.push(cb);
  }

  function releaseApp() {
    if (app) {
      app.removeAttribute('inert');
      app.removeAttribute('aria-hidden');
    }
    document.body.classList.remove('gate-locked');
  }

  // instant: 已经从同标签页的 sessionStorage 读到解锁标记（刷新 / 重试），直接放行。
  function grant(instant) {
    if (unlocked) return;
    unlocked = true;
    releaseApp();
    if (!gate) return;
    if (gate.contains(document.activeElement) && document.activeElement && document.activeElement.blur) {
      document.activeElement.blur();
    }
    gate.setAttribute('aria-hidden', 'true');
    if (instant) {
      gate.hidden = true;
    } else {
      leaving = true;
      gate.classList.add('is-leaving');
      clearTimeout(leaveTimer);
      leaveTimer = setTimeout(() => { gate.hidden = true; }, 980);
    }
    const cbs = pending.splice(0);
    for (let i = 0; i < cbs.length; i++) {
      try { cbs[i](); } catch (e) { console.error('[SnowGate] unlock callback failed', e); }
    }
  }

  async function onSubmit(e) {
    if (e) e.preventDefault();
    if (busy || leaving || unlocked) return;
    const value = (input && input.value ? input.value : '').replace(/\D/g, '');
    if (value.length !== 4) {
      setError(EMPTY_MSG);
      if (input) input.focus({ preventScroll: true });
      return;
    }
    busy = true;
    if (gate) gate.classList.add('is-checking');
    let ok = false;
    try { ok = await verify(value); } catch (err) { ok = false; }
    busy = false;
    if (gate) gate.classList.remove('is-checking');
    if (ok) {
      setError('');
      remember();
      grant(false);
      return;
    }
    setError(FAIL_MSG);
    if (input) {
      input.value = '';
      input.focus({ preventScroll: true });
      try { input.select(); } catch (err) {}
    }
  }

  function onInput() {
    if (!input) return;
    const clean = input.value.replace(/\D/g, '').slice(0, 4);
    if (clean !== input.value) input.value = clean;
    if (errorEl && errorEl.textContent) setError('');
    if (gate) gate.classList.remove('has-error', 'is-shaking');
  }

  function init() {
    gate = document.getElementById('gate');
    app = document.getElementById('app');
    form = document.getElementById('gate-form');
    input = document.getElementById('gate-input');
    errorEl = document.getElementById('gate-error');
    if (!gate) { unlocked = true; return; }

    if (readUnlocked()) {
      grant(true);
      return;
    }

    document.body.classList.add('gate-locked');
    if (app) {
      app.setAttribute('inert', '');
      app.setAttribute('aria-hidden', 'true');
    }
    if (form) form.addEventListener('submit', onSubmit);
    if (input) input.addEventListener('input', onInput);
    gate.addEventListener('pointerdown', (e) => {
      if (document.activeElement !== input && !leaving && input) {
        // 点背景 / 卡片时轻轻把注意力带回输入框，但不打断按钮的点击。
        const t = e.target;
        if (t && t.closest && t.closest('button, a, input')) return;
        input.focus({ preventScroll: true });
      }
    });
    // 桌面端自动落焦；手机端不自动弹键盘，让入场画面先安静地出现。
    try {
      if (window.matchMedia && window.matchMedia('(pointer: fine)').matches && input) {
        setTimeout(() => {
          if (!unlocked && input && document.activeElement !== input) {
            try { input.focus({ preventScroll: true }); } catch (e) {}
          }
        }, 120);
      }
    } catch (e) {}
  }

  if (readUnlocked()) document.documentElement.classList.add('gate-remembered');
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.SnowGate = {
    storageKey: STORE_KEY,
    isUnlocked: () => unlocked,
    whenUnlocked: whenUnlocked
  };
})();
