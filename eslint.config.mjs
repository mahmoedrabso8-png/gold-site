// A linter, because `node --check` is a syntax check and we have been treating it as a correctness
// check (Main, 2 Jan 2027, after 1dfa095 shipped a poster that used `declines` without declaring it:
// node --check passed, the site build never parses that file, and no test reached its top level, so the
// next run would have posted a card and then died with ReferenceError).
//
// Deliberately minimal: no-undef and no-unused-vars, nothing stylistic. A linter that argues about
// quotes is a linter people turn off, and the point here is one class of bug found in one second on
// every push, including in the files nothing else parses.
const nodeGlobals = {
  console: 'readonly', process: 'readonly', Buffer: 'readonly', URL: 'readonly', URLSearchParams: 'readonly',
  fetch: 'readonly', Headers: 'readonly', Request: 'readonly', Response: 'readonly', FormData: 'readonly',
  setTimeout: 'readonly', clearTimeout: 'readonly', setInterval: 'readonly', clearInterval: 'readonly',
  setImmediate: 'readonly', queueMicrotask: 'readonly', structuredClone: 'readonly', AbortController: 'readonly',
  TextEncoder: 'readonly', TextDecoder: 'readonly', atob: 'readonly', btoa: 'readonly', performance: 'readonly',
  __dirname: 'readonly', __filename: 'readonly', require: 'readonly', module: 'writable', exports: 'writable',
  global: 'readonly', Intl: 'readonly',
  // Runtime globals the linter does not know by default: the service worker and browser surfaces some
  // of these scripts run in, and Node's AbortSignal.
  AbortSignal: 'readonly', AbortController: 'readonly', HTMLRewriter: 'readonly', self: 'readonly', caches: 'readonly',
  clients: 'readonly', location: 'readonly', addEventListener: 'readonly', Event: 'readonly',
  MessageEvent: 'readonly', navigator: 'readonly', window: 'readonly', document: 'readonly',
};

export default [
  {
    ignores: [
      'node_modules/**', 'data/**', '.git/**', 'dist/**', '**/*.min.js',
      // A code fragment, not a module: it ends in a top-level `return` because it is pasted into a page
      // by hand. Linting it as a module reports a parse error and nothing else.
      'scripts/noon-extract.js',
    ],
  },
  {
    // Browser surfaces: these run in a page or a worker, so the DOM globals are expected there and only
    // there. Keeping them scoped means a Node script that reaches for `document` is still an error.
    files: ['site/**/*.js', 'site/**/*.mjs', 'functions/**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        window: 'readonly', document: 'readonly', navigator: 'readonly', location: 'readonly',
        localStorage: 'readonly', sessionStorage: 'readonly', fetch: 'readonly', console: 'readonly',
        setTimeout: 'readonly', clearTimeout: 'readonly', setInterval: 'readonly', clearInterval: 'readonly',
        requestAnimationFrame: 'readonly', IntersectionObserver: 'readonly', MutationObserver: 'readonly',
        URL: 'readonly', URLSearchParams: 'readonly', Image: 'readonly', history: 'readonly',
        self: 'readonly', caches: 'readonly', clients: 'readonly', addEventListener: 'readonly',
        AbortController: 'readonly', AbortSignal: 'readonly', CustomEvent: 'readonly', Event: 'readonly',
        DOMParser: 'readonly', XMLHttpRequest: 'readonly', FormData: 'readonly', Blob: 'readonly',
        performance: 'readonly', matchMedia: 'readonly', getComputedStyle: 'readonly', screen: 'readonly',
      },
    },
    // The site's browser files are concatenated into one bundle and share one global scope, so a
    // reference to a function defined in a sibling file is not an undeclared identifier. no-undef is off
    // there and on everywhere else; unused variables are still checked.
    rules: { 'no-undef': 'off', 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }] },
  },
  {
    files: ['**/*.mjs', '**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: nodeGlobals,
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
    },
  },
];
