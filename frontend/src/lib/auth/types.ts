export type AuthUser = {
  id: number
  name: string
  last_name: string
  phone_number: string
  email: string
  is_super_admin: boolean
  is_complex_manager: boolean
}

export type AuthTokens = {
  access: string
  refresh: string
}

export type LoginFormValues = {
  phone_number: string
  password: string
}

export type SignUpFormValues = {
  name: string
  last_name: string
  email: string
  phone_number: string
  password: string
  confirm_password: string
}

export type FieldErrors<T extends object> = Partial<Record<keyof T, string>>

export type AuthStatus = 'loading' | 'authenticated' | 'guest'
