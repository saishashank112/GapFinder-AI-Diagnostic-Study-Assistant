/**
 * Accessible form validation & ARIA synchronization helper following modern-web-guidance:
 * - Defers invalid styling/ARIA state until after interaction (:user-invalid + WeakMap fallback)
 * - Lists error id in aria-describedby only while shown
 * - Announces errors via a single polite live region after blur/change
 */

let sharedAnnouncer = null;
let announceTimer = null;
let announcedField = null;

function getAnnouncer() {
  if (!sharedAnnouncer && typeof document !== 'undefined') {
    sharedAnnouncer = document.createElement('div');
    sharedAnnouncer.setAttribute('aria-live', 'polite');
    sharedAnnouncer.className = 'visually-hidden';
    document.body.append(sharedAnnouncer);
  }
  return sharedAnnouncer;
}

function linkError(el, shown) {
  const errorId = el.dataset?.error;
  if (!errorId) return;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
}

function spokenText(node) {
  const copy = node.cloneNode(true);
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  copy
    .querySelectorAll('[role="img"][aria-label]')
    .forEach((n) => n.replaceWith(`${n.getAttribute('aria-label')}: `));
  return (copy.textContent || '').replace(/\s+/g, ' ').trim();
}

function announceError(el) {
  const error = el.dataset?.error ? document.getElementById(el.dataset.error) : null;
  if (!error) return;
  const announcer = getAnnouncer();
  if (!announcer) return;
  const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
  clearTimeout(announceTimer);
  announcer.textContent = '';
  announcedField = el;
  announceTimer = setTimeout(() => {
    announcer.textContent = label + spokenText(error);
  }, 500);
}

export function attachAccessibleFormSync(rootElement) {
  if (!rootElement) return () => {};

  const supportsUserInvalid =
    typeof CSS !== 'undefined' && CSS.supports('selector(:user-invalid)');
  const dirtyState = new WeakMap();
  const flagged = new WeakSet();
  const announced = new WeakSet();

  const syncControl = (el, announce = false) => {
    if (!el.matches?.('input, select, textarea')) return;

    const isInvalid = supportsUserInvalid
      ? el.matches(':user-invalid')
      : Boolean(dirtyState.get(el)?.hasBlurred && !el.validity.valid);

    if (!supportsUserInvalid && dirtyState.get(el)?.hasBlurred) {
      el.classList.toggle('user-invalid-fallback', !el.validity.valid);
      el.classList.toggle('user-valid-fallback', el.validity.valid);
    }

    if (isInvalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        const announcer = getAnnouncer();
        if (announcer) announcer.textContent = '';
      }
    }
  };

  rootElement.querySelectorAll('input, select, textarea').forEach((el) => {
    el.setAttribute('aria-invalid', 'false');
  });

  const onBlur = (e) => {
    const el = e.target;
    if (!supportsUserInvalid && el.checkValidity) {
      const st = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      st.hasBlurred = true;
      dirtyState.set(el, st);
    }
    syncControl(el, true);
  };

  const onInput = (e) => {
    const el = e.target;
    if (!supportsUserInvalid && el.checkValidity) {
      const st = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      st.hasInteracted = true;
      dirtyState.set(el, st);
    }
    if (el.hasAttribute?.('aria-invalid')) syncControl(el, false);
  };

  const onChange = (e) => {
    const el = e.target;
    if (!supportsUserInvalid && el.checkValidity) {
      const st = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      st.hasInteracted = true;
      st.hasBlurred = true;
      dirtyState.set(el, st);
    }
    syncControl(el, true);
  };

  const onInvalid = (e) => {
    const el = e.target;
    if (!supportsUserInvalid) {
      dirtyState.set(el, { hasInteracted: true, hasBlurred: true });
    }
    announced.add(el);
    syncControl(el, false);
  };

  rootElement.addEventListener('blur', onBlur, true);
  rootElement.addEventListener('input', onInput);
  rootElement.addEventListener('change', onChange, true);
  rootElement.addEventListener('invalid', onInvalid, true);

  return () => {
    rootElement.removeEventListener('blur', onBlur, true);
    rootElement.removeEventListener('input', onInput);
    rootElement.removeEventListener('change', onChange, true);
    rootElement.removeEventListener('invalid', onInvalid, true);
  };
}
