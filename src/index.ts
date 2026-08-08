/**
 * file-content-extractor
 *
 * 主入口：根据文件后缀分派到不同的 extractor，统一返回 ExtractResult
 */

import type { ExtractResult, ExtractorOptions, FileCategory } from './types'
import { detectFileCategory } from './utils/fileType'
import { extractFromText } from './extractors/textExtractor'
import { extractFromBinary } from './extractors/binaryExtractor'
import { extractFromDocx } from './extractors/docxExtractor'
import { extractFromDoc } from './extractors/docExtractor'
import { extractFromExcel } from './extractors/excelExtractor'
import { extractFromPdf } from './extractors/pdfExtractor'
import { extractFromMarkdown } from './extractors/markdownExtractor'
import { extractFromImage } from './extractors/imageExtractor'

export * from './types'
export {
  detectFileCategory,
  SUPPORTED_EXTENSIONS,
  SUPPORTED_MIME,
} from './utils/fileType'

/**
 * 提取单个文件的内容
 *
 * @example
 * ```ts
 * const result = await extractFileContent(file, {
 *   onOcrProgress: ({ progress }) => console.log(`OCR ${(progress * 100).toFixed(0)}%`),
 * })
 * if (result.success) {
 *   console.log(result.content)
 * }
 * ```
 */
export async function extractFileContent(
  file: File | Blob,
  options: ExtractorOptions = {},
): Promise<ExtractResult> {
  const fileName = (file as File).name ?? 'unknown'
  const size = file.size
  const category: FileCategory = detectFileCategory(fileName)

  const baseResult: Omit<ExtractResult, 'content' | 'success' | 'error'> = {
    fileName,
    size,
    category,
  }

  try {
    const { text, encoding } = await dispatch(file, category, options)
    const capped = capLength(text, options.maxContentLength)
    return {
      ...baseResult,
      content: capped,
      success: true,
      encoding,
    }
  } catch (err) {
    return {
      ...baseResult,
      content: '',
      success: false,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

/**
 * 批量提取，自动并发（建议控制在 4~8 个并发以免 OOM）
 */
export async function extractFilesContent(
  files: Array<File | Blob>,
  options: ExtractorOptions = {},
  concurrency = 4,
): Promise<ExtractResult[]> {
  const results: ExtractResult[] = []
  const queue = [...files]
  const workers: Promise<void>[] = []

  for (let i = 0; i < concurrency; i++) {
    workers.push(
      (async () => {
        while (queue.length) {
          const next = queue.shift()
          if (!next) break
          results.push(await extractFileContent(next, options))
        }
      })(),
    )
  }
  await Promise.all(workers)
  return results
}

/* ----------------------------- 内部分派 ----------------------------- */

async function dispatch(
  file: File | Blob,
  category: FileCategory,
  options: ExtractorOptions,
): Promise<{ text: string; encoding?: string }> {
  switch (category) {
    case 'text':
      return extractFromText(file)
    case 'docx':
      return { text: await extractFromDocx(file) }
    case 'doc':
      return { text: await extractFromDoc(file) }
    case 'xlsx':
    case 'xls':
      return { text: await extractFromExcel(file) }
    case 'pdf':
      return { text: await extractFromPdf(file, options) }
    case 'markdown':
      return { text: await extractFromMarkdown(file) }
    case 'image':
      return { text: await extractFromImage(file, options) }
    case 'binary':
    default:
      return extractFromBinary(file)
  }
}

function capLength(text: string, max?: number): string {
  const limit = max ?? 5 * 1024 * 1024
  if (limit > 0 && text.length > limit) {
    return text.slice(0, limit)
  }
  return text
}
