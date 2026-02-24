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
