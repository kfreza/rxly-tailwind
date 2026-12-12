// Monthly/yearly toggle; CSS shows .cs_when_monthly/.cs_when_yearly from [data-billing].
export function initPricing() {
  const root = document.querySelector('[data-pricing]');
  if (!root) return;
  const buttons = [...root.querySelectorAll('[data-billing-option]')];

  const set = (billing) => {
    root.dataset.billing = billing;
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.billingOption === billing)));
  };

  buttons.forEach((b) => b.addEventListener('click', () => set(b.dataset.billingOption)));
  set(root.dataset.billing || 'monthly');
}
