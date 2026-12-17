export const defaultWidgetSettings = {
  color: '#8b5cf6',
  title: 'Rastrear seu pedido',
  subtitle: 'Acompanhe seu pedido em tempo real',
  buttonText: 'Buscar pedido',
  placeholder: 'Digite seu código de rastreio',
};

export function trackingPageBaseUrl(env = process.env) {
  return new URL(env.TRACKING_PAGE_URL || '/rastreamento/', env.PUBLIC_URL || 'http://localhost:8787').toString();
}

function mountTrackingWidget(settings, trackingUrl) {
  const script = document.currentScript;
  if (!script) return;

  const container = document.createElement('div');
  const root = container.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    :host { display: block; color-scheme: light; font: 16px/1.5 system-ui, sans-serif; }
    form { box-sizing: border-box; max-width: 460px; padding: 24px; margin: auto;
      border: 1px solid #ddd; border-radius: 14px; color: #171717; background: #fff; }
    h2, p { margin: 0 0 12px; }
    label { display: block; margin-bottom: 4px; }
    input, button { box-sizing: border-box; width: 100%; font: inherit; border-radius: 8px; padding: 10px 12px; }
    input { border: 1px solid #767676; color: #171717; background: #fff; }
    button { margin-top: 12px; border: 2px solid var(--widget-color); background: #fff;
      color: #171717; font-weight: 600; cursor: pointer; }
    :focus-visible { outline: 2px solid #171717; outline-offset: 3px; }
  `;
  const form = document.createElement('form');
  form.style.setProperty('--widget-color', settings.color);
  form.action = trackingUrl;
  form.method = 'get';

  const title = document.createElement('h2');
  title.textContent = settings.title;
  const subtitle = document.createElement('p');
  subtitle.textContent = settings.subtitle;
  const label = document.createElement('label');
  label.htmlFor = 'tracking-code';
  label.textContent = 'Código de rastreio';
  const input = document.createElement('input');
  input.id = 'tracking-code';
  input.name = 'codigo';
  input.placeholder = settings.placeholder;
  input.required = true;
  input.maxLength = 80;
  const button = document.createElement('button');
  button.type = 'submit';
  button.textContent = settings.buttonText;
  input.addEventListener('input', () => input.setCustomValidity(''));
  form.addEventListener('submit', (event) => {
    input.value = input.value.trim().toUpperCase();
    if (!input.value) {
      event.preventDefault();
      input.setCustomValidity('Digite seu código de rastreio.');
      input.reportValidity();
    }
  });

  const destination = new URL(trackingUrl);
  destination.searchParams.delete('codigo');
  for (const [name, value] of destination.searchParams) {
    const field = document.createElement('input');
    field.type = 'hidden';
    field.name = name;
    field.value = value;
    form.append(field);
  }
  form.append(title);
  if (settings.subtitle) form.append(subtitle);
  form.append(label, input, button);
  root.append(style, form);
  script.before(container);
}

export function trackingWidgetScript(settings) {
  return `(${mountTrackingWidget.toString()})(${JSON.stringify(settings)}, ${JSON.stringify(trackingPageBaseUrl())});`;
}
