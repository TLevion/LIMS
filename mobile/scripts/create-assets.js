const fs = require('fs');
const path = require('path');

// 1x1 teal PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const assetsDir = path.join(__dirname, '..', 'assets');
const files = ['icon.png', 'splash-icon.png', 'adaptive-icon.png', 'favicon.png'];

if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

for (const file of files) {
  fs.writeFileSync(path.join(assetsDir, file), PNG);
}

console.log('Created placeholder assets in /assets');
