# file-content-extractor

从常见文档里抽纯文本的前端库：**txt / doc / docx / xls / xlsx / pdf / md / 图片（OCR）**。
继承自 [sensitive_word_management_system](../sensitive_word_management_system) 里跑通的那套提取算法，
重点保留「多编码自动探测 + 乱码检测」那一块。

> 适用场景：用户上传文件 → 后端要拿纯文本做关键词匹配 / 分类 / 摘要 / 搜索索引。
> 在前端先把内容洗干净，能省掉后端一大堆 PDF/Office 解析依赖。

## 支持的格式

| 类别 | 后缀 | 引擎 | 备注 |
|------|------|------|------|
| `text` | `.txt` `.csv` `.log` 无后缀 | 内置多编码探测 | UTF-8 / GB18030 / GBK / Big5 / UTF-16 / Shift-JIS / EUC-KR / ISO-8859-1 / KOI8-R 等 |
| `docx` | `.docx` | mammoth | 旧版 `.doc` 用文本片段扫描兜底（建议转 docx） |
| `excel` | `.xlsx` `.xls` | xlsx | 过滤纯数字 / 序号列 |
| `pdf` | `.pdf` | pdfjs-dist | 默认按页提取文本（扫描件请走 OCR） |
| `markdown` | `.md` `.markdown` | marked | parse → 去 HTML 标签 |
| `image` | `.png` `.jpg` `.jpeg` `.gif` `.bmp` `.webp` | tesseract.js | 默认 `chi_sim+eng` |

## 安装

> ⚠️ 包名是 **`@cat_tom/file-content-extractor`**（带 scope），不是裸名。

库的解析引擎全部以 `peerDependencies` 声明，**npm 7+ 会自动装上**。按你要处理的格式挑：

### 只处理 txt / md（最轻量）

```bash
npm install @cat_tom/file-content-extractor
```

只装本库和 `marked`，可处理 `.txt` `.csv` `.md` `.markdown` 无后缀文件。

### 加 Word / Excel / PDF / OCR

按需要加装引擎：

```bash
# Word 文档（.docx）
npm install @cat_tom/file-content-extractor mammoth

# Excel（.xlsx / .xls）
npm install @cat_tom/file-content-extractor xlsx

# PDF
npm install @cat_tom/file-content-extractor pdfjs-dist

# 图片 OCR
npm install @cat_tom/file-content-extractor tesseract.js
```

### 全格式

```bash
npm install @cat_tom/file-content-extractor \
  mammoth \
  xlsx \
  pdfjs-dist \
  tesseract.js
```

### 验证装好了

```bash
node -e "import('@cat_tom/file-content-extractor').then(m => console.log(typeof m.extractFileContent))"
# 期望输出: function
```

> 用 pnpm / yarn 也一样，`pnpm add` / `yarn add` 同样能自动装 peer。

## 最小用法（任意 JS 框架）

```ts
import { extractFileContent } from '@cat_tom/file-content-extractor'

// 在 <input type="file"> 的 change 事件里：
const file = e.target.files[0]
const result = await extractFileContent(file)

if (result.success) {
  console.log(result.content)   // 纯文本
  console.log(result.category)  // 'pdf' | 'docx' | ...
} else {
  console.error(result.error)
}
```

## Vue 3 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import FileContentExtractor, { extractFileContent } from '@cat_tom/file-content-extractor'
import type { ExtractResult } from '@cat_tom/file-content-extractor'

const text = ref('')
const onResult = (r: ExtractResult) => {
  if (r.success) text.value = r.content
}
</script>

<template>
  <FileContentExtractor :multiple="true" @result="onResult" />
  <pre>{{ text }}</pre>
</template>
```

## 批量

```ts
import { extractFilesContent } from '@cat_tom/file-content-extractor'

const results = await extractFilesContent(files, { /* options */ }, 4)
// 并发 4 个，结果按完成顺序追加
```

## 选项

```ts
interface ExtractorOptions {
  /** OCR 识别语言，默认 'chi_sim+eng'；只要英文可以传 'eng' 省一半下载量 */
  ocrLanguages?: string
  /** OCR 进度回调 */
  onOcrProgress?: (info: { status: string; progress: number }) => void
  /**
   * PDF.js worker 源。
   * 推荐用 cdnjs：`https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js`
   * 不传也能跑，但会卡主线程。
   */
  pdfWorkerSrc?: string
  /** 文本最大返回字符数，防止大文件把页面卡死。默认 5MB，0 表示不限制。 */
  maxContentLength?: number
}
```

## PDF.js worker 配置

Vite 项目里最简单的做法 —— 在 `index.html` 加：

```html
<script type="module">
  import { GlobalWorkerOptions } from 'pdfjs-dist'
  GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
</script>
```

或者在调用 `extractFileContent` 时传 `pdfWorkerSrc`：

```ts
await extractFileContent(file, {
  pdfWorkerSrc: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
})
```

## 关于"无乱码"

`extractFromText`（在 `src/utils/encoding.ts`）做了三件事保证中文不乱码：

1. **多编码顺序尝试** —— UTF-8 → GB18030 → GBK → Big5 → UTF-16 ...
2. **乱码检测** —— 检测控制字符、U+FFFD 替换符、BOM、连续控制序列、非 ASCII 比例
3. **评分挑最佳** —— 候选编码解码后按"有效字符比例 + 中文加权 + 有意义模式数"打分

跑过的格式：UTF-8 / GB18030 / GBK / Big5 / UTF-16 LE/BE / Shift-JIS / EUC-JP / EUC-KR / ISO-8859-1 / windows-1252 / KOI8-R / ISO-8859-5 / windows-1251。

## 调试

```ts
const r = await extractFileContent(file)
console.log({
  category: r.category,    // 识别到的文件类别
  encoding: r.encoding,    // 文本实际用的编码
  size: r.size,
  success: r.success,
})
```

## 本地跑 demo

```bash
npm install
npm run dev
# 打开 http://localhost:5174/demo/
```

## 打包

```bash
npm run build:lib
# 产物在 dist/：file-content-extractor.js / .cjs / .umd + .d.ts
```

## 项目结构

```
src/
├── index.ts                     # 主入口，dispatcher
├── FileContentExtractor.vue     # 可选 Vue 3 组件
├── types.ts                     # TS 类型
├── utils/
│   ├── fileType.ts              # 文件后缀识别
│   └── encoding.ts              # 多编码探测、评分、乱码检测
└── extractors/
    ├── textExtractor.ts         # txt
    ├── binaryExtractor.ts       # 兜底（无后缀、.doc 等）
    ├── docxExtractor.ts         # .docx (mammoth)
    ├── docExtractor.ts          # .doc 尽力而为
    ├── excelExtractor.ts        # .xlsx/.xls (xlsx)
    ├── pdfExtractor.ts          # .pdf (pdfjs-dist)
    ├── markdownExtractor.ts     # .md (marked)
    └── imageExtractor.ts        # 图片 OCR (tesseract.js)
```

## License

MIT
