export function F({ id, label, children, wide, help, required }) {
  return (
    <div className={`field${wide ? ' wide' : ''}`}>
      <label htmlFor={id}>
        {label}
        {required && (
          <span className="req" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {help && <small>{help}</small>}
    </div>
  )
}

export const Section = ({ children }) => <h3 className="form-section">{children}</h3>

export const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v))

export const txt = (v) => {
  const t = String(v ?? '').trim()
  return t === '' ? null : t
}

export const lokasyonlarDe = (liste, depoId) =>
  (liste || []).filter((l) => String(l.depo_id) === String(depoId))

export const tarihTR = (s) =>
  s ? new Date(String(s).slice(0, 10) + 'T00:00:00').toLocaleDateString('tr-TR') : '—'
