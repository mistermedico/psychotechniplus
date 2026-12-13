'use strict';
// Local-only visual proof. Supply an installed Playwright module when it is
// not in this repository: SPATIAL_PLAYWRIGHT_PATH=/.../playwright.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.SPATIAL_PLAYWRIGHT_PATH || 'playwright');
const directory = path.resolve(process.argv[2] || '');
if (!fs.existsSync(path.join(directory, 'index.html'))) throw Error('A generated spatial-review directory is required');
async function main() {
    const browser = await chromium.launch({ headless: true, ...(process.env.SPATIAL_CHROME_PATH ? { executablePath: process.env.SPATIAL_CHROME_PATH } : {}) });
    const context = await browser.newContext({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const report = { widths: [320, 390], families: [], screenshots: [], pageErrors: [] };
    page.on('pageerror', e => report.pageErrors.push(e.message));
    await page.route(/^https?:\/\//, route => route.abort());
    const target = path.join(directory, 'png');
    fs.mkdirSync(target, { recursive: true });
    try {
        for (let j = 1; j <= 10; j++) {
            const name = `contact-${String(j).padStart(2, '0')}`;
            await page.goto(pathToFileURL(path.join(directory, name + '.html')).href, { waitUntil: 'load' });
            await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
            const file = path.join(target, name + '.png');
            await page.screenshot({ path: file, fullPage: true });
            report.screenshots.push(file);
            console.log(`Captured ${name}`);
        }
        const files = fs.readdirSync(directory).filter(f => f.endsWith('.html') && !/^(index|contact-|answer-contact-|exp26_)/.test(f));
        for (const width of report.widths) {
            await page.setViewportSize({ width, height: 844 });
            for (const file of files) {
                await page.goto(pathToFileURL(path.join(directory, file)).href, { waitUntil: 'load' });
                await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
                const metrics = await page.evaluate(() => ({
                    overflow: document.documentElement.scrollWidth - innerWidth,
                    images: [...document.images].length,
                    failed: [...document.images].filter(i => !i.complete || i.naturalWidth === 0).length,
                    textRTL: [...document.querySelectorAll('h2,.solution p')].every(e => getComputedStyle(e).direction === 'rtl' && getComputedStyle(e).textAlign === 'right'),
                    questions: document.querySelectorAll('article').length,
                }));
                if (metrics.overflow > 1 || metrics.failed || !metrics.textRTL) throw Error(JSON.stringify({ file, width, metrics }));
                report.families.push({ file, width, ...metrics });
                if (width === 320) {
                    const card = page.locator('article').first();
                    const fileName = path.join(target, `${file.replace('.html', '')}-320.png`);
                    await card.screenshot({ path: fileName });
                    report.screenshots.push(fileName);
                }
            }
        }
        if (report.pageErrors.length) throw Error(report.pageErrors.join('\n'));
        fs.writeFileSync(path.join(directory, 'browser-report.json'), JSON.stringify(report, null, 2) + '\n');
        console.log(JSON.stringify({ familyWidthChecks: report.families.length, questionsPerWidth: report.families.filter(x => x.width === 320).reduce((s, x) => s + x.questions, 0), screenshots: report.screenshots.length, errors: report.pageErrors.length }));
    } finally {
        await context.close();
        await browser.close();
    }
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; });
