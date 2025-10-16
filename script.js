document.getElementById('generateBtn').addEventListener('click', generateTOC);

async function generateTOC() {
    const pdfFile = document.getElementById('pdfFile').files[0];
    const markdownText = document.getElementById('markdownText').value;
    const statusEl = document.getElementById('status');
    const downloadContainer = document.getElementById('download-container');
    const generateBtn = document.getElementById('generateBtn');
    const loadingSpinner = document.getElementById('loadingSpinner');

    statusEl.textContent = '';
    downloadContainer.innerHTML = '';

    if (!pdfFile || !markdownText) {
        statusEl.textContent = 'Please provide both a PDF file and Markdown text.';
        statusEl.className = 'alert alert-danger';
        return;
    }

    generateBtn.disabled = true;
    loadingSpinner.style.display = 'inline-block';
    statusEl.textContent = 'Processing... This may take a moment.';
    statusEl.className = 'alert alert-info';

    try {
        // 1. Parse Markdown to get headers
        const headers = parseMarkdownHeaders(markdownText);
        if (headers.length === 0) {
            throw new Error('No headers found in the Markdown text.');
        }

        // 2. Find page numbers for each header in the PDF
        statusEl.textContent = 'Analyzing PDF to locate headers...';
        const headersWithPages = await findHeaderPageNumbers(pdfFile, headers);

        // 3. Generate the new PDF with a TOC
        statusEl.textContent = 'Generating new PDF with Table of Contents...';
        const newPdfBytes = await createPdfWithTOC(pdfFile, headersWithPages);

        // 4. Create a download link
        const blob = new Blob([newPdfBytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const downloadLink = document.createElement('a');
        downloadLink.href = url;
        downloadLink.download = `toc_${pdfFile.name}`;
        downloadLink.textContent = 'Download PDF with Table of Contents';
        downloadLink.className = 'btn btn-success';
        downloadContainer.appendChild(downloadLink);

        statusEl.textContent = 'Successfully generated PDF!';
        statusEl.className = 'alert alert-success';

    } catch (error) {
        console.error(error);
        statusEl.textContent = `An error occurred: ${error.message}`;
        statusEl.className = 'alert alert-danger';
    } finally {
        generateBtn.disabled = false;
        loadingSpinner.style.display = 'none';
    }
}

function parseMarkdownHeaders(markdown) {
    const tokens = marked.lexer(markdown);
    return tokens.filter(token => token.type === 'heading');
}

async function findHeaderPageNumbers(pdfFile, headers) {
    const pdfData = await pdfFile.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: pdfData }).promise;
    const numPages = pdf.numPages;
    const headerMap = new Map(headers.map(h => [h.text.trim(), null]));
    let headersFound = 0;

    for (let i = 1; i <= numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map(item => item.str).join(' ');

        for (const header of headers) {
            if (headerMap.get(header.text.trim()) === null && pageText.includes(header.text.trim())) {
                headerMap.set(header.text.trim(), i);
                headersFound++;
            }
        }
        // Optimization: if all headers are found, stop searching
        if (headersFound === headers.length) break;
    }

    return headers.map(h => ({ ...h, page: headerMap.get(h.text.trim()) }));
}

async function createPdfWithTOC(pdfFile, headersWithPages) {
    const { PDFDocument, rgb, StandardFonts } = PDFLib;

    const existingPdfBytes = await pdfFile.arrayBuffer();
    const pdfDoc = await PDFDocument.load(existingPdfBytes);
    const tocPage = pdfDoc.insertPage(0);

    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const { width, height } = tocPage.getSize();
    const margin = 50;
    let y = height - margin * 1.5;

    // Title
    tocPage.drawText('Table of Contents', {
        x: margin,
        y: y,
        font: boldFont,
        size: 24,
        color: rgb(0, 0, 0),
    });
    y -= 40;

    // TOC Entries
    for (const header of headersWithPages) {
        if (y < margin) {
            // This basic implementation doesn't handle TOC page overflow.
            // For a more robust tool, we would add a new TOC page here.
            break; 
        }

        const indent = (header.depth - 1) * 20;
        const size = 12;
        const text = header.text;
        const pageNum = header.page ? header.page.toString() : 'N/A';

        // Draw header text
        tocPage.drawText(text, {
            x: margin + indent,
            y: y,
            font: font,
            size: size,
            color: rgb(0.1, 0.1, 0.1),
        });

        // Draw page number
        const textWidth = font.widthOfTextAtSize(text, size);
        const pageNumWidth = font.widthOfTextAtSize(pageNum, size);
        tocPage.drawText(pageNum, {
            x: width - margin - pageNumWidth,
            y: y,
            font: font,
            size: size,
            color: rgb(0.1, 0.1, 0.1),
        });
        
        y -= 20;
    }

    const newPdfBytes = await pdfDoc.save();
    return newPdfBytes;
}
