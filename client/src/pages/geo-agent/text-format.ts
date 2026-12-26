const PP_PATTERN = /([+-]?\d+(?:\.\d+)?)\s*(?:pp\b|个百分点)/gi;

export function stripPpUnits(html: string): string {
  return html.replace(PP_PATTERN, '$1%');
}
