import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { AlertTriangle, Check, FlaskConical, Loader2 } from 'lucide-react'
import { authMessage, useAuth } from '../data/auth'
import { Wordmark } from '../layout/Wordmark'
import { Field } from '../ui/ui'

function AuthFrame({ title, sub, children, footer }: { title: string; sub: string; children: ReactNode; footer: ReactNode }) {
  const { demo } = useAuth()
  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-4 py-10">
      <div className="w-full max-w-[400px]">
        <Wordmark />
        <h1 className="display mt-10 text-[3rem]">{title}</h1>
        <p className="mt-1 text-ink-2">{sub}</p>
        {demo && (
          <p role="note" className="inset mt-4 flex items-start gap-2 px-3 py-2.5 text-xs text-ink-2">
            <span className="gold-chip shrink-0"><FlaskConical size={11} aria-hidden /> Demo</span>
            Demo mode (development only). Accounts and progress are stored in this browser and never reach Firebase.
          </p>
        )}
        <div className="mt-6">{children}</div>
        <div className="mt-6 border-t border-rule pt-4 text-sm text-ink-2">{footer}</div>
      </div>
    </main>
  )
}

function GoogleButton() {
  const { signInWithGoogle } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div>
      <button
        type="button"
        className="btn h-11 w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError(null)
          try {
            await signInWithGoogle()
          } catch (e) {
            setError(authMessage(e))
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <GoogleMark />}
        Continue with Google
      </button>
      {error && <FormError message={error} />}
    </div>
  )
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.4 0 24 0 14.6 0 6.6 5.4 2.7 13.3l8 6.2C12.6 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
      <path fill="#FBBC05" d="M10.7 28.5A14.4 14.4 0 0 1 9.9 24c0-1.6.3-3.1.8-4.5l-8-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.7 10.7l8-6.2z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.4-4.1-13.3-9.8l-8 6.2C6.6 42.6 14.6 48 24 48z" />
    </svg>
  )
}

function FormError({ message }: { message: string }) {
  return (
    <p role="alert" className="mt-3 flex items-start gap-2 rounded-sm bg-danger-wash px-3 py-2 text-sm text-danger">
      <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden />
      {message}
    </p>
  )
}

function Divider() {
  return (
    <div className="my-5 flex items-center gap-3 text-xs text-ink-3">
      <span className="h-px flex-1 bg-rule" />
      or with email
      <span className="h-px flex-1 bg-rule" />
    </div>
  )
}

export function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signIn(email.trim(), password)
    } catch (err) {
      setError(authMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <AuthFrame
      title="Sign in"
      sub="Pick up where you stopped."
      footer={
        <>
          New here?{' '}
          <Link className="link font-medium" to="/register">
            Create an account
          </Link>
        </>
      }
    >
      <GoogleButton />
      <Divider />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email" htmlFor="email">
          <input id="email" className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="password">
          <input id="password" className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="flex items-center justify-between">
          <Link to="/reset" className="link text-sm">
            Forgot password?
          </Link>
          <button className="btn btn-primary h-10 px-5" disabled={busy || !email || !password}>
            {busy && <Loader2 size={15} className="animate-spin" aria-hidden />}
            Sign in
          </button>
        </div>
        {error && <FormError message={error} />}
      </form>
    </AuthFrame>
  )
}

export function RegisterPage() {
  const { register } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pwShort = password.length > 0 && password.length < 8
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) return setError('Use a password with at least 8 characters.')
    setBusy(true)
    setError(null)
    try {
      await register(name.trim(), email.trim(), password)
    } catch (err) {
      setError(authMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <AuthFrame
      title="Create your desk"
      sub="Your progress stays private to your account."
      footer={
        <>
          Already have an account?{' '}
          <Link className="link font-medium" to="/login">
            Sign in
          </Link>
        </>
      }
    >
      <GoogleButton />
      <Divider />
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Name" htmlFor="name" hint="Shown only to you.">
          <input id="name" className="field" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Email" htmlFor="email">
          <input id="email" className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" htmlFor="password" hint="At least 8 characters." error={pwShort ? `${8 - password.length} more character${8 - password.length === 1 ? '' : 's'} needed.` : null}>
          <input
            id="password"
            className="field"
            type="password"
            autoComplete="new-password"
            required
            aria-invalid={pwShort}
            aria-describedby={pwShort ? 'password-error' : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <button className="btn btn-primary h-10 w-full" disabled={busy || !email || password.length < 8}>
          {busy && <Loader2 size={15} className="animate-spin" aria-hidden />}
          Create account
        </button>
        {error && <FormError message={error} />}
      </form>
    </AuthFrame>
  )
}

export function ResetPage() {
  const { resetPassword, demo } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <AuthFrame
      title="Reset password"
      sub="We'll email you a link to choose a new password."
      footer={
        <button className="link" onClick={() => navigate('/login')}>
          Back to sign in
        </button>
      }
    >
      {sent ? (
        <p role="status" className="inset flex items-start gap-2 px-3 py-3 text-sm text-ink">
          <Check size={15} aria-hidden className="mt-0.5 shrink-0" />
          {demo ? 'Demo mode sends no email. In a Firebase project, a reset link would go to ' : 'If an account uses '}
          <strong className="font-semibold">{email}</strong>
          {demo ? '.' : ', a reset link is on its way. Check spam if it has not arrived in a few minutes.'}
        </p>
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError(null)
            try {
              await resetPassword(email.trim())
              setSent(true)
            } catch (err) {
              const code = (err as { code?: string }).code
              // Do not reveal whether an account exists.
              if (code === 'auth/user-not-found') setSent(true)
              else setError(authMessage(err))
            } finally {
              setBusy(false)
            }
          }}
        >
          <Field label="Email" htmlFor="email">
            <input id="email" className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <button className="btn btn-primary h-10 w-full" disabled={busy || !email}>
            {busy && <Loader2 size={15} className="animate-spin" aria-hidden />}
            Send reset link
          </button>
          {error && <FormError message={error} />}
        </form>
      )}
    </AuthFrame>
  )
}
