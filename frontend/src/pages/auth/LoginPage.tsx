import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Alert } from '../../components/ui/Alert'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { AuthLayout } from './AuthLayout'

const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
})

type LoginForm = z.infer<typeof schema>

export function LoginPage() {
  const { completeSignIn, signOutReason } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  const { register, handleSubmit, formState } = useForm<LoginForm>({ resolver: zodResolver(schema) })
  const login = useMutation({
    mutationFn: api.login,
    onSuccess: (result) => {
      completeSignIn(result)
      navigate(from, { replace: true })
    },
  })

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back. Sign in to your workspace."
      footer={
        <>
          New to PrivilegePath?{' '}
          <Link to="/register" className="link">
            Create an account
          </Link>
        </>
      }
    >
      <form className="card auth__form" onSubmit={handleSubmit((values) => login.mutate(values))} noValidate>
        {signOutReason === 'expired' && !login.isError ? <Alert tone="warning">Your session expired. Sign in again to continue.</Alert> : null}
        {login.isError ? <Alert tone="danger">{login.error.message}</Alert> : null}

        <div className="field">
          <label className="field__label" htmlFor="email">
            Email
          </label>
          <input id="email" type="email" className="input" autoComplete="email" autoFocus aria-invalid={Boolean(formState.errors.email)} {...register('email')} />
          {formState.errors.email ? <span className="field__error">{formState.errors.email.message}</span> : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="password">
            Password
          </label>
          <input id="password" type="password" className="input" autoComplete="current-password" aria-invalid={Boolean(formState.errors.password)} {...register('password')} />
          {formState.errors.password ? <span className="field__error">{formState.errors.password.message}</span> : null}
        </div>

        <button type="submit" className="btn btn--primary btn--block" disabled={login.isPending}>
          {login.isPending ? <LoaderCircle size={15} className="spinner" /> : null}
          Sign in
        </button>
      </form>
    </AuthLayout>
  )
}
