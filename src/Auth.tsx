import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { supabase } from './lib/backend'
import { Field, Form } from './ui'

export const authErr = (m: string) => {
  const t: [RegExp, string][] = [[/invalid login/i, 'El correo o la contraseña no coinciden.'], [/not confirmed/i, 'Primero confirma tu correo con el enlace que te enviamos.'],
    [/already registered/i, 'Ese correo ya tiene cuenta. Entra con tu contraseña.'], [/rate limit|security purposes/i, 'Hiciste varios intentos seguidos. Espera un momento y prueba otra vez.'],
    [/weak|at least/i, 'La contraseña es muy débil. Usa al menos 8 caracteres con letras y números.'], [/invalid.*email|email.*invalid/i, 'Escribe un correo válido.'],
    [/not enabled|unsupported provider/i, 'El acceso con Google aún no está activado en Supabase.'], [/different from the old/i, 'Usa una contraseña distinta a la anterior.'], [/fetch|network/i, 'No hay conexión con el servidor. Intenta de nuevo.']]
  return t.find(([r]) => r.test(m))?.[1] ?? m
}
export function Password({ value, set, fresh }: { value: string; set(v: string): void; fresh?: boolean }) {
  const [show, setShow] = useState(false)
  return <span className="pw"><input type={show ? 'text' : 'password'} name="password" autoComplete={fresh ? 'new-password' : 'current-password'} value={value} onChange={e => set(e.target.value)} />
    <button type="button" className="icon" aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></span>
}
const OFF = 'El registro necesita conectar Supabase (ver LEEME.md). Mientras tanto puedes probar la demo.'
type Mode = 'in' | 'up' | 'forgot'
export function Auth({ onDemo, initialError }: { onDemo(): void; initialError?: string }) {
  const [mode, setMode] = useState<Mode>('in'), [name, setName] = useState(''), [email, setEmail] = useState(''), [pw, setPw] = useState(''), [sent, setSent] = useState(''), [err, setErr] = useState(initialError ?? '')
  const back = location.origin + location.pathname
  const save = async () => {
    setErr('')
    if (!supabase) throw OFF
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw 'Escribe un correo válido.'
    const e = email.trim()
    if (mode === 'forgot') {
      const { error } = await supabase.auth.resetPasswordForEmail(e, { redirectTo: back })
      if (error) throw authErr(error.message)
      setSent(`Si ${e} tiene cuenta, recibirá un enlace para crear una contraseña nueva. Ábrelo en este mismo navegador.`)
    } else if (mode === 'up') {
      if (!name.trim()) throw 'Escribe tu nombre.'
      if (pw.length < 8) throw 'Usa una contraseña de al menos 8 caracteres.'
      const { data, error } = await supabase.auth.signUp({ email: e, password: pw, options: { data: { full_name: name.trim() }, emailRedirectTo: back } })
      if (error) throw authErr(error.message)
      if (!data.session) setSent(`Te enviamos un enlace a ${e}. Ábrelo para activar tu cuenta. Si ya tenías cuenta con ese correo, entra con tu contraseña.`)
    } else {
      if (!pw) throw 'Escribe tu contraseña.'
      const { error } = await supabase.auth.signInWithPassword({ email: e, password: pw })
      if (error) throw authErr(error.message)
    }
    throw ''
  }
  const google = async () => {
    if (!supabase) return setErr(OFF)
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back, queryParams: { prompt: 'select_account' } } })
    if (error) setErr(authErr(error.message))
  }
  const swap = (m: Mode) => { setMode(m); setErr(''); setSent('') }
  return <main className="auth"><div className="brandside"><p className="logo">Añil</p><h1>Tu salario, de un día de pago al siguiente.</h1><p>Registra lo que ganas, lo que gastas y lo que ahorras, y mira cuánto puedes gastar por día.</p>
    <div className="days deco" aria-hidden>{[8, 60, 22, 0, 35, 12, 48, 0, 18, 30, 72, 10, 0, 26, 40, 14, 0, 55, 20, 9, 33, 0, 16, 44, 0, 24, 11, 38, 0, 19].map((h, i) => <div className="day" data-past="true" key={i}><i style={{ height: `${h}%` }} /></div>)}</div></div>
    <div className="authform"><div>
      <h2>{{ in: 'Entrar', up: 'Crear cuenta', forgot: 'Recuperar contraseña' }[mode]}</h2>
      {sent ? <><p role="status">{sent}</p><button className="btn ghost wide" onClick={() => swap('in')}>Volver a entrar</button></> : <>
        {mode !== 'forgot' && <><button className="btn ghost wide google" onClick={google}><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6c4.5-4.2 7.2-10.3 7.2-17.6z" /><path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.500 24c0-1.600.300-3.100.800-4.600l-8-6.200A24 24 0 0 0 0 24c0 3.900.900 7.500 2.600 10.800z" /><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.400-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z" /></svg>Continuar con Google</button><p className="or"><span>o con tu correo</span></p></>}
        <Form submit={{ in: 'Entrar', up: 'Crear cuenta', forgot: 'Enviar enlace' }[mode]} onSave={save}>
          {mode === 'up' && <Field label="Nombre"><input name="name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></Field>}
          <Field label="Correo"><input type="email" name="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></Field>
          {mode !== 'forgot' && <Field label="Contraseña" hint={mode === 'up' ? 'Al menos 8 caracteres.' : undefined}><Password value={pw} set={setPw} fresh={mode === 'up'} /></Field>}
          {err && <p className="error" role="alert">{err}</p>}
        </Form>
        <div className="swaps">{mode === 'in' ? <><button className="link" onClick={() => swap('up')}>Crear una cuenta</button><button className="link" onClick={() => swap('forgot')}>Olvidé mi contraseña</button></> : <button className="link" onClick={() => swap('in')}>Ya tengo cuenta</button>}</div></>}
      <button className="link demo" onClick={onDemo}>Probar la demo con datos de ejemplo</button>
    </div></div></main>
}
export function NewPassword({ done }: { done(): void }) {
  const [pw, set] = useState('')
  return <main className="center"><div className="cardform"><h2>Crea tu contraseña nueva</h2><Form submit="Guardar contraseña" onSave={async () => { if (pw.length < 8) throw 'Usa al menos 8 caracteres.'; const { error } = await supabase!.auth.updateUser({ password: pw }); if (error) throw authErr(error.message); done() }}><Field label="Contraseña nueva"><Password value={pw} set={set} fresh /></Field></Form></div></main>
}
