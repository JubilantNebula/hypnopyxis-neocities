import { avatarUrl } from './community-api.js';

export function completedSummary(person, config, language) {
  const rolesLabel = person.completed_roles === 1 ? config.completedRoleLabel : config.completedRolesLabel;
  const interactionsLabel = person.completed_interactions === 1 ? config.completedInteractionLabel : config.completedInteractionsLabel;
  return `${person.completed_roles.toLocaleString(language)} ${rolesLabel} · ${person.completed_interactions.toLocaleString(language)} ${interactionsLabel}`;
}

function trustHeart(config) {
  const badge = document.createElement('span');
  badge.className = 'community-trusted';
  badge.setAttribute('role', 'img');
  badge.setAttribute('aria-label', config.trustedLabel);
  badge.title = config.trustedDescription;
  const namespace = 'http://www.w3.org/2000/svg';
  const heart = document.createElementNS(namespace, 'svg');
  heart.setAttribute('viewBox', '0 0 24 24');
  heart.setAttribute('aria-hidden', 'true');
  heart.setAttribute('focusable', 'false');
  const shape = document.createElementNS(namespace, 'path');
  shape.setAttribute('d', 'M12 21 3.5 12.8C-2 7.5 5.8-.4 12 5.6 18.2-.4 26 7.5 20.5 12.8Z');
  heart.append(shape);
  badge.append(heart);
  return badge;
}

export function createCommentCard(person, config, base) {
  const element = document.createElement('article');
  element.className = 'community-person';
  const avatar = document.createElement('div');
  avatar.className = 'community-avatar';
  const fallback = document.createElement('span');
  fallback.className = 'community-avatar-fallback';
  fallback.textContent = '◇';
  fallback.setAttribute('aria-hidden', 'true');
  const src = !person.anonymous && avatarUrl(person.avatar_url, base);
  if (src) {
    const img = document.createElement('img');
    img.alt = '';
    img.width = img.height = 48;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => img.replaceWith(fallback), { once:true });
    img.src = src;
    avatar.append(img);
  } else avatar.append(fallback);
  if (person.trusted) avatar.append(trustHeart(config));
  element.append(avatar);
  const content = document.createElement('div');
  const heading = document.createElement('h3');
  heading.textContent = person.anonymous ? config.anonymousLabel : person.name;
  content.append(heading);
  if (person.completed_roles !== undefined) {
    const stats = document.createElement('p');
    stats.className = 'community-person-stats';
    stats.textContent = completedSummary(person, config, document.documentElement.lang);
    content.append(stats);
  }
  const message = document.createElement('blockquote');
  message.className = 'community-message';
  message.textContent = person.message;
  content.append(message);
  element.append(content);
  return element;
}
