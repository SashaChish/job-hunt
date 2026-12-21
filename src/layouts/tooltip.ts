/*
 * The text of a target is lines separated by "|". The first line names the category. A line that
 * leads with a number is a value and its label. Any other line is a notice, which comes with a sign.
 */
const ROW_SEPARATOR = '|';
const TOOLTIP_TARGET_SELECTOR = '[data-tooltip]';
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
/** A value leads with a number, or with the dash of a day without a run. */
const VALUE_LEAD = /^[\d–]/;
const SIGN_ATTRIBUTES: [string, string][] = [
  ['width', '12'],
  ['height', '12'],
  ['viewBox', '0 0 12 12'],
  ['fill', 'none'],
  ['stroke', 'currentColor'],
  ['stroke-width', '1.25'],
  ['stroke-linecap', 'round'],
  ['stroke-linejoin', 'round'],
  ['aria-hidden', 'true'],
];
const SIGN_LINES = ['M6 1.75 10.75 10H1.25Z', 'M6 5v2.2M6 8.4v.1'];

const tooltip = document.createElement('div');
tooltip.className = 'tooltip';
tooltip.setAttribute('role', 'tooltip');
tooltip.hidden = true;
document.body.append(tooltip);

const appendCategory = (line: string): void => {
  const row = document.createElement('div');
  row.className = 'tooltip-category';
  row.textContent = line;
  tooltip.append(row);
};

/** A line such as "3 salary stated": the number leads, the label follows. */
const appendValue = (line: string): void => {
  const row = document.createElement('div');
  const labelStart = line.indexOf(' ');
  const value = document.createElement('strong');
  value.textContent = line.slice(0, labelStart);
  row.append(value, document.createTextNode(line.slice(labelStart)));
  tooltip.append(row);
};

/** A triangle with a mark: the sign of a notice, in the colour of the text beside it. */
const createSign = (): SVGSVGElement => {
  const sign = document.createElementNS(SVG_NAMESPACE, 'svg');
  for (const [name, value] of SIGN_ATTRIBUTES) sign.setAttribute(name, value);
  for (const line of SIGN_LINES) {
    const path = document.createElementNS(SVG_NAMESPACE, 'path');
    path.setAttribute('d', line);
    sign.append(path);
  }
  return sign;
};

/** A sentence that says why something is as it is, with a sign before it. */
const appendNotice = (text: string): void => {
  const row = document.createElement('div');
  row.className = 'tooltip-notice';
  row.append(createSign(), document.createTextNode(text));
  tooltip.append(row);
};

const appendLine = (line: string, index: number): void => {
  if (index === 0) {
    appendCategory(line);
  } else if (VALUE_LEAD.test(line)) {
    appendValue(line);
  } else {
    appendNotice(line);
  }
};

const showTooltip = (target: HTMLElement): void => {
  const lines = (target.dataset.tooltip ?? '').split(ROW_SEPARATOR);
  /* The panel of the month picker lies in the top layer of the page, above everything else. A tooltip for something in it lies in it too, or the panel would cover the tooltip. */
  (target.closest<HTMLElement>(':popover-open') ?? document.body).append(tooltip);
  tooltip.replaceChildren();
  lines.forEach(appendLine);
  tooltip.hidden = false;

  const targetBox = target.getBoundingClientRect();
  const tooltipBox = tooltip.getBoundingClientRect();
  const centeredLeft = targetBox.left + targetBox.width / 2 - tooltipBox.width / 2;
  const fitsAbove = targetBox.top - tooltipBox.height - 8 > 0;
  tooltip.style.left = `${Math.max(8, Math.min(centeredLeft, window.innerWidth - tooltipBox.width - 8))}px`;
  tooltip.style.top = `${fitsAbove ? targetBox.top - tooltipBox.height - 8 : targetBox.bottom + 8}px`;
};

const hideTooltip = (): void => {
  tooltip.hidden = true;
};

const relatedNode = (event: PointerEvent): Node | null =>
  event.relatedTarget instanceof Node ? event.relatedTarget : null;

const tooltipTarget = (element: EventTarget | null): HTMLElement | null =>
  element instanceof Element ? element.closest<HTMLElement>(TOOLTIP_TARGET_SELECTOR) : null;

/** The tooltip target the pointer is entering or leaving, or null when it moves inside one. */
const crossedTarget = (event: PointerEvent): HTMLElement | null => {
  const target = tooltipTarget(event.target);
  return target !== null && !target.contains(relatedNode(event)) ? target : null;
};

document.addEventListener('pointerover', (event) => {
  const target = crossedTarget(event);
  if (target) showTooltip(target);
});

document.addEventListener('pointerout', (event) => {
  if (crossedTarget(event)) hideTooltip();
});

document.addEventListener('focusin', (event) => {
  const target = tooltipTarget(event.target);
  if (target) showTooltip(target);
});

document.addEventListener('focusout', hideTooltip);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') hideTooltip();
});
document.addEventListener('scroll', hideTooltip, true);
