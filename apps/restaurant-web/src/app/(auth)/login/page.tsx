'use client'

import Link from 'next/link'
import { FormEvent, Suspense, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/../lib/supabase/client'

function LoginForm() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const [notice, setNotice] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)

    try {
      const supabase = createClient()
      if (recovering) {
        const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: 'https://parceiro.appmaisum.com.br/login/redefinir',
        })
        if (recoveryError) {
          setError('Não foi possível solicitar a recuperação agora. Tente novamente mais tarde.')
        } else {
          setNotice('Se o e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha.')
        }
        return
      }
      const { error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (authError) {
        setError(authError.message)
        return
      }

      router.push('/pedidos')
    } catch {
      setError('Erro ao fazer login. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#100d06] px-4 py-8 text-[#f4ede4]">
      <section className="w-full max-w-[420px] rounded-[30px] border border-[#332b20] bg-[#1b1710] p-6 shadow-[0_24px_70px_rgba(0,0,0,0.35)] sm:p-8">
        <div className="mb-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#a89b8c]">
            Painel parceiro
          </p>
          <h1 className="mt-2 font-serif text-4xl italic leading-none text-[#f4ede4]">+um Parceiro</h1>
          <p className="mt-3 text-sm leading-6 text-[#a89b8c]">
            Consulte os usos da sua unidade e fale com a equipe +UM.
          </p>
        </div>

        {error && (
          <div role="alert" className="mb-5 rounded-2xl border border-[#8c3e3e] bg-[#2a1717] px-4 py-3 text-sm text-[#f1b6b6]">
            {error}
          </div>
        )}

        {notice && <p role="status" className="mb-4 text-sm text-[#f4ede4]">{notice}</p>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-medium text-[#e9ded1]">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoComplete="email"
              className="h-14 w-full rounded-full border border-[#3a3329] bg-[#28231d] px-5 text-sm text-[#f4ede4] outline-none placeholder:text-[#8e8274] focus:border-[#ff7657] focus:ring-2 focus:ring-[#ff7657]/20"
              placeholder="parceiro@maisum.com"
            />
          </div>

          {!recovering && <div>
            <label htmlFor="password" className="mb-2 block text-sm font-medium text-[#e9ded1]">
              Senha
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              autoComplete="current-password"
              className="h-14 w-full rounded-full border border-[#3a3329] bg-[#28231d] px-5 text-sm text-[#f4ede4] outline-none placeholder:text-[#8e8274] focus:border-[#ff7657] focus:ring-2 focus:ring-[#ff7657]/20"
              placeholder="••••••••"
            />
          </div>}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 h-14 w-full rounded-full bg-[#a84f36] text-sm font-semibold text-[#f8eee3] transition-colors hover:bg-[#bd5a3d] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Aguarde...' : recovering ? 'Enviar instruções' : 'Entrar'}
          </button>
          <button type="button" disabled={loading} className="w-full text-sm text-[#e9ded1] underline" onClick={() => { setRecovering(!recovering); setError(''); setNotice(''); setPassword('') }}>
            {recovering ? 'Voltar ao login' : 'Esqueci minha senha'}
          </button>
        </form>

        <div className="mt-6 border-t border-[#332b20] pt-5 text-center">
          <p className="mb-3 text-xs leading-5 text-[#8e8274]">
            Quer colocar seu estabelecimento no +um?
          </p>
          <Link
            href="/cadastro"
            className="flex h-12 w-full items-center justify-center rounded-full border border-[#55493b] bg-transparent text-sm font-semibold text-[#f0dfcf] transition-colors hover:border-[#ff7657] hover:text-[#ff8a6d]"
          >
            Quero ser parceiro
          </Link>
        </div>
      </section>
    </main>
  )
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}

