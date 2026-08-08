import { createApp, ref, h } from 'vue'
import FileContentExtractor from '../src/FileContentExtractor.vue'
import { extractFileContent, SUPPORTED_MIME } from '../src/index'
import type { ExtractResult } from '../src/types'

const App = {
  setup() {
    const text = ref<string>('')
    const meta = ref<ExtractResult | null>(null)
    const file = ref<File | null>(null)

    const onFile = async (e: Event) => {
      const f = (e.target as HTMLInputElement).files?.[0]
      if (!f) return
      file.value = f
      const r = await extractFileContent(f)
      meta.value = r
      text.value = r.content
    }

    return () =>
      h('div', { style: { maxWidth: '900px', margin: '40px auto', fontFamily: 'system-ui' } }, [
        h('h1', 'file-content-extractor demo'),
        h('p', { style: { color: '#666' } }, '上传任意 txt / docx / xlsx / pdf / md / 图片，验证提取效果。'),

        h('div', { style: { marginBottom: '16px' } }, [
          h(FileContentExtractor, {
            multiple: true,
            onResult: (r: ExtractResult) => {
              meta.value = r
              text.value = r.content
            },
          }),
        ]),

        h('div', [
          h('label', ['或者直接选一个文件: ',
            h('input', { type: 'file', accept: SUPPORTED_MIME, onChange: onFile }),
          ]),
        ]),

        meta.value
          ? h('div', { style: { marginTop: '24px' } }, [
              h('h3', `${meta.value.fileName} — ${meta.value.category}`),
              meta.value.encoding
                ? h('p', { style: { color: '#999', fontSize: '12px' } }, `编码: ${meta.value.encoding}`)
                : null,
              h('pre', {
                style: {
                  background: '#f5f7fa',
                  padding: '12px',
                  borderRadius: '6px',
                  whiteSpace: 'pre-wrap',
                  maxHeight: '500px',
                  overflow: 'auto',
                },
              }, text.value || '(空)'),
            ])
          : null,
      ])
  },
}

createApp(App).mount('#app')
