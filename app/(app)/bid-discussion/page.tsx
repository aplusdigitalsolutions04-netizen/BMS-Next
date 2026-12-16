import { redirect } from 'next/navigation'

// Bid Discussion now lives inside Bid Submission Files; keep old links working.
export default async function Page({ searchParams }: { searchParams: Promise<{ bid?: string }> }) {
  const { bid } = await searchParams
  redirect(bid ? `/bid-docs?bid=${encodeURIComponent(bid)}` : '/bid-docs')
}
