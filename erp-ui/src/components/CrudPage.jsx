import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { api, asList } from '../api'
import { useAuth } from '../auth'
import { Alert, Modal } from './ui'

const cap = (s) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1)

function Field({ f, value, onChange, lookups }) {
  const common = {
    id: f.name,
    name: f.name,
    required: f.required,
    value: value ?? '',
    onChange: (e) => onChange(e.target.value),
  }
  if (f.type === 'checkbox') {
    return (
      <div className={`field${f.wide ? ' wide' : ''}`}>
        <label className="check" htmlFor={f.name} style={{ margin: 0 }}>
          <input
            id={f.name}
            name={f.name}
            type="checkbox"
            checked={Boolean(value)}
            onChange={(e) => onChange(e.target.checked)}
          />
          {f.label}
        </label>
        {f.help && <small>{f.help}</small>}
      </div>
    )
  }
  let input
  if (f.type === 'select') {
    const opts = typeof f.options === 'function' ? f.options(lookups) : f.options || []
    input = (
      <select {...common}>
        <option value="">{f.required ? 'Seçin…' : 'Seçilmedi'}</option>
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    )
  } else if (f.type === 'textarea') {
    input = <textarea rows={3} {...common} />
  } else {
    input = (
      <input
        type={f.type || 'text'}
        step={f.step}
        min={f.min}
        placeholder={f.placeholder}
        autoComplete={f.type === 'password' ? 'new-password' : 'off'}
        {...common}
      />
    )
  }
  return (
    <div className={`field${f.wide ? ' wide' : ''}`}>
      <label htmlFor={f.name}>
        {f.label}
        {f.required && (
          <span className="req" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
            {input}
      {f.name === 'gorsel_url' && value && /^https?:\/\//i.test(value) && (
        <a href={value} target="_blank" rel="noreferrer" style={{ fontSize: '0.85rem' }}>
          Adresi yeni sekmede aç ↗
        </a>
      )}
      {f.help && <small>{f.help}</small>}
    </div>
  )
}

function RecordForm({ config, lookups, record, onSaved, onClose }) {
  const isNew = record[config.idKey] === undefined
  const [form, setForm] = useState(() =>
    Object.fromEntries(config.fields.map((f) => [f.name, record[f.name] ?? f.default ?? (f.type === 'checkbox' ? false : '')]))
  )
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setErr('')
    const payload = {}
    for (const f of config.fields) {
      const v = form[f.name]
      payload[f.name] = v === '' ? null : f.type === 'number' || f.numeric ? Number(v) : v
    }
    try {
      if (isNew) await api.post(config.endpoint, payload)
      else await api.put(`${config.endpoint}/${record[config.idKey]}`, payload)
      onSaved(`${cap(config.itemName)} ${isNew ? 'eklendi' : 'güncellendi'}.`)
    } catch (ex) {
      setErr(ex.message)
      setSaving(false)
    }
  }

  return (
    <Modal
      title={isNew ? `Yeni ${config.itemName}` : `${cap(config.itemName)} düzenle`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" form="record-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Kaydediliyor…' : 'Kaydet'}
          </button>
        </>
      }
    >
      <form id="record-form" onSubmit={submit}>
        <Alert>{err}</Alert>
        <div className="form-grid">
          {config.fields.map((f) => (
            <Field
              key={f.name}
              f={f}
              value={form[f.name]}
              onChange={(v) => setForm((s) => ({ ...s, [f.name]: v }))}
              lookups={lookups}
            />
          ))}
        </div>
      </form>
    </Modal>
  )
}

export default function CrudPage({ config }) {
  const { user } = useAuth()
  const canWrite = config.writeRoles.includes(user.role)
  const canDelete = config.deleteRoles.includes(user.role)
  const hasActions = canWrite || canDelete

  const [rows, setRows] = useState([])
  const [lookups, setLookups] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [delBusy, setDelBusy] = useState(false)
  const [delErr, setDelErr] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const names = Object.keys(config.lookups || {})
      // Her istek bağımsız çalışır: biri hata verse bile diğerlerinin sonucu (ör. açılır liste seçenekleri) kullanılır.
      const [main, ...rest] = await Promise.allSettled([
        api.get(config.endpoint),
        ...names.map((n) => api.get(config.lookups[n])),
      ])
      const hatalar = []
      if (main.status === 'fulfilled') {
        setRows(asList(main.value))
      } else {
        setRows([])
        hatalar.push(`${config.endpoint}: ${main.reason.message}`)
      }
      setLookups(
        Object.fromEntries(names.map((n, i) => [n, rest[i].status === 'fulfilled' ? asList(rest[i].value) : []]))
      )
      rest.forEach((r, i) => {
        if (r.status === 'rejected') hatalar.push(`${config.lookups[names[i]]}: ${r.reason.message}`)
      })
      if (hatalar.length) setError(hatalar.join('  |  '))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [config])

  useEffect(() => {
    load()
  }, [load])

  const flash = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 4000)
  }

  const shown = useMemo(() => {
    const t = q.trim().toLocaleLowerCase('tr-TR')
    if (!t) return rows
    return rows.filter((r) =>
      (config.searchKeys || []).some((k) => String(r[k] ?? '').toLocaleLowerCase('tr-TR').includes(t))
    )
  }, [rows, q, config])

  const confirmDelete = async () => {
    setDelBusy(true)
    setDelErr('')
    try {
      const d = await api.del(`${config.endpoint}/${deleting[config.idKey]}`)
      setDeleting(null)
      flash((d && d.mesaj) || `${cap(config.itemName)} silindi.`)
      load()
    } catch (e) {
      setDelErr(e.message)
    } finally {
      setDelBusy(false)
    }
  }

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>{config.title}</h1>
          <p className="sub">{loading ? 'Yükleniyor…' : `${rows.length} kayıt`}</p>
        </div>
        <div className="tools">
          <div className="search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              placeholder="Ara…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label={`${config.title} içinde ara`}
            />
          </div>
          {canWrite && (
            <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
              <Plus size={16} aria-hidden="true" /> Yeni {config.itemName}
            </button>
          )}
        </div>
      </header>

      <Alert kind="success">{notice}</Alert>
      <Alert>{error}</Alert>

      <div className="panel table-wrap">
        {!loading && shown.length === 0 ? (
          <div className="empty">
            <p>{q ? 'Aramanızla eşleşen kayıt yok.' : `Henüz ${config.itemName} eklenmemiş.`}</p>
            {canWrite && !q && (
              <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
                İlk {config.itemName} kaydını ekle
              </button>
            )}
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                {config.columns.map((c) => (
                  <th key={c.key} className={c.align === 'right' ? 'num' : ''}>
                    {c.label}
                  </th>
                ))}
                {hasActions && (
                  <th>
                    <span className="sr-only">İşlemler</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r[config.idKey]}>
                  {config.columns.map((c) => (
                    <td key={c.key} data-label={c.label} className={c.align === 'right' ? 'num' : ''}>
                      {c.render ? c.render(r, lookups) : r[c.key] ?? '—'}
                    </td>
                  ))}
                  {hasActions && (
                    <td className="actions">
                      {canWrite && (
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => setEditing(r)}
                          aria-label="Düzenle"
                          title="Düzenle"
                        >
                          <Pencil size={16} />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => {
                            setDelErr('')
                            setDeleting(r)
                          }}
                          aria-label="Sil"
                          title="Sil"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editing &&
        (() => {
          const isNew = editing[config.idKey] === undefined
          const Form = isNew && config.NewModal ? config.NewModal : RecordForm
          return (
            <Form
              config={config}
              lookups={lookups}
              record={editing}
              onClose={() => setEditing(null)}
              onSaved={(msg) => {
                setEditing(null)
                flash(msg)
                load()
              }}
            />
          )
        })()}

      {deleting && (
        <Modal
          title={`${cap(config.itemName)} silinsin mi?`}
          onClose={() => setDeleting(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setDeleting(null)}>
                Vazgeç
              </button>
              <button type="button" className="btn btn-danger" onClick={confirmDelete} disabled={delBusy}>
                {delBusy ? 'Siliniyor…' : 'Sil'}
              </button>
            </>
          }
        >
          <Alert>{delErr}</Alert>
          <p>
            “{config.rowLabel ? config.rowLabel(deleting) : deleting[config.idKey]}”{' '}
            {config.silUyarisi || 'kaydı kalıcı olarak silinecek. Bu işlem geri alınamaz.'}
          </p>
        </Modal>
      )}
    </section>
  )
}
