import { createPageLoader, safeBase } from './community-api.js';
import { createCommentCard } from './community-card.js';

export { avatarUrl, safeBase, validatePayload } from './community-api.js';

function whenVisible(element, callback) {
  if (!element) return;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); callback(); }
    }, { rootMargin:'200px' });
    observer.observe(element);
  } else callback();
}

function metricsController(root, config, loadPage) {
  if (!root) return { show() {} };
  const status = root.querySelector('[data-community-status]');
  const retry = root.querySelector('[data-community-retry]');
  let loading = false;
  function show(data) {
    const states = data.metrics.status ?? {};
    const values = { people:data.metrics.people, ongoing:states.ongoing ?? 0, completed:states.completed ?? 0 };
    for (const [name, value] of Object.entries(values)) root.querySelector(`[data-metric="${name}"]`).textContent = value.toLocaleString(document.documentElement.lang);
    root.querySelector('[data-community-stats]').hidden = false;
    status.textContent = '';
    retry.hidden = true;
  }
  async function load() {
    if (loading) return;
    loading = true;
    retry.disabled = true;
    root.setAttribute('aria-busy', 'true');
    status.textContent = config.loadingText;
    try { show(await loadPage(1)); }
    catch { status.textContent = config.errorText; retry.hidden = false; }
    finally { loading = false; retry.disabled = false; root.removeAttribute('aria-busy'); }
  }
  retry.addEventListener('click', () => { void load(); });
  whenVisible(root, () => { void load(); });
  return { show };
}

function commentsController(root, config, base, loadPage, metrics) {
  const status = root.querySelector('[data-community-status]');
  const more = root.querySelector('[data-community-more]');
  const retry = root.querySelector('[data-community-retry]');
  const people = root.querySelector('[data-community-people]');
  let currentPage = 0;
  let loading = false;
  async function load(focusNew = false) {
    if (loading) return;
    loading = true;
    more.disabled = retry.disabled = true;
    status.textContent = config.loadingText;
    root.setAttribute('aria-busy', 'true');
    try {
      const data = await loadPage(currentPage + 1);
      metrics.show(data);
      const cards = data.participants.filter(person => person.message.trim()).map(person => createCommentCard(person, config, base));
      people.append(...cards);
      currentPage = data.pagination.page;
      more.hidden = !data.pagination.has_next;
      retry.hidden = true;
      const emptyMessage = data.pagination.has_next ? config.emptyPageText : config.emptyText;
      status.textContent = people.children.length ? '' : emptyMessage;
      if (focusNew && cards.length) {
        const heading = cards[0].querySelector('h3');
        heading.tabIndex = -1;
        heading.focus();
      }
    } catch {
      status.textContent = config.errorText;
      retry.hidden = false;
      more.hidden = true;
    } finally {
      root.removeAttribute('aria-busy');
      more.disabled = retry.disabled = false;
      loading = false;
    }
  }
  more.addEventListener('click', () => { void load(true); });
  retry.addEventListener('click', () => { void load(true); });
  whenVisible(root, () => { void load(); });
}

function startCommunity(root) {
  const config = JSON.parse(document.querySelector('#community-options').textContent);
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const base = safeBase(isLocal ? config.localBaseUrl : config.baseUrl);
  root.querySelector('[data-community-portal]').href = `${base}/entrar/`;
  const loadPage = createPageLoader(base);
  const metrics = metricsController(document.querySelector('[data-community-metrics]'), config, loadPage);
  commentsController(root, config, base, loadPage, metrics);
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-community]');
  if (root) {
    try { startCommunity(root); }
    catch {
      for (const region of document.querySelectorAll('[data-community], [data-community-metrics]')) {
        region.querySelector('[data-community-status]').textContent = region.dataset.unavailableText;
      }
    }
  }
}
