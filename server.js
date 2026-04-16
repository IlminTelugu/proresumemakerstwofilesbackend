import express from 'express';
import puppeteer from 'puppeteer';
import cors from 'cors';

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ─── Health check ─────────────────────────────────────────────────
app.get('/', (req, res) => {
    res.json({ status: 'ok', message: 'PDF Generation Server is running' });
});

// ─── GET /generate-pdf?url=<encoded-url> ──────────────────────────
// Opens the given URL in Puppeteer and returns a PDF
app.get('/generate-pdf', async (req, res) => {
    const { url } = req.query;
    if (!url) {
        return res.status(400).json({ error: 'Missing "url" query parameter' });
    }

    let browser = null;
    try {
        console.log(`[PDF] Generating from URL: ${url}`);

        browser = await puppeteer.launch({
            headless: 'new',
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--font-render-hinting=none',
            ],
        });

        const page = await browser.newPage();

        // Set viewport to A4-ish width for consistent rendering
        await page.setViewport({ width: 794, height: 1123 });

        // Navigate and wait for full load
        await page.goto(url, {
            waitUntil: 'networkidle0',
            timeout: 60000,
        });

        // Wait for all fonts to be ready
        await page.evaluateHandle('document.fonts.ready');

        // Small extra wait for any late-rendering icons/fonts
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Generate the PDF
        const pdf = await page.pdf({
            format: 'A4',
            printBackground: true,
            margin: {
                top: '10mm',
                bottom: '10mm',
                left: '10mm',
                right: '10mm',
            },
            preferCSSPageSize: true,
        });

        await browser.close();
        browser = null;

        // Send PDF response
        res.set({
            'Content-Type': 'application/pdf',
            'Content-Disposition': 'attachment; filename=resume.pdf',
            'Content-Length': pdf.length,
        });
        res.send(pdf);

        console.log(`[PDF] Successfully generated (${(pdf.length / 1024).toFixed(1)} KB)`);
    } catch (error) {
        console.error('[PDF] Generation Error:', error.message);
        if (browser) await browser.close();
        res.status(500).json({ error: 'Failed to generate PDF', details: error.message });
    }
});

// ─── POST /generate-pdf ───────────────────────────────────────────
// Accepts { html } in the body -  renders it directly (no external URL needed)
app.post('/generate-pdf', async (req, res) => {
    const { html } = req.body;
    if (!html) {
        return res.status(400).json({ error: 'Missing "html" in request body' });
    }

    let browser = null;
    try {
        console.log(`[PDF] Generating from HTML content...`);

        browser = await puppeteer.launch({
            headless: 'new',
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--font-render-hinting=none',
            ],
        });

        const page = await browser.newPage();
        await page.setViewport({ width: 794, height: 1123 });

        // Set the HTML content directly
        await page.setContent(html, {
            waitUntil: 'networkidle0',
            timeout: 60000,
        });

        // Wait for fonts
        await page.evaluateHandle('document.fonts.ready');
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Generate PDF
        const pdf = await page.pdf({
            format: 'A4',
            printBackground: true,
            margin: {
                top: '10mm',
                bottom: '10mm',
                left: '10mm',
                right: '10mm',
            },
            preferCSSPageSize: true,
        });

        await browser.close();
        browser = null;

        res.set({
            'Content-Type': 'application/pdf',
            'Content-Disposition': 'attachment; filename=resume.pdf',
            'Content-Length': pdf.length,
        });
        res.send(pdf);

        console.log(`[PDF] Successfully generated from HTML (${(pdf.length / 1024).toFixed(1)} KB)`);
    } catch (error) {
        console.error('[PDF] Generation Error:', error.message);
        if (browser) await browser.close();
        res.status(500).json({ error: 'Failed to generate PDF', details: error.message });
    }
});

// ─── Start Server ─────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
