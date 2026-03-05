import DOMPurify from 'dompurify'

/**
 * Sanitize HTML from game data (ability tree descriptions, aspect tooltips).
 * Strips all dangerous tags/attributes (script, img onerror, iframe, etc.)
 * while preserving safe inline formatting.
 */
export function sanitizeGameHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['span', 'br', 'b', 'i', 'em', 'strong', 'u'],
    ALLOWED_ATTR: ['style', 'class'],
  }) as string
}

/**
 * Sanitize aspect description HTML. Sanitizes FIRST via DOMPurify,
 * then converts element damage class names to inline color styles.
 */
export function sanitizeAspectHtml(html: string): string {
  // Fix malformed break tags before sanitization
  const fixed = html.replace(/<\/br>/gi, '<br/>')
  // Sanitize first to strip dangerous tags/attributes
  const clean = sanitizeGameHtml(fixed)
  // Then apply element color styling on already-safe output
  return clean
    .replace(/class='mc-white'/g, 'style="color:#ffffff"')
    .replace(/class='nDam'/g,    'style="color:#ffffff"')
    .replace(/class='eDam'/g,    'style="color:#00AA00"')
    .replace(/class='tDam'/g,    'style="color:#FFAA00"')
    .replace(/class='fDam'/g,    'style="color:#FF5555"')
    .replace(/class='aDam'/g,    'style="color:#EEEEEE"')
    .replace(/class='wDam'/g,    'style="color:#55AAFF"')
}
