import { LoginForm } from '@/components/auth/LoginForm'

export default function LoginPage() {
  return (
    <div className="w-full max-w-md px-4">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-brand">ResortFlow</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          From Enquiries to Loyal Guests – Zero Chaos, Full Control.
        </p>
      </div>
      <LoginForm />
    </div>
  )
}
