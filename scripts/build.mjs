// node scripts/build.mjs [--dev]  → dist/index.html, one file with everything in it.
import { build } from 'esbuild'; import { mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'; import { workers } from './plugin.mjs';
const dev = process.argv.includes('--dev'); mkdirSync('dist', { recursive: true });
const r = await build({ entryPoints: ['src/start.ts'], bundle: true, minify: !dev, format: 'iife', target: 'es2022', write: false, logLevel: 'error', legalComments: 'none', plugins: [workers], charset: 'utf8', define: { DEV_BUILD: String(dev) } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const about = 'The Last Ranger is a first-person survival game with a slow-burning mystery, played in the browser. You are the new ranger of a remote forest valley; the last one vanished, and you have one year. Walk by landmarks, paper map and compass, keep warm, read tracks and weather, and work out what happened. Keyboard and mouse, gamepad and touch; three saves.';
const thanks = readFileSync('node_modules/three/LICENSE', 'utf8').trim().replace(/--+/g, '-');
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>The Last Ranger</title>
<meta name="claude:search" content="${about}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0b0e0d">
<style>html,body{margin:0;height:100%;background:#0b0e0d;color:#cfc8b8;overflow:hidden;overscroll-behavior:none;touch-action:none}body{position:fixed;inset:0;font-family:Georgia,'Iowan Old Style','Palatino Linotype',serif}noscript{display:block;padding:20vh 8vw;font-size:20px}</style>
</head>
<body>
<noscript>The Last Ranger needs JavaScript and WebGL 2.</noscript>
<script>${js}</script>
</body>
</html>
<!--
This page contains three.js, https://threejs.org

${thanks}
-->
`;
writeFileSync(dev ? 'dist/dev.html' : 'dist/index.html', html); console.log((dev ? 'dist/dev.html ' : 'dist/index.html ') + (statSync(dev ? 'dist/dev.html' : 'dist/index.html').size / 1024).toFixed(0) + ' KB');
