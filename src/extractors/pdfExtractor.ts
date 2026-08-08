/**
 * .pdf 提取：pdfjs-dist
 *
 * 重要：pdfjs-dist 在浏览器里需要 worker，否则会在主线程跑非常慢。
 * 使用方需要：
 *   1. 在打包工具里把 pdf.worker.min.js 拷到 public 目录，或
 *   2. 通过 options.pdfWorkerSrc 传一个 CDN URL
 *
 * Worker 路径示例（cdnjs）:
 *   `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS.version}/pdf.worker.min.js`
 */

import * as PDFJS from 'pdfjs-dist'
import { readFileAsArrayBuffer } from '../utils/encoding'
import type { ExtractorOptions } from '../types'

export async function extractFromPdf(
  file: File | Blob,
  options?: ExtractorOptions,
): Promise<string> {
  if (options?.pdfWorkerSrc) {
    PDFJS.GlobalWorkerOptions.workerSrc = options.pdfWorkerSrc
  }

  const arrayBuffer = await readFileAsArrayBuffer(file)
  const pdf = await PDFJS.getDocument({ data: arrayBuffer }).promise

  let text = ''
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const pageText = (content.items as Array<{ str: string }>).map((it) => it.str).join(' ')
    text += pageText + ' '
  }

  return text
}
