export function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return { r, g, b };
}

export function parseMarkdownHeaders(markdown) {
  const tokens = marked.lexer(markdown);
  return tokens
    .filter(token => token.type === 'heading')
    .map(header => ({
      ...header,
      text: header.text.replace(/\*\*|\*|_|\$/g, '').trim()
    }));
}
