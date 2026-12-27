// Scopes the Tap Grab Now design CSS under `.tgn` so it cannot restyle the Tailwind dashboards.
// usage: node scope-css.cjs <projectRoot> <in.css> <out.css>
const path = require("path");
const fs = require("fs");
const [root, input, output] = process.argv.slice(2);
const postcss = require(require.resolve("postcss", { paths: [root] }));

// Design class names that are also Tailwind utilities; renamed so the two never meet.
const RENAMES = { container: "tgn-container", collapse: "tgn-collapse", prose: "tgn-prose" };

const renameClasses = (sel) =>
  sel.replace(/\.([A-Za-z0-9_-]+)/g, (m, name) => {
    // only whole class names, and BEM variants of the renamed block (prose--legal)
    for (const [from, to] of Object.entries(RENAMES)) {
      if (name === from) return "." + to;
      if (name.startsWith(from + "--") || name.startsWith(from + "__")) return "." + to + name.slice(from.length);
    }
    return m;
  });

const scope = (sel) => {
  sel = renameClasses(sel.trim());
  if (sel === ":root") return sel;
  if (/^html\b/.test(sel)) return sel.replace(/^html/, "html.tgn-html");
  if (/^body\b/.test(sel)) return sel.replace(/^body/, ".tgn");
  return ".tgn " + sel;
};

const css = fs.readFileSync(input, "utf8");
const result = postcss([
  {
    postcssPlugin: "tgn-scope",
    Rule(rule) {
      if (rule.__done) return;
      rule.__done = true;
      const parent = rule.parent;
      if (parent && parent.type === "atrule" && /keyframes$/i.test(parent.name)) return;
      rule.selectors = rule.selectors.map(scope);
    },
    Declaration(decl) {
      if (!decl.value.includes("url(")) return;
      decl.value = decl.value
        .replace(/url\("\.\.\/fonts\//g, 'url("./fonts/')
        .replace(/url\("\.\.\/images\//g, 'url("./images/');
    },
  },
]).process(css, { from: undefined }).css;

const banner =
  "/* Generated from tabgrabnow/assets/css/" + path.basename(input) +
  ": every rule scoped under .tgn (see client/src/styles/tgn/README.md). */\n";
fs.writeFileSync(output, banner + result);
console.log("wrote", output);
