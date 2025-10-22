import { fontUrls, embeddedFonts } from './constants.js';

export async function loadAndEmbedAllFonts(pdfDoc) {
  pdfDoc.registerFontkit(fontkit);
  for (const fontName in fontUrls) {
    try {
      const url = fontUrls[fontName];
      const fontBytes = await fetch(url).then(res => res.arrayBuffer());
      embeddedFonts[fontName] = await pdfDoc.embedFont(fontBytes);
    } catch (error) {
      console.error(`Failed to load and embed font ${fontName}:`, error);
      if (fontName.includes('Bold')) {
        embeddedFonts[fontName] = await pdfDoc.embedFont(PDFLib.StandardFonts.HelveticaBold);
      } else {
        embeddedFonts[fontName] = await pdfDoc.embedFont(PDFLib.StandardFonts.Helvetica);
      }
    }
  }
}

export async function getPdfFont(fontName, pdfDoc) {
  if (embeddedFonts[fontName]) {
    return embeddedFonts[fontName];
  }

  const { StandardFonts } = PDFLib;
  const fontMap = {
    'Helvetica': StandardFonts.Helvetica,
    'HelveticaBold': StandardFonts.HelveticaBold,
    'TimesRoman': StandardFonts.TimesRoman,
    'TimesRomanBold': StandardFonts.TimesRomanBold,
    'Courier': StandardFonts.Courier,
    'CourierBold': StandardFonts.CourierBold
  };
  return pdfDoc.embedFont(fontMap[fontName] || StandardFonts.Helvetica);
}
