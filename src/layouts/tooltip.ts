const ROW_SEPARATOR = '|';
const TOOLTIP_TARGET_SELECTOR = '[data-tooltip]';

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

const showTooltip = (target: HTMLElement): void => {
  const lines = (target.dataset.tooltip ?? '').split(ROW_SEPARATOR);
  tooltip.replaceChildren();
  lines.forEach((line, index) => (index === 0 ? appendCategory(line) : appendValue(line)));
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
