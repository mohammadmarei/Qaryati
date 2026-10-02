import { useRef, useState, type DragEvent } from 'react'
import { FileImage, UploadCloud, X } from 'lucide-react'
import { useI18n } from '@/hooks/useI18n'
import { cn } from '@/utils/cn'

interface LocalFile {
  name: string
  size: number
  preview?: string
}

/**
 * Drag-and-drop file picker. Files stay in the browser as object URLs;
 * nothing is uploaded anywhere.
 */
export function FileUpload({ accept = 'image/*', multiple = true, onChange }: { accept?: string; multiple?: boolean; onChange?: (files: LocalFile[]) => void }) {
  const { t, formatNumber } = useI18n()
  const inputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<LocalFile[]>([])
  const [dragging, setDragging] = useState(false)

  const add = (list: FileList | null) => {
    if (!list) return
    const next = Array.from(list).map((f) => ({
      name: f.name,
      size: f.size,
      preview: f.type.startsWith('image/') ? URL.createObjectURL(f) : undefined,
    }))
    const merged = multiple ? [...files, ...next] : next.slice(0, 1)
    setFiles(merged)
    onChange?.(merged)
  }

  const remove = (i: number) => {
    const merged = files.filter((_, idx) => idx !== i)
    setFiles(merged)
    onChange?.(merged)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    add(e.dataTransfer.files)
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition',
          dragging ? 'border-olive-400 bg-olive-50' : 'border-stone-line bg-beige/50 hover:border-olive-300 hover:bg-beige',
        )}
      >
        <span className="flex size-11 items-center justify-center rounded-full bg-white text-olive shadow-soft">
          <UploadCloud className="size-5" />
        </span>
        <span className="text-sm font-medium text-ink">{t('Drop images here or click to browse', 'اسحب الصور هنا أو انقر للاختيار')}</span>
        <span className="text-xs text-muted">{t('Previewed locally only — files are not uploaded in this demo', 'تُعرض محليًا فقط — لا يتم رفع الملفات في هذا العرض')}</span>
      </button>
      <input ref={inputRef} type="file" accept={accept} multiple={multiple} className="sr-only" onChange={(e) => add(e.target.files)} tabIndex={-1} aria-hidden />
      {files.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="group relative overflow-hidden rounded-xl border border-stone-line bg-white">
              {f.preview ? (
                <img src={f.preview} alt="" className="aspect-[4/3] w-full object-cover" />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center bg-beige text-muted">
                  <FileImage className="size-6" />
                </div>
              )}
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                <span className="truncate text-xs text-ink">{f.name}</span>
                <span className="shrink-0 text-[0.65rem] text-muted">{formatNumber(Math.round(f.size / 1024))} KB</span>
              </div>
              <button
                type="button"
                onClick={() => remove(i)}
                className="absolute end-1.5 top-1.5 rounded-full bg-white/90 p-1 text-ink shadow transition hover:bg-white"
                aria-label={t('Remove file', 'إزالة الملف')}
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
