/** Small DOM and misc helpers shared by every page. */
export const qs = (selector, root = document) => root.querySelector(selector);

/** Create an element. Props: class, text, on:{event:fn}; anything else becomes an attribute. */
export function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'on') for (const [name, fn] of Object.entries(value)) node.addEventListener(name, fn);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...kids.flat().filter(Boolean));
  return node;
}

let toastTimer;
export function toast(message) {
  let box = qs('#toast');
  if (!box) {
    box = el('div', { id: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(box);
  }
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 2200);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied to clipboard');
  } catch {
    toast('Copy failed – please select the text and copy manually');
  }
}

export function paramInt(name, fallback) {
  const n = Number.parseInt(new URLSearchParams(location.search).get(name) ?? '', 10);
  return Number.isInteger(n) ? n : fallback;
}

/** Whole days since 1970 for the visitor's LOCAL calendar date (stable all day). */
export function dayNumber(date = new Date()) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5);
}

/** Replace a container's content with an error message and an optional retry button. */
export function showError(container, message, retry) {
  container.replaceChildren(
    el('div', { class: 'notice', role: 'alert' }, el('p', { text: message }),
      retry ? el('button', { class: 'btn', type: 'button', text: 'Try again', on: { click: retry } }) : null),
  );
}
