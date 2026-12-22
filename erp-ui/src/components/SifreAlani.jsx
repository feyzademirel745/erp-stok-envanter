import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

// Şifre kutusu
export default function SifreAlani({ id, value, onChange, autoComplete = 'current-password', required = true, placeholder }) {
  const [goster, setGoster] = useState(false)
  return (
    <div style={{ position: 'relative' }}>
      <input
        id={id}
        type={goster ? 'text' : 'password'}
        required={required}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        style={{ paddingRight: 46 }}
      />
      <button
        type="button"
        onClick={() => setGoster((v) => !v)}
        aria-label={goster ? 'Şifreyi gizle' : 'Şifreyi göster'}
        aria-pressed={goster}
        title={goster ? 'Şifreyi gizle' : 'Şifreyi göster'}
        style={{
          position: 'absolute',
          right: 5,
          top: '50%',
          transform: 'translateY(-50%)',
          width: 36,
          height: 36,
          display: 'grid',
          placeItems: 'center',
          border: 0,
          borderRadius: 6,
          background: 'transparent',
          color: 'var(--soluk)',
          cursor: 'pointer',
        }}
      >
        {goster ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  )
}
