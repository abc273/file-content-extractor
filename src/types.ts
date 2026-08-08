/**
 * 公共类型定义
 */

/** 支持的文件类别 */
export type FileCategory =
  | 'text' // txt / 无后缀
  | 'doc' // 旧版 .doc（二进制）
  | 'docx' // .docx
  | 'xls' // .xls
  | 'xlsx' // .xlsx
  | 'pdf' // .pdf
  | 'markdown' // .md
  | 'image' // png/jpg/jpeg/gif/bmp
  | 'binary' // 兜底

/** 单个文件提取结果 */
export interface ExtractResult {
  /** 源文件名 */
  fileName: string
  /** 文件大小（字节） */
  size: number
  /** 识别到的文件类别 */
  category: FileCategory
  /** 提取出的纯文本内容 */
  content: string
  /** 是否成功 */
  success: boolean
  /** 失败时的错误信息 */
  error?: string
  /** 调试信息：使用的编码（仅 txt/二进制） */
  encoding?: string
}

/** OCR 进度回调 */
export interface OcrProgressInfo {
  status: string
  progress: number
}
export type OcrProgressCallback = (info: OcrProgressInfo) => void

/** 库级配置 */
export interface ExtractorOptions {
  /** OCR 识别语言，默认 'chi_sim+eng'，传 'eng' 只识别英文 */
  ocrLanguages?: string
  /** OCR 进度回调（仅在处理图片时触发） */
  onOcrProgress?: OcrProgressCallback
  /**
   * PDF.js worker 源。如果不传，会使用 pdfjs-dist 自带的 worker。
   * 注意：在 Vite/webpack 项目里通常需要显式设置。
   * 例：'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
   */
  pdfWorkerSrc?: string
  /**
   * 文本最大返回长度（防止超大文件把页面卡死）。默认 5MB 字符。
   * 设为 0 表示不限制。
   */
  maxContentLength?: number
}
