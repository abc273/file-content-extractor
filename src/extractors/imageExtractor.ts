/**
 * 图片 OCR：tesseract.js
 *
 * 注意：
 * - 首次加载会下载训练数据（中文 + 英文 约 10~20MB），会消耗一些时间和流量
 * - 进度通过 options.onOcrProgress 回调出去
 * - 如果只需要英文，ocrLanguages 传 'eng' 能省一半下载量
 */

import * as Tesseract from 'tesseract.js'
import type { ExtractorOptions, OcrProgressCallback } from '../types'

export async function extractFromImage(
  file: File | Blob,
  options?: ExtractorOptions,
): Promise<string> {
  const imageUrl = URL.createObjectURL(file)
  const lang = options?.ocrLanguages ?? 'chi_sim+eng'
  const onProgress: OcrProgressCallback | undefined = options?.onOcrProgress

  try {
    const { data } = await Tesseract.recognize(imageUrl, lang, {
      logger: (m: { status: string; progress: number }) => {
        onProgress?.({ status: m.status, progress: m.progress })
      },
    })
    return data.text
  } finally {
    URL.revokeObjectURL(imageUrl)
  }
}
