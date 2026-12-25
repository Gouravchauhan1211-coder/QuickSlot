import pdfParse from "pdf-parse";
import mammoth from "mammoth";

export const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB

const PDF_MIME = "application/pdf";
const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function isAllowedResumeFile(mimeType: string, fileName: string): boolean {
  const lower = fileName.toLowerCase();
  if (mimeType === PDF_MIME || lower.endsWith(".pdf")) return true;
  if (mimeType === DOCX_MIME || lower.endsWith(".docx")) return true;
  return false;
}

export function normalizeResumeMime(mimeType: string, fileName: string): string {
  const lower = fileName.toLowerCase();
  if (mimeType === PDF_MIME || lower.endsWith(".pdf")) return PDF_MIME;
  if (mimeType === DOCX_MIME || lower.endsWith(".docx")) return DOCX_MIME;
  return mimeType || "application/octet-stream";
}

function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractResumeText(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): Promise<string> {
  const normalizedMime = normalizeResumeMime(mimeType, fileName);

  if (normalizedMime === PDF_MIME) {
    const parsed = await pdfParse(buffer);
    return cleanExtractedText(parsed.text || "");
  }

  if (normalizedMime === DOCX_MIME) {
    const result = await mammoth.extractRawText({ buffer });
    return cleanExtractedText(result.value || "");
  }

  throw new Error("Unsupported resume file format. Only PDF and DOCX are allowed.");
}
