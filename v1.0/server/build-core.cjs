const fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, ".."),
  out = path.join(root, "uniCloud-alipay/cloudfunctions/withus/generated");
fs.mkdirSync(out, { recursive: true });
for (const [file, name] of [
  ["src/utils/schedule.js", "schedule"],
  ["src/agent/Permission.js", "Permission"],
  ["src/agent/Negotiation.js", "Negotiation"],
  ["src/data/classroom.js", "classroom"],
]) {
  let text = fs.readFileSync(path.join(root, file), "utf8");
  const exports = [...text.matchAll(/export (?:function|const) (\w+)/g)].map(
    (m) => m[1],
  );
  text = text
    .replace(
      /import\s*\{([\s\S]*?)\}\s*from\s*"[^"]*\/([^/]+)\.js";/g,
      (_, names, module) => `const {${names}} = require('./${module}.cjs');`,
    )
    .replace(/export /g, "");
  fs.writeFileSync(
    path.join(out, name + ".cjs"),
    "// Generated from " +
      file +
      " by server/build-core.cjs. Do not edit.\n" +
      text +
      "\nmodule.exports={" +
      exports.join(",") +
      "};\n",
  );
}
