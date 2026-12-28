/** 移动端工具栏只留一行；放不下时末位改「更多」，其余在上方弹出。 */

export const NOTES_TOOLBAR_MORE_ATTR = 'data-ext-notes-toolbar-more';
export const NOTES_TOOLBAR_OVERFLOW_CLASS = 'ext-notes-top-bar-slot--overflow';
export const NOTES_TOOLBAR_BREAK_CLASS = 'ext-notes-toolbar-more-break';

const moreOpenByRoot = new WeakMap<HTMLElement, boolean>();
const moreLabelByRoot = new WeakMap<HTMLElement, string>();
const boundBars = new WeakSet<HTMLElement>();
let applying = false;
let pendingApply: { root: HTMLElement; moreLabel: string } | null = null;

export function isApplyingNotesToolbarOverflow(): boolean {
  return applying;
}

export function isNotesMobileToolbar(_root?: HTMLElement): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(max-width: 720px)').matches;
}

export function countVisibleToolbarSlots(
  widths: number[],
  available: number,
  moreWidth: number,
): number {
  if (widths.length === 0) return 0;
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (total <= available + 0.5) return widths.length;
  const budget = Math.max(0, available - moreWidth);
  let used = 0;
  let count = 0;
  for (const width of widths) {
    if (count > 0 && used + width > budget + 0.5) break;
    used += width;
    count += 1;
  }
  return Math.min(widths.length - 1, Math.max(1, count));
}

function slotWidth(node: HTMLElement): number {
  const style = window.getComputedStyle(node);
  return (
    node.getBoundingClientRect().width +
    (Number.parseFloat(style.marginLeft) || 0) +
    (Number.parseFloat(style.marginRight) || 0)
  );
}

function isDivider(node: Element): boolean {
  return node.classList.contains('top-bar-divider');
}

function toolbarSlots(inner: HTMLElement): HTMLElement[] {
  return [...inner.children].filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  );
}

function moreIcon(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="18" cy="12" r="1.8" fill="currentColor"/></svg>`;
}

function barInnerWidth(bar: HTMLElement): number {
  const style = window.getComputedStyle(bar);
  return (
    bar.clientWidth -
    (Number.parseFloat(style.paddingLeft) || 0) -
    (Number.parseFloat(style.paddingRight) || 0)
  );
}

function hideSlot(node: HTMLElement, hidden: boolean): void {
  node.classList.toggle(NOTES_TOOLBAR_OVERFLOW_CLASS, hidden);
}

function clearSlotOrder(slots: HTMLElement[]): void {
  for (const slot of slots) {
    hideSlot(slot, false);
    if (slot.style.order) slot.style.removeProperty('order');
  }
}

function trimVisibleDividers(
  slots: HTMLElement[],
  visibleCount: number,
): number {
  let count = visibleCount;
  while (count > 0 && isDivider(slots[count - 1]!)) count -= 1;
  return Math.max(1, count);
}

function ensureMoreButton(
  bar: HTMLElement,
  label: string,
  onToggle: () => void,
): HTMLButtonElement {
  let button = bar.querySelector<HTMLButtonElement>(
    `:scope > [${NOTES_TOOLBAR_MORE_ATTR}]`,
  );
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'ext-notes-toolbar-more-btn';
    button.setAttribute(NOTES_TOOLBAR_MORE_ATTR, 'true');
    button.innerHTML = moreIcon();
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      event.stopPropagation();
      onToggle();
    });
    bar.appendChild(button);
  } else if (button.parentElement !== bar) {
    bar.appendChild(button);
  }
  if (button.getAttribute('aria-label') !== label) {
    button.setAttribute('aria-label', label);
  }
  if (button.title !== label) button.title = label;
  return button;
}

function ensureBreak(bar: HTMLElement): HTMLElement {
  let br = bar.querySelector<HTMLElement>(
    `:scope > .${NOTES_TOOLBAR_BREAK_CLASS}`,
  );
  if (!br) {
    br = document.createElement('div');
    br.className = NOTES_TOOLBAR_BREAK_CLASS;
    br.setAttribute('aria-hidden', 'true');
    bar.appendChild(br);
  }
  return br;
}

function closeMore(root: HTMLElement): void {
  moreOpenByRoot.set(root, false);
  applyNotesToolbarOverflow(root, {
    moreLabel: moreLabelByRoot.get(root) ?? 'More',
  });
}

function bindBarClicks(root: HTMLElement, bar: HTMLElement): void {
  if (boundBars.has(bar)) return;
  boundBars.add(bar);
  bar.addEventListener('pointerdown', event => {
    if (moreOpenByRoot.get(root) !== true) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(`[${NOTES_TOOLBAR_MORE_ATTR}]`)) return;
    if (
      target.closest('.top-bar-heading-selector') &&
      !target.closest('.top-bar-heading-option')
    ) {
      return;
    }
    if (
      !target.closest(
        '.top-bar-item, .top-bar-heading-option, .top-bar-heading-button',
      )
    ) {
      return;
    }
    window.setTimeout(() => closeMore(root), 0);
  });
}

function ensureBackdrop(root: HTMLElement, moreLabel: string): void {
  let backdrop = root.querySelector<HTMLButtonElement>(
    '.ext-notes-toolbar-more-backdrop',
  );
  if (!backdrop) {
    backdrop = document.createElement('button');
    backdrop.type = 'button';
    backdrop.className = 'ext-notes-toolbar-more-backdrop';
    backdrop.addEventListener('click', () => closeMore(root));
    root.appendChild(backdrop);
  }
  if (backdrop.getAttribute('aria-label') !== moreLabel) {
    backdrop.setAttribute('aria-label', moreLabel);
  }
}

export function resetNotesToolbarOverflow(root: HTMLElement): void {
  moreOpenByRoot.delete(root);
  root.classList.remove('ext-notes-crepe--toolbar-more-open');
  root.querySelector('.ext-notes-toolbar-more-backdrop')?.remove();
  const bar = root.querySelector<HTMLElement>('.milkdown-top-bar');
  if (!bar) return;
  bar.classList.remove(
    'ext-notes-toolbar--overflow',
    'ext-notes-toolbar--more-open',
  );
  bar.querySelector(`:scope > [${NOTES_TOOLBAR_MORE_ATTR}]`)?.remove();
  bar.querySelector(`:scope > .${NOTES_TOOLBAR_BREAK_CLASS}`)?.remove();
  const inner = bar.querySelector<HTMLElement>('.top-bar-inner');
  if (inner) clearSlotOrder(toolbarSlots(inner));
}

export function applyNotesToolbarOverflow(
  root: HTMLElement,
  options: { moreLabel: string },
): void {
  moreLabelByRoot.set(root, options.moreLabel);
  if (applying) {
    pendingApply = { root, moreLabel: options.moreLabel };
    return;
  }
  applying = true;
  try {
    const bar = root.querySelector<HTMLElement>('.milkdown-top-bar');
    const inner = bar?.querySelector<HTMLElement>('.top-bar-inner');
    if (!bar || !inner) return;

    if (!isNotesMobileToolbar(root)) {
      resetNotesToolbarOverflow(root);
      return;
    }

    const moreOpen = moreOpenByRoot.get(root) === true;
    const toggle = () => {
      moreOpenByRoot.set(root, !(moreOpenByRoot.get(root) === true));
      applyNotesToolbarOverflow(root, {
        moreLabel: moreLabelByRoot.get(root) ?? options.moreLabel,
      });
    };
    const more = ensureMoreButton(bar, options.moreLabel, toggle);
    const br = ensureBreak(bar);
    bindBarClicks(root, bar);

    const slots = toolbarSlots(inner);
    clearSlotOrder(slots);
    more.hidden = true;
    br.hidden = true;
    more.style.order = '1';

    const available = barInnerWidth(bar);
    if (available < 8) return;

    const widths = slots.map(slotWidth);
    more.hidden = false;
    const moreWidth = Math.max(slotWidth(more), 36);
    more.hidden = true;

    let visibleCount = countVisibleToolbarSlots(widths, available, moreWidth);
    if (visibleCount >= slots.length) {
      more.hidden = true;
      br.hidden = true;
      moreOpenByRoot.set(root, false);
      bar.classList.remove(
        'ext-notes-toolbar--overflow',
        'ext-notes-toolbar--more-open',
      );
      root.classList.remove('ext-notes-crepe--toolbar-more-open');
      root.querySelector('.ext-notes-toolbar-more-backdrop')?.remove();
      return;
    }

    visibleCount = trimVisibleDividers(slots, visibleCount);
    more.hidden = false;
    more.setAttribute('aria-expanded', moreOpen ? 'true' : 'false');
    more.classList.toggle('ext-notes-toolbar-more-btn--open', moreOpen);
    bar.classList.add('ext-notes-toolbar--overflow');
    bar.classList.toggle('ext-notes-toolbar--more-open', moreOpen);

    slots.forEach((slot, index) => {
      slot.style.order = index < visibleCount ? '0' : '2';
    });

    if (!moreOpen) {
      for (const slot of slots.slice(visibleCount)) hideSlot(slot, true);
      br.hidden = true;
      root.classList.remove('ext-notes-crepe--toolbar-more-open');
      root.querySelector('.ext-notes-toolbar-more-backdrop')?.remove();
      return;
    }

    const overflow = slots.slice(visibleCount);
    let leading = 0;
    while (leading < overflow.length && isDivider(overflow[leading]!)) {
      hideSlot(overflow[leading]!, true);
      leading += 1;
    }
    br.hidden = false;
    br.style.order = '1';
    root.classList.add('ext-notes-crepe--toolbar-more-open');
    ensureBackdrop(root, options.moreLabel);
  } finally {
    queueMicrotask(() => {
      applying = false;
      const next = pendingApply;
      pendingApply = null;
      if (next)
        applyNotesToolbarOverflow(next.root, { moreLabel: next.moreLabel });
    });
  }
}
