import fs from "node:fs";
import path from "node:path";

const files = [
  ["node_modules/three/build/three.module.js", "vendor/three/build/three.module.js"],
  ["node_modules/three/build/three.core.js", "vendor/three/build/three.core.js"],
  [
    "node_modules/three/examples/jsm/environments/RoomEnvironment.js",
    "vendor/three/examples/jsm/environments/RoomEnvironment.js",
  ],
];

for (const [src, dest] of files) {
  const absSrc = path.resolve(src);
  const absDest = path.resolve(dest);
  if (!fs.existsSync(absSrc)) {
    console.error(`Missing required Three.js file: ${src}`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(absDest), { recursive: true });
  fs.copyFileSync(absSrc, absDest);
}

console.log("Copied Three.js static vendor bundle to vendor/three/");
