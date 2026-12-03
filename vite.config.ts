import { cloudflare } from '@cloudflare/vite-plugin';
import vinext from 'vinext';
import { defineConfig, type Plugin } from 'vite';

// @umami/react-zen re-exports all of lucide-react into an internal icons_exports object
// via `import * as lucide_react_star` even though it only reads ~16 icons and never exports
// the namespace. Rewriting to explicit named imports lets Rollup tree-shake the unused icons.
function treeShakeReactZenIcons(): Plugin {
  return {
    name: 'tree-shake-react-zen-icons',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('@umami/react-zen/dist/index.mjs')) {
        return null;
      }

      const starImport = "import * as lucide_react_star from 'lucide-react';";
      const reExport = /var icons_exports = \{\};\r?\n__reExport\(icons_exports, lucide_react_star\);/;

      if (
        !code.includes(starImport) ||
        !reExport.test(code) ||
        code.includes('icons_exports[') ||
        code.includes('lucide_react_star[')
      ) {
        return null;
      }

      const usedIcons = new Set<string>();
      for (const match of code.matchAll(/\b(?:icons_exports|lucide_react_star)\.([A-Za-z0-9_$]+)\b/g)) {
        usedIcons.add(match[1]);
      }

      if (usedIcons.size === 0) {
        return null;
      }

      const names = [...usedIcons].sort().join(', ');
      const transformed = code
        .replace(starImport, `import { ${names} } from 'lucide-react';`)
        .replace(reExport, `var icons_exports = { ${names} };`);

      return { code: transformed, map: null };
    },
  };
}

export default defineConfig({
  plugins: [
    treeShakeReactZenIcons(),
    vinext(),
    cloudflare({
      viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] },
      persistState: { path: '.wrangler/state' },
      types: { generate: false },
    }),
  ],
});
