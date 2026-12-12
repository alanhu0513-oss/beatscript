import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');

await rm(dist, { recursive: true, force: true });
await mkdir(path.join(dist, 'src'), { recursive: true });

await cp(path.join(root, 'index.html'), path.join(dist, 'index.html'));
await cp(path.join(root, 'style.css'), path.join(dist, 'style.css'));
await cp(path.join(root, 'src'), path.join(dist, 'src'), { recursive: true });
await writeFile(path.join(dist, '.nojekyll'), '');

console.log(`Built GitHub Pages artifact at ${dist}`);
