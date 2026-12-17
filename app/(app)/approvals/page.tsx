import { redirect } from 'next/navigation'

// Document approval was removed from the app.
export default function Page() { redirect('/dashboard') }
