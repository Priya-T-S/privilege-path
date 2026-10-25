import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Alert } from '../../components/ui/Alert'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { AuthLayout } from './AuthLayout'

// Mirrors backend RegisterRequest limits so most mistakes are caught before the request.
const schema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
  password: z.string().min(12, 'Use at least 12 characters.').max(256, 'Use at most 256 characters.'),
  workspaceName: z.string().trim().min(1, 'Name your workspace.').max(160, 'Use at most 160 characters.'),
})

type RegisterForm = z.infer<typeof schema>

export function RegisterPage() {
  const { completeSignIn } = useAuth()
  const navigate = useNavigate()
  const { register, handleSubmit, formState } = useForm<RegisterForm>({
    resolver: zodResolver(schema),
    defaultValues: { workspaceName: '' },
  })
  const signUp = useMutation({
    mutationFn: (values: RegisterForm) => api.register({ email: values.email, password: values.password, workspace_name: values.workspaceName }),
    onSuccess: (result) => {
      completeSignIn(result)
      navigate('/', { replace: true })
    },
  })

  return (
    <AuthLayout
      title="Create your account"
      subtitle="You’ll get a private workspace for your scans."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="link">
            Sign in
          </Link>
        </>
      }
    >
      <form className="card auth__form" onSubmit={handleSubmit((values) => signUp.mutate(values))} noValidate>
        {signUp.isError ? <Alert tone="danger">{signUp.error.message}</Alert> : null}

        <div className="field">
          <label className="field__label" htmlFor="email">
            Work email
          </label>
          <input id="email" type="email" className="input" autoComplete="email" autoFocus aria-invalid={Boolean(formState.errors.email)} {...register('email')} />
          {formState.errors.email ? <span className="field__error">{formState.errors.email.message}</span> : null}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="password">
            Password
          </label>
          <input id="password" type="password" className="input" autoComplete="new-password" aria-invalid={Boolean(formState.errors.password)} aria-describedby="password-hint" {...register('password')} />
          {formState.errors.password ? (
            <span className="field__error">{formState.errors.password.message}</span>
          ) : (
            <span className="field__hint" id="password-hint">
              At least 12 characters. A passphrase works well.
            </span>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="workspaceName">
            Workspace name
          </label>
          <input id="workspaceName" className="input" placeholder="e.g. Platform security" aria-invalid={Boolean(formState.errors.workspaceName)} {...register('workspaceName')} />
          {formState.errors.workspaceName ? <span className="field__error">{formState.errors.workspaceName.message}</span> : null}
        </div>

        <button type="submit" className="btn btn--primary btn--block" disabled={signUp.isPending}>
          {signUp.isPending ? <LoaderCircle size={15} className="spinner" /> : null}
          Create account
        </button>
      </form>
    </AuthLayout>
  )
}
