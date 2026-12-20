/** Human-readable locator slugs, e.g. Cabinet "A" -> "CbA", Shelf "2" -> "Shf2". */
const SLUG_RULES = {
  cabinet: { prefix: 'Cb', strip: /cabinet/i },
  shelf: { prefix: 'Shf', strip: /shelf/i },
  bin: { prefix: 'Bin', strip: /bin/i },
};

function formatLocatorSlug(name, type) {
  if (!name) return '';
  const compact = name.replace(/\s+/g, '');
  const rule = SLUG_RULES[String(type).toLowerCase()];
  return rule ? `${rule.prefix}${compact.replace(rule.strip, '')}` : compact;
}

module.exports = { formatLocatorSlug };
