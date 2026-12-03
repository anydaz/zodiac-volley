/** Shared Prettier settings (docs/guidelines/general.md → Formatting & lint). */
export const prettierConfig = {
  printWidth: 100,
  singleQuote: true,
  trailingComma: 'all',
  plugins: ['prettier-plugin-svelte'],
  overrides: [{ files: '*.svelte', options: { parser: 'svelte' } }],
};
