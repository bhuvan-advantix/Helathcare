/**
 * Strip dangerous tags, inline event handlers, and javascript: URIs from HTML
 * before rendering with dangerouslySetInnerHTML.
 */
export function sanitizeHtml(html: string): string {
    if (!html) return '';
    return html
        .replace(/<\s*(script|style|iframe|object|embed|form|meta|link|base)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
        .replace(/<\s*(script|style|iframe|object|embed|form|meta|link|base)[^>]*\/?>/gi, '')
        .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/(href|src|action)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*'|javascript:[^\s>]+)/gi, '$1="#"')
        .replace(/(href|src)\s*=\s*(?:"\s*data:text\/html[^"]*"|'\s*data:text\/html[^']*')/gi, '$1="#"');
}
