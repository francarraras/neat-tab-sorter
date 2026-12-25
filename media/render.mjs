// Renders the extension icons, README preview and Chrome Web Store images and video.
//   npm install && npm run render       (or `npm run studio` to preview and tweak them live)
import { bundle } from '@remotion/bundler';
import { getCompositions, openBrowser, renderMedia, renderStill } from '@remotion/renderer';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const media = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(media, '..');
const out = file => path.join(root, file);
const serveUrl = await bundle({ entryPoint: path.join(media, 'src', 'index.jsx') });
fs.mkdirSync(out('docs'), { recursive: true });

// Reuse a single disposable browser for the entire render, even on large machines.
const browser = await openBrowser('chrome', { browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE });
try {
    const options = { serveUrl, puppeteerInstance: browser };
    const compositions = await getCompositions(serveUrl, { puppeteerInstance: browser });
    const composition = id => compositions.find(item => item.id === id);
    for (const [id, file] of [
        ['Icon16', 'src/img/16.png'],
        ['Icon32', 'src/img/32.png'],
        ['Icon48', 'src/img/48.png'],
        ['Icon128', 'src/img/128.png'],
        ['Icon128', 'store/icon-128.png'],
        ['ScreenshotSort', 'store/screenshot-1-sort.png'],
        ['ScreenshotMenu', 'store/screenshot-3-menu.png'],
        ['ScreenshotGroups', 'store/screenshot-2-groups.png'],
        ['PromoSmall', 'store/promo-small-440x280.png'],
        ['PromoMarquee', 'store/promo-marquee-1400x560.png'],
        ['SocialPreview', 'docs/social-preview.png'],
    ]) {
        await renderStill({ ...options, composition: composition(id), output: out(file), imageFormat: 'png' });
        console.log(`Rendered ${file}`);
    }

    await renderMedia({
        ...options, composition: composition('Demo'), concurrency: 1, codec: 'h264', crf: 14,
        colorSpace: 'bt709', outputLocation: out('store/demo-video.mp4'),
    });
    console.log('Rendered store/demo-video.mp4');

    // Render the GIF in full color, then reduce it to a single shared palette.
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'neat-tab-sorter-'));
    try {
        const intermediate = path.join(folder, 'preview.mov');
        await renderMedia({
            ...options, composition: composition('ReadmePreview'), concurrency: 1,
            codec: 'prores', proResProfile: '4444', scale: 0.75, outputLocation: intermediate,
        });
        const ffmpeg = spawnSync('npx', ['remotion', 'ffmpeg', '-y', '-loglevel', 'error', '-i', intermediate, '-vf',
            'split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle',
            out('docs/preview.gif')], { cwd: media, stdio: 'inherit' });
        if (ffmpeg.status !== 0) throw new Error('ffmpeg failed to make the GIF');
        console.log(`Rendered docs/preview.gif (${(fs.statSync(out('docs/preview.gif')).size / 1e6).toFixed(1)} MB)`);
    } finally {
        fs.rmSync(folder, { recursive: true, force: true });
    }
} finally {
    await browser.close({ silent: true });
}
