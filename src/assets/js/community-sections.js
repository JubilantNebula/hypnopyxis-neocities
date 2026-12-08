export function visibleSections(site) {
  const sections = site.sections.filter(section => section.visible);
  if (!site.community.enabled) return sections;
  const metrics = {
    id:'community-metrics', label:site.community.metricsTitle,
    navLabel:site.community.metricsNavLabel, kicker:site.community.metricsKicker,
    visible:true,
  };
  const comments = {
    id:'community', label:site.community.title,
    navLabel:site.community.commentsNavLabel, kicker:site.community.kicker,
    visible:true,
  };
  const about = sections.findIndex(section => section.id === 'about');
  sections.splice(about + 1, 0, metrics);
  const credits = sections.findIndex(section => section.id === 'credits');
  sections.splice(credits < 0 ? sections.length : credits, 0, comments);
  return sections;
}
