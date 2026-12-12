// Fade/slide elements with .cs_reveal into view once.
export function initReveal() {
  const items = document.querySelectorAll('.cs_reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('cs_is_in'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('cs_is_in');
        io.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  items.forEach((el) => io.observe(el));
}
