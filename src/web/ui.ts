/** Small DOM helpers for the control rail. No framework, no build magic. */

export interface SectionHandle {
  el: HTMLElement;
  body: HTMLElement;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else node.setAttribute(k, v);
  }
  for (const child of children) node.append(child);
  return node;
}

export function section(title: string, open = true): SectionHandle {
  const body = el('div', { class: 'section-body' });
  const chev = el('span', { class: 'chev' });
  chev.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const head = el('button', { class: 'section-head', type: 'button', 'aria-expanded': String(open) }, [title, chev]);
  const wrapper = el('div', { class: `section${open ? '' : ' closed'}` }, [head, body]);
  head.addEventListener('click', () => {
    const closed = wrapper.classList.toggle('closed');
    head.setAttribute('aria-expanded', String(!closed));
  });
  return { el: wrapper, body };
}

export interface SliderOptions {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  format?: (v: number) => string;
  onInput: (v: number) => void;
  onCommit?: (v: number) => void;
}

export function slider(opts: SliderOptions): HTMLElement {
  const valueEl = el('span', { class: 'value' }, [opts.format ? opts.format(opts.value) : String(opts.value)]);
  const input = el('input', {
    type: 'range',
    min: String(opts.min),
    max: String(opts.max),
    step: String(opts.step),
    value: String(opts.value),
    'aria-label': opts.label,
  }) as HTMLInputElement;
  input.addEventListener('input', () => {
    const v = Number(input.value);
    valueEl.textContent = opts.format ? opts.format(v) : String(v);
    opts.onInput(v);
  });
  input.addEventListener('change', () => opts.onCommit?.(Number(input.value)));
  return el('div', { class: 'field' }, [
    el('div', { class: 'field-row' }, [el('label', {}, [opts.label]), valueEl]),
    input,
  ]);
}

export interface ChipOption { id: string; label: string }

export function chips(options: ChipOption[], selected: string | null, onPick: (id: string) => void): HTMLElement {
  const wrap = el('div', { class: 'chips' });
  for (const opt of options) {
    const btn = el('button', {
      class: 'chip',
      type: 'button',
      'aria-pressed': String(opt.id === selected),
    }, [opt.label]);
    btn.addEventListener('click', () => {
      for (const other of Array.from(wrap.children)) other.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-pressed', 'true');
      onPick(opt.id);
    });
    wrap.append(btn);
  }
  return wrap;
}

export function swatches(options: { hex: string; name: string }[], selected: string, onPick: (hex: string) => void): HTMLElement {
  const wrap = el('div', { class: 'swatches' });
  for (const opt of options) {
    const btn = el('button', {
      class: 'swatch',
      type: 'button',
      title: opt.name,
      'aria-label': opt.name,
      'aria-pressed': String(opt.hex.toLowerCase() === selected.toLowerCase()),
      style: `background:${opt.hex}`,
    });
    btn.addEventListener('click', () => {
      for (const other of Array.from(wrap.children)) other.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-pressed', 'true');
      onPick(opt.hex);
    });
    wrap.append(btn);
  }
  return wrap;
}

export function colourRow(label: string, value: string, onPick: (hex: string) => void): HTMLElement {
  const input = el('input', { type: 'color', value, 'aria-label': label }) as HTMLInputElement;
  input.addEventListener('input', () => onPick(input.value));
  return el('div', { class: 'field' }, [
    el('div', { class: 'field-row' }, [el('label', {}, [label])]),
    el('div', { class: 'colour-row' }, [input]),
  ]);
}

export function fieldLabel(text: string): HTMLElement {
  return el('div', { class: 'field' }, [el('div', { class: 'field-row' }, [el('label', {}, [text])])]);
}
