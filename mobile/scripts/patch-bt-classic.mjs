import fs from "node:fs";
import path from "node:path";

const target = path.join(
  import.meta.dirname,
  "..",
  "node_modules",
  "react-native-bluetooth-classic",
  "android",
  "build.gradle"
);

if (!fs.existsSync(target)) {
  process.exit(0);
}

const content = fs.readFileSync(target, "utf8");
if (content.includes("buildConfig = true") || content.includes("buildConfig true")) {
  process.exit(0);
}

const needle = 'namespace = "kjd.reactnative.bluetooth"';
if (!content.includes(needle)) {
  process.exit(0);
}

const updated = content.replace(
  needle,
  `${needle}\n        buildFeatures {\n            buildConfig = true\n        }`
);
fs.writeFileSync(target, updated, "utf8");
console.log("Patched react-native-bluetooth-classic build.gradle (buildFeatures.buildConfig = true)");
