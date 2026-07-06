const pdfParse = require('pdf-parse');

/**
 * Extract plain text from uploaded PDF buffer
 * @param {Buffer} pdfBuffer - Multi-part file buffer
 * @returns {Promise<string>} Cleaned extracted text
 */
const extractTextFromPdf = async (pdfBuffer) => {
  try {
    const data = await pdfParse(pdfBuffer);
    
    // Normalize line endings and collapse white spaces to optimize prompt tokens
    let text = data.text
      .replace(/\r\n/g, '\n')
      .replace(/\n+/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .trim();

    if (!text || text.length < 50) {
      throw new Error('Resume has insufficient text content. Ensure the PDF contains parseable text (not scanned images).');
    }

    return text;
  } catch (error) {
    console.error('PDF Parse Service Error:', error.message);
    throw new Error(`PDF Parsing failed: ${error.message}`);
  }
};

module.exports = { extractTextFromPdf };
